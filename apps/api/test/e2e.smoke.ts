/**
 * Smoke test E2E contra uma API a correr (API_URL) e uma BD com seed.
 * Usa SETUP_DATABASE_URL (role administrativa) só para definir passwords de teste.
 *   pnpm --filter @fc/api exec tsx test/e2e.smoke.ts
 */
import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";
const admin = new PrismaClient({ datasourceUrl: process.env.SETUP_DATABASE_URL });
let failures = 0;
const check = (name: string, ok: boolean, extra?: unknown) => {
  console.log(`${ok ? "✅" : "❌"} ${name}`, ok ? "" : JSON.stringify(extra)?.slice(0, 400));
  if (!ok) failures++;
};

async function call(token: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, body: json };
}

async function login(email: string, clientId: "web" | "mobile") {
  const r = await call(null, "POST", "/auth/login", { email, password: "Password!123", clientId });
  if (r.status !== 201) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.accessToken as string;
}

async function main() {
  const hash = await argon2.hash("Password!123");
  await admin.user.updateMany({ data: { passwordHash: hash } });
  const household = await admin.household.findFirstOrThrow({ where: { members: { some: { email: "tomas@example.pt" } } } });
  await admin.household.update({ where: { id: household.id }, data: { allowMutualEdit: false } });

  check("login com password errada → 401", (await call(null, "POST", "/auth/login", { email: "tomas@example.pt", password: "errada123", clientId: "mobile" })).status === 401);
  check("sem token → 401", (await call(null, "GET", "/transactions")).status === 401);

  const tMobile = await login("tomas@example.pt", "mobile");
  const pMobile = await login("parceira@example.pt", "mobile");
  const tWeb = await login("tomas@example.pt", "web");

  const me = (await call(tMobile, "GET", "/me")).body;
  const T = me.me.id, P = me.partner.id;
  check("/me devolve casal", !!T && !!P && me.platform === "MOBILE", me);

  const cats = (await call(tMobile, "GET", "/categories")).body as any[];
  const restaurantes = cats.flatMap((c) => c.children).find((c: any) => c.slug === "restaurantes");
  const supermercado = cats.flatMap((c) => c.children).find((c: any) => c.slug === "supermercado");
  check("categorias seed com subcategorias", !!restaurantes && !!supermercado);

  const today = new Date().toISOString().slice(0, 10);
  const a = await call(tMobile, "POST", "/transactions", { type: "EXPENSE", amount: 1200, date: today, categoryId: supermercado.id, merchantName: "Continente", split: { [T]: 50, [P]: 50 } });
  const b = await call(pMobile, "POST", "/transactions", { type: "EXPENSE", amount: 800, date: today, categoryId: restaurantes.id, merchantName: "Tasca do Zé", split: { [T]: 50, [P]: 50 } });
  check("criar despesa partilhada (mobile, <10s de fluxo: 1 pedido)", a.status === 201 && b.status === 201 && a.body.splits.length === 2, [a, b]);
  check("despesa com divisão que não soma 100 → 422", (await call(tMobile, "POST", "/transactions", { type: "EXPENSE", amount: 10, date: today, split: { [T]: 60, [P]: 30 } })).status === 422);

  const bal = (await call(tMobile, "GET", "/settlements/balance")).body;
  check("acerto: Parceira deve 200 € ao Tomás", bal.debts?.[0]?.from === P && bal.debts?.[0]?.amount === 200 && /Parceira deve 200,00\s€ ao Tomás/.test(bal.message?.[0]), bal);

  const list = (await call(tMobile, "GET", "/transactions?view=joint")).body;
  check("vista conjunta vê movimentos de ambos", list.items.some((t: any) => t.ownerId === P) && list.items.some((t: any) => t.ownerId === T));
  check("flag editable respeita dono", list.items.find((t: any) => t.id === b.body.id)?.editable === false && list.items.find((t: any) => t.id === a.body.id)?.editable === true);
  const personal = (await call(tMobile, "GET", "/transactions?view=personal")).body;
  check("vista pessoal só vê os seus", personal.items.every((t: any) => t.ownerId === T));

  check("mobile: não edita despesa do parceiro → 403", (await call(tMobile, "PATCH", `/transactions/${b.body.id}`, { notes: "x" })).status === 403);
  check("mobile: não apaga despesa do parceiro → 403", (await call(tMobile, "DELETE", `/transactions/${b.body.id}`)).status === 403);
  check("web sem edição mútua → 403", (await call(tWeb, "PATCH", `/transactions/${b.body.id}`, { notes: "x" })).status === 403);
  check("mobile não altera configuração → 403", (await call(tMobile, "PATCH", "/household/settings", { allowMutualEdit: true })).status === 403);
  check("web sem 2FA não ativa edição mútua → 403", (await call(tWeb, "PATCH", "/household/settings", { allowMutualEdit: true })).status === 403);
  // A ativação com 2FA é testada em e2e.fase1.ts; aqui liga-se diretamente
  await admin.household.update({ where: { id: household.id }, data: { allowMutualEdit: true } });
  check("web com edição mútua → 200", (await call(tWeb, "PATCH", `/transactions/${b.body.id}`, { notes: "corrigido" })).status === 200);
  check("mobile continua sem poder (mesmo com edição mútua) → 403", (await call(tMobile, "PATCH", `/transactions/${b.body.id}`, { notes: "y" })).status === 403);

  check("mobile não cria orçamento (só web) → 403", (await call(tMobile, "POST", "/budgets", {})).status === 403);
  const now = new Date();
  const budget = await call(tWeb, "POST", "/budgets", { name: "Dezembro", period: "MONTHLY", year: now.getFullYear(), month: now.getMonth() + 1, lines: [{ categoryId: restaurantes.id, planned: 500 }] });
  check("web cria orçamento", budget.status === 201, budget);
  const st = (await call(tMobile, "GET", `/budgets/${budget.body.id}/status`)).body;
  check("orçamento: restaurantes 800/500 → excedido 160%", st.lines?.[0]?.usedPct === 160 && st.lines[0].level === "exceeded", st);

  const monthly = (await call(tMobile, "GET", "/dashboards/monthly?view=joint")).body;
  check("dashboard mensal: despesas 2000 €", monthly.current?.expenses === 2000, monthly.current);
  const kpis = await call(tMobile, "GET", "/dashboards/kpis?view=joint");
  check("KPIs calculados", kpis.status === 200 && typeof kpis.body.netWorth === "number", kpis.body);
  const couple = await call(pMobile, "GET", "/dashboards/couple");
  check("dashboard de casal", couple.status === 200 && couple.body.pendingSettlement?.debts?.length === 1, couple);
  const goals = (await call(pMobile, "GET", "/goals")).body;
  check("objetivos com progresso", goals.find((g: any) => g.name === "Entrada para casa")?.progress.pct === 31.3, goals);
  const nw = await call(tMobile, "GET", "/net-worth?view=joint");
  check("património conjunto", nw.status === 200 && nw.body.assets.cash > 0, nw.body);

  const csv = await call(tWeb, "GET", `/exports/transactions?format=csv&period=month&year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
  check("exportação CSV", csv.status === 200 && String(csv.body).includes("Continente"), String(csv.body).slice(0, 200));

  await new Promise((r) => setTimeout(r, 300));
  const audits = await admin.auditLog.count({ where: { householdId: household.id } });
  check("auditoria registada (2 despesas + edição + orçamento)", audits >= 4, audits);
  let immutable = false;
  try { await admin.auditLog.deleteMany({ where: { householdId: household.id } }); } catch { immutable = true; }
  check("auditoria é append-only", immutable);

  // Limpeza para o teste ser repetível
  await admin.transactionSplit.deleteMany({ where: { transaction: { householdId: household.id } } });
  await admin.transaction.deleteMany({ where: { householdId: household.id } });
  await admin.budget.deleteMany({ where: { householdId: household.id } });
  await admin.merchant.deleteMany({ where: { householdId: household.id } });
  await admin.financialAccount.updateMany({ where: { householdId: household.id }, data: { currentBalance: 1000 } });

  console.log(failures ? `\n${failures} verificação(ões) falharam` : "\nTodas as verificações passaram");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => admin.$disconnect());
