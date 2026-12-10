"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import QRCode from "qrcode";
import { signIn, signOut } from "@/auth";
import { api, ApiError, apiTokens, publicApi } from "./api";

export type FormState = { ok?: string; error?: string; mfa?: boolean; data?: any } | undefined;

const str = (f: FormData, k: string) => (f.get(k) as string | null)?.trim() || undefined;
const num = (f: FormData, k: string) => {
  const v = str(f, k);
  return v === undefined ? undefined : Number(v.replace(/\s/g, "").replace(",", "."));
};
const fail = (e: unknown): FormState => {
  if (e instanceof ApiError) return { error: e.issues?.length ? e.issues.map((i) => i.message).join(" · ") : e.message };
  if ((e as any)?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
  return { error: "Ocorreu um erro inesperado. Tente novamente." };
};

// ---------------------------------------------------------------- autenticação

async function credentialsSignIn(email: string, password: string, code?: string): Promise<FormState> {
  const fromCode = (c?: string | null): FormState => {
    if (c === "mfa_required") return { mfa: true };
    if (c === "rate_limited") return { error: "Demasiadas tentativas. Aguarde um minuto." };
    return code ? { mfa: true, error: "Código inválido." } : { error: "Email ou password incorretos." };
  };
  try {
    // Com redirect:false o Auth.js (v5 beta) pode devolver o erro no URL em vez de lançar exceção
    const url: string | undefined = await signIn("credentials", { email, password, ...(code ? { code } : {}), redirect: false }); // undefined seria serializado como "undefined"
    const q = url ? new URL(url, "http://local").searchParams : undefined;
    if (q?.get("error")) return fromCode(q.get("code"));
    return { ok: "ok" };
  } catch (e) {
    if (e instanceof AuthError) return fromCode((e as any).code ?? (e as any).cause?.err?.code);
    throw e;
  }
}

export async function loginAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await credentialsSignIn(str(f, "email")!, (f.get("password") as string) ?? "", str(f, "code"));
  if (r?.ok) redirect(str(f, "next") ?? "/");
  return r;
}

export async function logoutAction() {
  const t = await apiTokens();
  if (t) await publicApi("/auth/logout", { refreshToken: t.refreshToken }).catch(() => {});
  await signOut({ redirectTo: "/login" });
}

export async function registerAction(_: FormState, f: FormData): Promise<FormState> {
  try {
    await publicApi("/auth/register", { name: str(f, "name"), email: str(f, "email"), password: f.get("password"), householdName: str(f, "householdName"), clientId: "web" });
  } catch (e) { return fail(e); }
  await credentialsSignIn(str(f, "email")!, f.get("password") as string);
  redirect("/definicoes?bemvindo=1");
}

export async function acceptInviteAction(_: FormState, f: FormData): Promise<FormState> {
  let email: string;
  try {
    await publicApi("/auth/invites/accept", { token: str(f, "token"), name: str(f, "name"), password: f.get("password"), clientId: "web" });
    email = str(f, "email")!;
  } catch (e) { return fail(e); }
  const r = await credentialsSignIn(email, f.get("password") as string);
  if (r?.ok) redirect("/");
  return { ok: "Conta criada. Entre com o seu email." };
}

export async function forgotAction(_: FormState, f: FormData): Promise<FormState> {
  try { await publicApi("/auth/password/forgot", { email: str(f, "email") }); } catch (e) { return fail(e); }
  return { ok: "Se existir uma conta com este email, enviámos um link para definir nova password." };
}

export async function resetAction(_: FormState, f: FormData): Promise<FormState> {
  if (f.get("password") !== f.get("confirm")) return { error: "As passwords não coincidem." };
  try { await publicApi("/auth/password/reset", { token: str(f, "token"), password: f.get("password") }); } catch (e) { return fail(e); }
  redirect("/login?reset=1");
}

// ---------------------------------------------------------------- movimentos

function txBody(f: FormData, me?: string, partner?: string) {
  const shared = f.get("shared") === "on";
  const pct = num(f, "pctMe") ?? 50;
  return {
    type: str(f, "type"), amount: num(f, "amount"), date: str(f, "date"), categoryId: str(f, "categoryId"), accountId: str(f, "accountId"),
    merchantName: str(f, "merchantName"), paymentMethod: str(f, "paymentMethod"), notes: str(f, "notes"),
    ...(shared && me && partner ? { split: { [me]: pct, [partner]: 100 - pct } } : {}),
  };
}

export async function saveTransactionAction(_: FormState, f: FormData): Promise<FormState> {
  const id = str(f, "id");
  try {
    const { me, partner } = await api<any>("/me");
    const body = txBody(f, me.id, partner?.id);
    if (id) {
      const { type: _t, ...patch } = body;
      await api(`/transactions/${id}`, { method: "PATCH", body: JSON.stringify({ ...patch, ...(f.get("shared") !== "on" && f.get("wasShared") === "1" ? { shared: false } : {}) }) });
    } else await api("/transactions", { method: "POST", body: JSON.stringify(body) });
  } catch (e) { return fail(e); }
  revalidatePath("/", "layout");
  redirect("/movimentos");
}

export async function deleteTransactionAction(f: FormData) {
  await api(`/transactions/${str(f, "id")}`, { method: "DELETE" });
  revalidatePath("/", "layout");
  redirect("/movimentos");
}

// ---------------------------------------------------------------- orçamentos

export async function createBudgetAction(_: FormState, f: FormData): Promise<FormState> {
  const lines = f.getAll("categoryId").map((c, i) => ({ categoryId: String(c), planned: Number(String(f.getAll("planned")[i] ?? "").replace(",", ".")) })).filter((l) => l.categoryId && l.planned > 0);
  if (!lines.length) return { error: "Indique pelo menos uma categoria com valor planeado." };
  const [year, month] = String(str(f, "month")).split("-").map(Number);
  try {
    await api("/budgets", { method: "POST", body: JSON.stringify({ name: str(f, "name"), scope: str(f, "scope") ?? "JOINT", period: "MONTHLY", year, month, lines }) });
  } catch (e) { return fail(e); }
  revalidatePath("/orcamentos");
  return { ok: "Orçamento criado." };
}

export async function copyBudgetAction(f: FormData) {
  await api(`/budgets/${str(f, "id")}/copy`, { method: "POST", body: "{}" }).catch(() => {});
  revalidatePath("/orcamentos");
}

export async function deleteBudgetAction(f: FormData) {
  await api(`/budgets/${str(f, "id")}`, { method: "DELETE" });
  revalidatePath("/orcamentos");
}

// ---------------------------------------------------------------- contas

export async function createAccountAction(_: FormState, f: FormData): Promise<FormState> {
  const type = str(f, "type");
  try {
    await api("/accounts", {
      method: "POST",
      body: JSON.stringify({
        type, name: str(f, "name"), institution: str(f, "institution"), iban: str(f, "iban")?.replace(/\s/g, "").toUpperCase(),
        initialBalance: num(f, "initialBalance") ?? 0, creditLimit: type === "CARD" ? num(f, "creditLimit") : undefined,
        paymentDay: type === "CARD" ? num(f, "paymentDay") : undefined, cashKind: type === "CASH" ? str(f, "cashKind") ?? "WALLET" : undefined,
      }),
    });
  } catch (e) { return fail(e); }
  revalidatePath("/contas");
  return { ok: "Conta criada." };
}

export async function archiveAccountAction(f: FormData) {
  await api(`/accounts/${str(f, "id")}`, { method: "DELETE" });
  revalidatePath("/contas");
}

// ---------------------------------------------------------------- definições

export async function mutualEditAction(_: FormState, f: FormData): Promise<FormState> {
  const on = f.get("allowMutualEdit") === "on";
  try { await api("/household/settings", { method: "PATCH", body: JSON.stringify({ allowMutualEdit: on }) }); } catch (e) { return fail(e); }
  revalidatePath("/definicoes");
  return { ok: on ? "Edição mútua ativada." : "Edição mútua desativada." };
}

export async function enrollMfaAction(): Promise<FormState> {
  try {
    const r = await api<{ otpauthUrl: string; secret: string }>("/auth/mfa/enroll", { method: "POST" });
    return { data: { qr: await QRCode.toString(r.otpauthUrl, { type: "svg", margin: 1 }), secret: r.secret } };
  } catch (e) { return fail(e); }
}

export async function activateMfaAction(_: FormState, f: FormData): Promise<FormState> {
  try {
    const r = await api<{ recoveryCodes: string[] }>("/auth/mfa/activate", { method: "POST", body: JSON.stringify({ code: str(f, "code") }) });
    // Sem revalidatePath: a página re-renderizaria já com "2FA ativa" e os códigos (mostrados uma única vez) perder-se-iam.
    return { ok: "Autenticação de dois fatores ativa. Termine sessão e volte a entrar para usar funcionalidades protegidas.", data: { recoveryCodes: r.recoveryCodes } };
  } catch (e) { return fail(e); }
}

export async function revokeSessionAction(f: FormData) {
  await api(`/auth/sessions/${str(f, "familyId")}`, { method: "DELETE" });
  revalidatePath("/definicoes");
}

export async function inviteAction(_: FormState, f: FormData): Promise<FormState> {
  try { await api("/auth/invites", { method: "POST", body: JSON.stringify({ email: str(f, "email") }) }); } catch (e) { return fail(e); }
  return { ok: "Convite enviado." };
}

export async function createCategoryAction(_: FormState, f: FormData): Promise<FormState> {
  try {
    await api("/categories", { method: "POST", body: JSON.stringify({ kind: str(f, "kind"), name: str(f, "name"), parentId: str(f, "parentId"), color: str(f, "color") }) });
  } catch (e) { return fail(e); }
  revalidatePath("/definicoes");
  return { ok: "Categoria criada." };
}

export async function archiveCategoryAction(_: FormState, f: FormData): Promise<FormState> {
  const to = str(f, "reassignTo");
  try { await api(`/categories/${str(f, "id")}${to ? `?reassignTo=${to}` : ""}`, { method: "DELETE" }); } catch (e) { return fail(e); }
  revalidatePath("/definicoes");
  return { ok: "Categoria arquivada." };
}
