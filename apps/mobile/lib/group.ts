/** Agrupa movimentos por dia para a lista (cabeçalho com total do dia), já no formato plano que a FlashList quer. */
export type Row = { kind: "header"; key: string; label: string; total: number } | { kind: "tx"; key: string; tx: any };

const fmtDay = (iso: string, today = new Date()) => {
  const d = new Date(iso);
  const diff = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) / 864e5);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return d.toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};

export function groupByDay(items: any[], today = new Date()): Row[] {
  const rows: Row[] = [];
  let current: Extract<Row, { kind: "header" }> | null = null;
  for (const tx of items) {
    const day = String(tx.date).slice(0, 10);
    if (!current || current.key !== day) {
      current = { kind: "header", key: day, label: fmtDay(day, today), total: 0 };
      rows.push(current);
    }
    const signed = tx.type === "INCOME" ? Number(tx.amount) : tx.type === "EXPENSE" ? -Number(tx.amount) : 0;
    current.total = Math.round((current.total + signed) * 100) / 100;
    rows.push({ kind: "tx", key: tx.id, tx });
  }
  return rows;
}
