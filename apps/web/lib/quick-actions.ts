"use server";
/**
 * Ações chamadas diretamente pelos componentes interativos (sem formulário): devolvem um resultado simples
 * para a interface poder atualizar de imediato (otimista) e mostrar "Anular".
 */
import { revalidatePath } from "next/cache";
import { api, ApiError } from "./api";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, revalidate: string[] = ["/"]): Promise<Result<T>> {
  try {
    const data = await fn();
    for (const p of revalidate) revalidatePath(p, "layout");
    return { ok: true, data };
  } catch (e) {
    if ((e as any)?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
    const msg = e instanceof ApiError ? (e.issues?.[0]?.message ?? e.message) : "Sem ligação ao servidor. Tente outra vez.";
    return { ok: false, error: msg };
  }
}

// ------------------------------------------------------------------ movimentos

export interface QuickTx {
  type: "EXPENSE" | "INCOME";
  amount: number;
  categoryId: string;
  date: string; // yyyy-mm-dd
  merchantName?: string;
  notes?: string;
  documentIds?: string[];
}

export async function addTransaction(t: QuickTx) {
  if (!(t.amount > 0)) return { ok: false, error: "Indique um valor." } as Result<never>;
  return run(() => api<{ id: string }>("/transactions", { method: "POST", body: JSON.stringify({ ...t, merchantName: t.merchantName?.trim() || undefined, notes: t.notes?.trim() || undefined }) }).then((r) => ({ id: r.id })));
}

export async function updateTransaction(id: string, t: Partial<QuickTx>) {
  const { type: _ignored, ...patch } = t;
  return run(() => api(`/transactions/${id}`, { method: "PATCH", body: JSON.stringify({ ...patch, merchantName: patch.merchantName?.trim() || undefined }) }).then(() => ({ id })));
}

export async function deleteTransaction(id: string) {
  return run(() => api(`/transactions/${id}`, { method: "DELETE" }).then(() => ({ id })));
}

// ------------------------------------------------------------------ faturas

/** Recebe a fotografia (já reduzida no telemóvel) ou o PDF e guarda a cópia no servidor de casa. */
export async function uploadDocument(form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Escolha uma fotografia ou PDF." } as Result<never>;
  const fd = new FormData();
  fd.append("file", file, file.name || "fatura.jpg");
  for (const k of ["type", "merchantName", "totalAmount", "docDate", "note"]) {
    const v = form.get(k);
    if (typeof v === "string" && v.trim()) fd.append(k, v.trim());
  }
  return run(() => api<{ document: { id: string; fileName: string }; duplicate: boolean }>("/documents", { method: "POST", body: fd }), ["/documentos"]);
}

export async function attachDocument(transactionId: string, documentId: string) {
  return run(() => api(`/transactions/${transactionId}/documents`, { method: "POST", body: JSON.stringify({ documentIds: [documentId] }) }));
}

// ------------------------------------------------------------------ objetivos

export async function contributeGoal(goalId: string, amount: number) {
  return run(() => api<{ contributionId: string; currentAmount: string; achievedAt: string | null }>(`/goals/${goalId}/contributions`, { method: "POST", body: JSON.stringify({ amount }) }), ["/objetivos"]);
}

export async function undoContribution(goalId: string, contributionId: string) {
  return run(() => api(`/goals/${goalId}/contributions/${contributionId}`, { method: "DELETE" }), ["/objetivos"]);
}

export interface GoalInput { name: string; targetAmount: number; targetDate?: string | null; icon?: string; color?: string; scope?: "JOINT" | "PERSONAL"; currentAmount?: number }

export async function saveGoal(id: string | null, g: GoalInput) {
  if (!g.name.trim()) return { ok: false, error: "Dê um nome ao objetivo." } as Result<never>;
  if (!(g.targetAmount > 0)) return { ok: false, error: "Indique o valor a juntar." } as Result<never>;
  const body = { ...g, name: g.name.trim(), targetDate: g.targetDate || (id ? null : undefined) };
  return run(() => (id ? api(`/goals/${id}`, { method: "PATCH", body: JSON.stringify({ ...body, currentAmount: undefined }) }) : api("/goals", { method: "POST", body: JSON.stringify(body) })), ["/objetivos"]);
}

export async function deleteGoal(id: string) {
  return run(() => api(`/goals/${id}`, { method: "DELETE" }), ["/objetivos"]);
}

// ------------------------------------------------------------------ orçamentos

/** Altera o valor planeado de uma categoria (0 = retirar do orçamento). */
export async function setBudgetLine(budgetId: string, categoryId: string, planned: number) {
  return run(async () => {
    const b = (await api<any[]>("/budgets")).find((x) => x.id === budgetId);
    if (!b) throw new ApiError(404, "Orçamento não encontrado");
    const lines = (b.lines as { categoryId: string; planned: string }[])
      .map((l) => ({ categoryId: l.categoryId, planned: l.categoryId === categoryId ? planned : Number(l.planned) }))
      .filter((l) => l.planned > 0);
    if (planned > 0 && !lines.some((l) => l.categoryId === categoryId)) lines.push({ categoryId, planned });
    if (!lines.length) throw new ApiError(400, "O orçamento precisa de pelo menos uma categoria. Para o remover use “Apagar orçamento”.");
    return api(`/budgets/${budgetId}`, { method: "PATCH", body: JSON.stringify({ lines }) });
  }, ["/orcamentos"]);
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Cria o orçamento do mês: a partir do anterior (se existir) ou com uma primeira categoria. */
export async function createMonthBudget(year: number, month: number, from?: { budgetId?: string; categoryId?: string; planned?: number }) {
  return run(async () => {
    if (from?.budgetId) {
      const src = (await api<any[]>("/budgets")).find((x) => x.id === from.budgetId);
      if (!src) throw new ApiError(404, "Orçamento de origem não encontrado");
      return api("/budgets", { method: "POST", body: JSON.stringify({ name: `Casa — ${MONTHS[month - 1]}`, scope: "JOINT", period: "MONTHLY", year, month, lines: src.lines.map((l: any) => ({ categoryId: l.categoryId, planned: Number(l.planned) })) }) });
    }
    if (!from?.categoryId || !(from.planned! > 0)) throw new ApiError(400, "Escolha uma categoria e um valor.");
    return api("/budgets", { method: "POST", body: JSON.stringify({ name: `Casa — ${MONTHS[month - 1]}`, scope: "JOINT", period: "MONTHLY", year, month, lines: [{ categoryId: from.categoryId, planned: from.planned }] }) });
  }, ["/orcamentos"]);
}

export async function deleteBudget(id: string) {
  return run(() => api(`/budgets/${id}`, { method: "DELETE" }), ["/orcamentos"]);
}

// ------------------------------------------------------------------ notificações

export async function pushPublicKey() {
  return run(() => api<{ publicKey: string | null }>("/push/key"), []);
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  return run(() => api("/push/subscriptions", { method: "POST", body: JSON.stringify(sub) }), []);
}

export async function removePushSubscription(endpoint: string) {
  return run(() => api("/push/subscriptions", { method: "DELETE", body: JSON.stringify({ endpoint }) }), []);
}

export async function sendTestPush() {
  return run(() => api<{ push: boolean }>("/push/test", { method: "POST" }), []);
}

export async function markNotificationsRead() {
  return run(() => api("/notifications/read-all", { method: "POST" }));
}

export async function deleteDocument(id: string) {
  return run(() => api(`/documents/${id}`, { method: "DELETE" }), ["/documentos"]);
}
