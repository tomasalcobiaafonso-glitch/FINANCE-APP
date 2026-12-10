/** Dados de demonstração (DEMO=1) — permitem ver a UI sem backend. */
const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const demo = {
  me: { me: { id: "t", name: "Tomás" }, partner: { id: "p", name: "Parceira" }, household: { allowMutualEdit: false } },
  daily: { balance: 18420.55, spentToday: 23.4, earnedToday: 0, alerts: [{ id: "1", title: "Restaurantes a 92% do orçamento", body: "Faltam 40 € para o limite de dezembro." }] },
  monthly: {
    current: { month: "2026-12", income: 5850, expenses: 3210.4, savings: 2639.6, invested: 900 },
    series: months.map((m, i) => ({ month: m, income: 5400 + (i === 6 ? 1900 : 0) + (i % 3) * 120, expenses: 3000 + Math.round(Math.sin(i) * 350) + (i === 7 ? 1400 : 0), invested: 800 + (i > 5 ? 100 : 0) })),
    byCategory: [
      { name: "Habitação", total: 1150 }, { name: "Alimentação", total: 820.4 }, { name: "Transportes", total: 410 },
      { name: "Lazer", total: 380 }, { name: "Saúde", total: 150 }, { name: "Compras", total: 300 },
    ],
  },
  kpis: { savingsRateMonth: 45.1, savingsRate12m: 38.2, investmentRate12m: 16.3, avgMonthlyExpenses: 3120, emergencyFundMonths: 5.9, netWorth: 142300, netWorthGrowth12mPct: 18.4, fire: { number: 936000, pct: 13.1 } },
  netWorth: {
    assets: { cash: 18420.55, investments: 61200, realEstate: 0, other: 12500, total: 92120.55 },
    liabilities: { total: 9800 },
    netWorth: 142300,
    history: months.map((m, i) => ({ month: m, netWorth: 120000 + i * 1900 + Math.round(Math.sin(i / 2) * 1500) })),
  },
  settlement: { message: ["Parceira deve 200,00 € ao Tomás"], paid: { t: 1200, p: 800 }, share: { t: 1000, p: 1000 }, sharedCount: 14 },
  budget: [
    { category: "Supermercado", planned: 450, actual: 371, usedPct: 82.4, level: "warning" as const },
    { category: "Restaurantes", planned: 250, actual: 230, usedPct: 92, level: "danger" as const },
    { category: "Transportes", planned: 300, actual: 140, usedPct: 46.7, level: "ok" as const },
    { category: "Lazer", planned: 200, actual: 215, usedPct: 107.5, level: "exceeded" as const },
  ],
  goals: [
    { id: "g1", name: "Entrada para casa", target: 40000, current: 12500, pct: 31.3, projected: "abr 2029", remaining: 27500 },
    { id: "g2", name: "Fundo de emergência", target: 15000, current: 9000, pct: 60, projected: "jun 2027", remaining: 6000 },
    { id: "g3", name: "Viagem Japão", target: 6000, current: 4200, pct: 70, projected: "mar 2027", remaining: 1800 },
  ],
  transactions: [
    { id: "1", date: "2026-12-10", merchant: "Continente", category: "Supermercado", amount: -53.82, owner: "Tomás", shared: true, doc: true, editable: true },
    { id: "2", date: "2026-12-09", merchant: "Tasca do Zé", category: "Restaurantes", amount: -64.0, owner: "Parceira", shared: true, doc: false, editable: false },
    { id: "3", date: "2026-12-08", merchant: "Galp", category: "Combustível", amount: -61.2, owner: "Tomás", shared: false, doc: true, editable: true },
    { id: "4", date: "2026-12-05", merchant: "Empresa XPTO", category: "Salário", amount: 2900, owner: "Tomás", shared: false, doc: false, editable: true },
    { id: "5", date: "2026-12-05", merchant: "Empresa ABC", category: "Salário", amount: 2950, owner: "Parceira", shared: false, doc: false, editable: false },
    { id: "6", date: "2026-12-03", merchant: "Worten", category: "Tecnologia", amount: -549.99, owner: "Parceira", shared: false, doc: true, editable: false },
    { id: "7", date: "2026-12-01", merchant: "Renda", category: "Renda", amount: -950, owner: "Tomás", shared: true, doc: true, editable: true },
    { id: "8", date: "2026-12-01", merchant: "Netflix", category: "Streaming", amount: -15.99, owner: "Parceira", shared: true, doc: false, editable: false },
  ],
};
