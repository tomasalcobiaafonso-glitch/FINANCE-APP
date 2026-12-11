import { useMemo, useState } from "react";
import { Emoji } from "@/comum/emoji";
import { budgetStatus } from "@fc/domain";
import { Copy, Plus, Sparkles, Trash2 } from "lucide-react";
import { useToast } from "@/comum/toast";
import { cn, eurC, lerValor, mesDe, mudarMes, nomeMes, valorParaTexto } from "@/comum/util";
import { useEstado } from "./estado";
import { chaveOrcamento, guardarOrcamento, JUNTOS, nomeDe } from "./db";
import { agruparPorPessoa, movimentosDa, pessoasDa } from "./calc";
import { Medidor, NIVEL } from "./graficos";
import { useNav } from "./nav";
import { Cartao, SeletorMes } from "./resumo";

export function Orcamentos() {
  const { orcamentos, movimentos, pessoas, pessoaPorId, categorias, porCodigo, recarregar } = useEstado();
  const { visao, mes, ir } = useNav();
  const toast = useToast();
  const [adicionar, setAdicionar] = useState("");
  const orc = orcamentos.find((o) => o.chave === chaveOrcamento(visao, mes));
  const linhas = orc?.linhas ?? {};
  const ms = useMemo(() => movimentosDa(visao, movimentos).filter((m) => m.tipo === "despesa"), [visao, movimentos]);
  const ps = pessoasDa(visao, pessoas);
  const gastoMes = (x: string) => Object.fromEntries(agruparPorPessoa(ms.filter((m) => mesDe(m.data) === x), ps, (m) => m.categoria.codigo).map((c) => [c.chave, c.total]));
  const gasto = gastoMes(mes);
  const est = budgetStatus(Object.entries(linhas).map(([categoryId, planned]) => ({ categoryId, planned })), gasto);
  const semPrevisto = Object.entries(gasto).filter(([c]) => !(c in linhas)).sort((a, b) => b[1] - a[1]);
  const anterior = orcamentos.find((o) => o.chave === chaveOrcamento(visao, mudarMes(mes, -1)));
  const despesa = categorias.filter((c) => c.tipo === "despesa" && !c.escondida && !(c.codigo in linhas));

  const guardar = async (novas: Record<string, number>, msg?: string) => {
    await guardarOrcamento(visao, mes, novas);
    await recarregar();
    if (msg) toast({ text: msg });
  };
  const temHistorico = [1, 2, 3].some((n) => ms.some((m) => mesDe(m.data) === mudarMes(mes, -n)));
  const sugerir = () => {
    // Média dos 3 meses anteriores, arredondada aos 5 €
    const tres = [1, 2, 3].map((n) => gastoMes(mudarMes(mes, -n)));
    const codigos = new Set(tres.flatMap((g) => Object.keys(g)));
    const novas: Record<string, number> = { ...linhas };
    for (const c of codigos) if (!(c in novas)) novas[c] = Math.max(500, Math.round(tres.reduce((s, g) => s + (g[c] ?? 0), 0) / 3 / 500) * 500);
    void guardar(novas, "Sugestão criada com a média dos últimos 3 meses");
  };

  const titulo = visao === JUNTOS ? "Orçamento da casa (os dois)" : `Orçamento de ${nomeDe(pessoaPorId.get(visao)!)}`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <SeletorMes />
        {anterior && !orc && <button onClick={() => guardar({ ...anterior.linhas }, `Copiado de ${nomeMes(anterior.mes, false).toLowerCase()}`)} className="flex h-10 items-center gap-1.5 rounded-xl bg-surface px-3 text-sm font-medium hover:bg-surface-2"><Copy className="size-4" /> Copiar de {nomeMes(anterior.mes, false).toLowerCase()}</button>}
        <button onClick={sugerir} disabled={!temHistorico} title={temHistorico ? undefined : "Ainda não há despesas nos 3 meses anteriores"} className="flex h-10 items-center gap-1.5 rounded-xl bg-surface px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-40"><Sparkles className="size-4" /> Sugerir pelos últimos 3 meses</button>
      </div>

      <Cartao titulo={titulo} acao={orc && <span className="text-xs text-ink-2">{NIVEL[est.totals.level].simbolo} {NIVEL[est.totals.level].texto}</span>}>
        {orc ? (
          <div className="mb-5">
            <p className="text-sm"><b className="tabular text-xl">{eurC(est.totals.actual)}</b> <span className="text-ink-3">gastos de {eurC(est.totals.planned)} previstos</span>
              <span className={cn("tabular ml-2 text-sm", est.totals.deviation > 0 ? "text-negative" : "text-ink-2")}>{est.totals.deviation > 0 ? `${eurC(est.totals.deviation)} acima` : `sobram ${eurC(-est.totals.deviation)}`}</span></p>
            <div className="mt-2"><Medidor pct={est.totals.usedPct} nivel={est.totals.level} /></div>
          </div>
        ) : <p className="mb-4 text-sm text-ink-3">Defina quanto querem gastar em cada categoria em {nomeMes(mes).toLowerCase()}. Os alertas aparecem aos 80%, 90% e 100%.</p>}

        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-3">
            <tr><th className="pb-2 font-medium">Categoria</th><th className="w-36 pb-2 font-medium">Previsto</th><th className="pb-2 font-medium">Gasto</th><th className="w-1/3 pb-2 font-medium"><span className="sr-only">Progresso</span></th><th className="pb-2 text-right font-medium">Estado</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {est.lines.sort((a, b) => b.usedPct - a.usedPct).map((l) => {
              const c = porCodigo.get(l.categoryId);
              return (
                <tr key={l.categoryId} data-testid="linha-orcamento">
                  <td className="py-2.5"><button onClick={() => ir("movimentos", { mes, categoria: l.categoryId })} className="hover:underline">{c && <Emoji e={c.emoji} />} {c?.nome ?? l.categoryId}</button></td>
                  <td className="py-2.5"><CampoValor valor={l.planned} rotulo={`Previsto para ${c?.nome ?? l.categoryId}`} onGuardar={(v) => guardar({ ...linhas, [l.categoryId]: v })} /></td>
                  <td className="tabular py-2.5">{eurC(l.actual)}</td>
                  <td className="py-2.5 pr-3"><Medidor pct={l.usedPct} nivel={l.level} /></td>
                  <td className="whitespace-nowrap py-2.5 text-right text-xs text-ink-2">{NIVEL[l.level].simbolo} {Math.round(l.usedPct)}%{l.deviation > 0 && <span className="text-negative"> (+{eurC(l.deviation, true)})</span>}</td>
                  <td className="py-2.5 pl-2 text-right"><button onClick={() => { const { [l.categoryId]: _x, ...resto } = linhas; void guardar(resto); }} aria-label={`Tirar ${c?.nome ?? l.categoryId} do orçamento`} className="rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-negative"><Trash2 className="size-4" /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="mt-4 flex items-center gap-2">
          <select value={adicionar} onChange={(e) => setAdicionar(e.target.value)} aria-label="Categoria a adicionar" className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 text-sm">
            <option value="">Adicionar categoria ao orçamento…</option>
            {despesa.map((c) => <option key={c.codigo} value={c.codigo}>{c.emoji} {c.nome}{gasto[c.codigo] ? ` — gasto ${eurC(gasto[c.codigo]!)}` : ""}</option>)}
          </select>
          <button disabled={!adicionar} onClick={() => { void guardar({ ...linhas, [adicionar]: Math.max(1000, Math.ceil((gasto[adicionar] ?? 0) / 1000) * 1000) }); setAdicionar(""); }}
            className="flex h-10 items-center gap-1 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand disabled:opacity-40"><Plus className="size-4" /> Adicionar</button>
        </div>
      </Cartao>

      {semPrevisto.length > 0 && (
        <Cartao titulo="Despesas fora do orçamento">
          <ul className="divide-y divide-border text-sm">
            {semPrevisto.map(([codigo, v]) => {
              const c = porCodigo.get(codigo);
              return (
                <li key={codigo} className="flex items-center justify-between py-2">
                  <span>{c && <Emoji e={c.emoji} />} {c?.nome ?? codigo}</span>
                  <span className="flex items-center gap-3"><span className="tabular text-ink-2">{eurC(v)}</span>
                    <button onClick={() => guardar({ ...linhas, [codigo]: Math.ceil(v / 1000) * 1000 })} className="text-xs font-medium text-brand hover:underline">Pôr no orçamento</button></span>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
    </div>
  );
}

/** Campo de euros que guarda ao sair (Enter ou clicar fora). */
export function CampoValor({ valor, rotulo, onGuardar }: { valor: number; rotulo: string; onGuardar: (centimos: number) => void }) {
  const [texto, setTexto] = useState(valorParaTexto(valor));
  const [antes, setAntes] = useState(valor);
  if (antes !== valor) { setAntes(valor); setTexto(valorParaTexto(valor)); }
  const v = texto.trim() === "" ? 0 : lerValor(texto);
  const invalido = texto.trim() !== "" && (!Number.isFinite(v) || v < 0);
  return (
    <span className="relative block">
      <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label={rotulo} inputMode="decimal" aria-invalid={invalido}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        onBlur={() => { if (!invalido && Number.isFinite(v) && v !== valor) onGuardar(v); else if (invalido) setTexto(valorParaTexto(valor)); }}
        className={cn("tabular h-9 w-full rounded-lg border bg-bg pl-2 pr-6 text-right", invalido ? "border-negative" : "border-border")} />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-ink-3">€</span>
    </span>
  );
}
