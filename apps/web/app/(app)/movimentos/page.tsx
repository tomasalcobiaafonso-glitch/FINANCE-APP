import { PageHeader } from "@/components/nav";
import { TxList } from "@/components/tx-list";
import { TxFilters } from "./filters";
import { getTransactions } from "@/lib/data";
import { fmtEUR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export interface Sp { q?: string; mes?: string; tipo?: string; fatura?: string; meus?: string; cat?: string }

export default async function Movimentos({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const mes = sp.mes ?? new Date().toISOString().slice(0, 7);
  const { ctx, rows } = await getTransactions({
    scope: sp.meus ? "personal" : "joint", q: sp.q, type: sp.tipo === "receitas" ? "INCOME" : sp.tipo === "despesas" ? "EXPENSE" : undefined,
    // Com pesquisa, procura em todos os meses
    month: sp.q ? undefined : mes, doc: sp.fatura, cat: sp.cat,
  });
  const out = rows.filter((r) => r.type === "EXPENSE").reduce((s, r) => s + r.amount, 0);
  const inc = rows.filter((r) => r.type === "INCOME").reduce((s, r) => s + r.amount, 0);
  const cat = sp.cat ? ctx.byId[sp.cat] : undefined;

  return (
    <>
      <PageHeader title="Movimentos" />
      <TxFilters sp={sp} mes={mes} category={cat ? `${cat.emoji} ${cat.name}` : undefined} />
      <div className="mb-3 mt-4 flex gap-4 px-1 text-sm text-ink-2" data-testid="tx-totals">
        <span>Saídas <b className="tabular text-ink">{fmtEUR(out)}</b></span>
        {inc > 0 && <span>Entradas <b className="tabular text-positive">{fmtEUR(inc)}</b></span>}
        <span className="ml-auto text-ink-3">{rows.length} {rows.length === 1 ? "movimento" : "movimentos"}</span>
      </div>
      <TxList rows={rows} showOwner={!sp.meus} empty={sp.q ? `Nada encontrado para “${sp.q}”.` : "Sem movimentos neste mês."} />
    </>
  );
}
