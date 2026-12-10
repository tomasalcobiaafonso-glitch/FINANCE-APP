import { allocate, Cents } from "./money";

/** Despesa partilhada simplificada para cálculo de acertos. */
export interface SharedExpense {
  id: string;
  amount: Cents;
  paidBy: string; // userId de quem pagou
  /** userId → percentagem (soma 100). Ex.: { tomas: 70, parceira: 30 } */
  split: Record<string, number>;
}

/** Acerto já efetuado: `from` transferiu `amount` para `to`. */
export interface SettlementPayment {
  from: string;
  to: string;
  amount: Cents;
}

export interface Debt {
  from: string; // devedor
  to: string; // credor
  amount: Cents;
}

export interface SettlementSummary {
  /** Total pago por cada utilizador. */
  paid: Record<string, Cents>;
  /** Total que beneficiou cada utilizador (a sua parte). */
  share: Record<string, Cents>;
  /** paid - share + acertos enviados - acertos recebidos. >0 = tem a receber. */
  net: Record<string, Cents>;
  /** Lista mínima de transferências para ficar tudo acertado. */
  debts: Debt[];
}

export function splitExpense(e: SharedExpense): Record<string, Cents> {
  const users = Object.keys(e.split);
  const parts = allocate(e.amount, users.map((u) => e.split[u]));
  return Object.fromEntries(users.map((u, i) => [u, parts[i]]));
}

export function computeSettlement(
  users: string[],
  expenses: SharedExpense[],
  payments: SettlementPayment[] = [],
): SettlementSummary {
  const zero = () => Object.fromEntries(users.map((u) => [u, 0])) as Record<string, Cents>;
  const paid = zero();
  const share = zero();
  const net = zero();

  for (const e of expenses) {
    paid[e.paidBy] = (paid[e.paidBy] ?? 0) + e.amount;
    for (const [u, part] of Object.entries(splitExpense(e))) share[u] = (share[u] ?? 0) + part;
  }
  for (const u of users) net[u] = paid[u] - share[u];
  for (const p of payments) {
    net[p.from] += p.amount;
    net[p.to] -= p.amount;
  }

  // Algoritmo guloso: maior devedor paga ao maior credor (ótimo para 2 pessoas, bom para N).
  const debtors = users.filter((u) => net[u] < 0).map((u) => ({ u, v: -net[u] })).sort((a, b) => b.v - a.v);
  const creditors = users.filter((u) => net[u] > 0).map((u) => ({ u, v: net[u] })).sort((a, b) => b.v - a.v);
  const debts: Debt[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v);
    if (amount > 0) debts.push({ from: debtors[i].u, to: creditors[j].u, amount });
    debtors[i].v -= amount;
    creditors[j].v -= amount;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }

  return { paid, share, net, debts };
}

/** "A Parceira deve 200,00 € ao Tomás" */
export function describeDebts(debts: Debt[], names: Record<string, string>, fmt: (c: Cents) => string): string[] {
  if (debts.length === 0) return ["Está tudo acertado 🎉"];
  return debts.map((d) => `${names[d.from] ?? d.from} deve ${fmt(d.amount)} ${prepA(names[d.to] ?? d.to)}`);
}

// "ao Tomás" / "à Parceira" — por defeito usa "a" + nome; configurável por utilizador na UI.
function prepA(name: string): string {
  return name.endsWith("a") ? `à ${name}` : `ao ${name}`;
}
