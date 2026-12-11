import { useMemo } from "react";
import { LogoLoja } from "@/comum/logo";
import { budgetStatus, goalProgress, normalizeMerchant } from "@fc/domain";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { cn, diaLocal, eurC, mesDe, mudarMes, nomeMes } from "@/comum/util";
import { categoriaDe, corPessoa, useEstado } from "./estado";
import { chaveOrcamento, JUNTOS, nomeDe } from "./db";
import { agruparPorPessoa, movimentosDa, pessoasDa, rotulosMeses, seriesDe, seriesMensais, soma, ultimosMeses, variacao } from "./calc";
import { BarrasHorizontais, BarrasMensais, Legenda, Medidor, NIVEL } from "./graficos";
import { useNav } from "./nav";
import { Emoji } from "@/comum/emoji";
import { AvisoWrapped } from "./wrapped";

export function SeletorMes() {
  const { mes, setMes } = useNav();
  const atual = mesDe(diaLocal());
  return (
    <div className="flex items-center gap-1 rounded-xl bg-surface p-1">
      <button onClick={() => setMes(mudarMes(mes, -1))} aria-label="Mês anterior" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2"><ChevronLeft className="size-4" /></button>
      <span className="min-w-36 text-center text-sm font-medium" data-testid="mes">{nomeMes(mes)}</span>
      <button onClick={() => setMes(mudarMes(mes, 1))} disabled={mes >= atual} aria-label="Mês seguinte" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-30"><ChevronRight className="size-4" /></button>
      {mes !== atual && <button onClick={() => setMes(atual)} className="rounded-lg px-2 text-xs font-medium text-brand hover:bg-brand-soft">Este mês</button>}
    </div>
  );
}

export const Cartao = ({ titulo, acao, children, className }: { titulo?: React.ReactNode; acao?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn("rounded-2xl bg-surface p-5", className)}>
    {(titulo || acao) && <header className="mb-4 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">{titulo}</h2>{acao}</header>}
    {children}
  </section>
);

export function Resumo() {
  const { pessoas, movimentos, porCodigo, orcamentos, objetivos } = useEstado();
  const { visao, mes, setMes, ir } = useNav();
  const ps = pessoasDa(visao, pessoas);
  const ms = useMemo(() => movimentosDa(visao, movimentos), [visao, movimentos]);
  const series = seriesDe(ps);
  const atual = mesDe(diaLocal());
  const doMes = (x: string) => (m: { data: string }) => mesDe(m.data) === x;
  // Mês corrente compara-se com o mesmo período do mês anterior
  const ateDia = mes === atual ? diaLocal().slice(8) : "31";
  const anterior = (m: { data: string }) => mesDe(m.data) === mudarMes(mes, -1) && m.data.slice(8) <= ateDia;

  const gasto = soma(ms, "despesa", doMes(mes)), recebido = soma(ms, "receita", doMes(mes));
  const gastoAnt = soma(ms, "despesa", anterior), recebidoAnt = soma(ms, "receita", anterior);
  const poupanca = recebido - gasto;
  const taxa = recebido > 0 ? Math.round((poupanca / recebido) * 100) : null;
  const porPessoa = ps.map((p) => ({ p, v: soma(ms, "despesa", (m) => m.pessoaId === p.id && doMes(mes)(m)) }));

  const meses = ultimosMeses(mes >= atual ? atual : mudarMes(mes, Math.min(5, monthsDiff(mes, atual))), 12);
  const despesasMes = ms.filter((m) => m.tipo === "despesa" && doMes(mes)(m));
  const cats = agruparPorPessoa(despesasMes, ps, (m) => m.categoria.codigo).slice(0, 8);
  const lojas = agruparPorPessoa(despesasMes, ps, (m) => (m.loja ? normalizeMerchant(m.loja) : null)).slice(0, 6);
  const nomeLoja = new Map(despesasMes.filter((m) => m.loja).map((m) => [normalizeMerchant(m.loja!), m.loja!]));

  const orc = orcamentos.find((o) => o.chave === chaveOrcamento(visao, mes));
  const estadoOrc = orc && budgetStatus(
    Object.entries(orc.linhas).map(([categoryId, planned]) => ({ categoryId, planned })),
    Object.fromEntries(agruparPorPessoa(despesasMes, ps, (m) => m.categoria.codigo).map((c) => [c.chave, c.total])),
  );
  const objs = objetivos.filter((o) => !o.concluidoEm && (visao === JUNTOS || o.dono === visao || o.dono === JUNTOS)).slice(0, 4);

  return (
    <div className="space-y-5">
      <AvisoWrapped />
      <div className="flex flex-wrap items-center justify-between gap-3"><SeletorMes /></div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi nome="Gasto" valor={eurC(gasto)} delta={variacao(gasto, gastoAnt)} bomQuandoDesce testid="kpi-gasto"
          extra={ps.length > 1 && <ul className="mt-2 space-y-0.5 text-xs text-ink-2">{porPessoa.map(({ p, v }) => <li key={p.id} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: corPessoa(p) }} />{nomeDe(p)} <span className="tabular ml-auto">{eurC(v)}</span></li>)}</ul>} />
        <Kpi nome="Recebido" valor={eurC(recebido)} delta={variacao(recebido, recebidoAnt)} testid="kpi-recebido" />
        <Kpi nome="Poupança" valor={eurC(poupanca)} tom={poupanca < 0 ? "neg" : undefined} testid="kpi-poupanca" />
        <Kpi nome="Taxa de poupança" valor={taxa === null ? "—" : `${taxa}%`} tom={taxa !== null && taxa < 0 ? "neg" : undefined} testid="kpi-taxa" />
      </div>
      {mes === atual && gastoAnt > 0 && <p className="sobre-fundo -mt-2 text-xs text-ink-3">Variações comparadas com o mesmo período de {nomeMes(mudarMes(mes, -1), false).toLowerCase()} (até ao dia {Number(ateDia)}).</p>}

      <Cartao titulo="Despesas por mês" acao={<Legenda series={series} />}>
        <BarrasMensais rotulos={rotulosMeses(meses)} series={seriesMensais(ms, ps, meses, "despesa")} destaque={mes} onEscolher={setMes} />
      </Cartao>

      <div className="grid gap-5 lg:grid-cols-2">
        <Cartao titulo={`Despesas por categoria · ${nomeMes(mes, false)}`} acao={<Legenda series={series} />}>
          {cats.length ? <BarrasHorizontais series={series} onEscolher={(c) => ir("movimentos", { mes, categoria: c })}
            linhas={cats.map((c) => { const cat = categoriaDe(porCodigo, { categoria: { codigo: c.chave, nome: c.chave }, tipo: "despesa" }); return { chave: c.chave, valores: c.valores, rotulo: <><Emoji e={cat.emoji} /> {cat.nome}</> }; })} />
            : <Vazio>Sem despesas neste mês.</Vazio>}
        </Cartao>
        <Cartao titulo={`Onde se gastou mais · ${nomeMes(mes, false)}`} acao={<Legenda series={series} />}>
          {lojas.length ? <BarrasHorizontais series={series} onEscolher={(l) => ir("movimentos", { mes, loja: nomeLoja.get(l) ?? l })}
            linhas={lojas.map((l) => ({ chave: l.chave, valores: l.valores, rotulo: <span className="inline-flex items-center gap-1.5"><LogoLoja loja={nomeLoja.get(l.chave) ?? l.chave} tamanho="sm" />{nomeLoja.get(l.chave) ?? l.chave}</span> }))} />
            : <Vazio>Sem lojas registadas neste mês.</Vazio>}
        </Cartao>

        <Cartao titulo={`Orçamento · ${nomeMes(mes, false)}`} acao={<button onClick={() => ir("orcamentos")} className="text-xs font-medium text-brand hover:underline">{estadoOrc ? "Ver tudo" : "Criar"}</button>}>
          {estadoOrc ? (
            <div className="space-y-3">
              <div>
                <p className="flex items-baseline justify-between text-sm"><span><b className="tabular">{eurC(estadoOrc.totals.actual)}</b> <span className="text-ink-3">de {eurC(estadoOrc.totals.planned)}</span></span><span className="text-xs text-ink-2">{NIVEL[estadoOrc.totals.level].simbolo} {NIVEL[estadoOrc.totals.level].texto}</span></p>
                <div className="mt-1.5"><Medidor pct={estadoOrc.totals.usedPct} nivel={estadoOrc.totals.level} /></div>
              </div>
              <ul className="space-y-2 text-sm">
                {estadoOrc.lines.filter((l) => l.level !== "ok").sort((a, b) => b.usedPct - a.usedPct).slice(0, 4).map((l) => {
                  const c = porCodigo.get(l.categoryId);
                  return <li key={l.categoryId}><p className="flex justify-between"><span>{c && <Emoji e={c.emoji} />} {c?.nome ?? l.categoryId}</span><span className="text-xs text-ink-2">{NIVEL[l.level].simbolo} {Number.isFinite(l.usedPct) ? `${Math.round(l.usedPct)}%` : "sem previsto"}</span></p><Medidor pct={l.usedPct} nivel={l.level} fina /></li>;
                })}
              </ul>
              {estadoOrc.lines.every((l) => l.level === "ok") && <p className="text-xs text-ink-3">✓ Todas as categorias estão abaixo de 80%.</p>}
            </div>
          ) : <Vazio>Ainda não há orçamento para este mês.</Vazio>}
        </Cartao>

        <Cartao titulo="Objetivos" acao={<button onClick={() => ir("objetivos")} className="text-xs font-medium text-brand hover:underline">{objs.length ? "Ver tudo" : "Criar"}</button>}>
          {objs.length ? (
            <ul className="space-y-3 text-sm">
              {objs.map((o) => {
                const atualC = o.contribuicoes.reduce((s, c) => s + c.valorCentimos, 0);
                const g = goalProgress(o.alvoCentimos, atualC, { targetDate: o.prazo ? new Date(`${o.prazo}T12:00:00`) : null });
                return (
                  <li key={o.id}>
                    <p className="flex justify-between"><span><Emoji e={o.emoji} /> {o.nome}</span><span className="tabular text-ink-2">{eurC(atualC, true)} / {eurC(o.alvoCentimos, true)}</span></p>
                    <div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand" style={{ width: `${g.pct}%` }} /></div>
                    {g.requiredMonthly !== null && g.remaining > 0 && <p className="mt-0.5 text-xs text-ink-3">Faltam {eurC(g.remaining, true)} · {eurC(g.requiredMonthly, true)}/mês até ao prazo</p>}
                  </li>
                );
              })}
            </ul>
          ) : <Vazio>Ainda não há objetivos.</Vazio>}
        </Cartao>
      </div>
    </div>
  );
}

function monthsDiff(a: string, b: string) {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
}

function Kpi({ nome, valor, delta, bomQuandoDesce, tom, extra, testid }: { nome: string; valor: string; delta?: number | null; bomQuandoDesce?: boolean; tom?: "neg"; extra?: React.ReactNode; testid: string }) {
  const bom = delta == null || delta === 0 ? null : bomQuandoDesce ? delta < 0 : delta > 0;
  return (
    <div className="rounded-2xl bg-surface p-4">
      <p className="text-xs text-ink-3">{nome}</p>
      <p className={cn("tabular mt-1 text-2xl font-semibold tracking-tight", tom === "neg" && "text-negative")} data-testid={testid}>{valor}</p>
      {delta != null && (
        <p className={cn("mt-0.5 flex items-center gap-0.5 text-xs", bom === null ? "text-ink-3" : bom ? "text-positive" : "text-negative")}>
          {delta > 0 ? <ArrowUpRight className="size-3.5" /> : delta < 0 ? <ArrowDownRight className="size-3.5" /> : null}
          {delta === 0 ? "igual ao mês anterior" : `${Math.abs(delta)}% vs. mês anterior`}
        </p>
      )}
      {extra}
    </div>
  );
}

export const Vazio = ({ children }: { children: React.ReactNode }) => <p className="py-6 text-center text-sm text-ink-3">{children}</p>;
