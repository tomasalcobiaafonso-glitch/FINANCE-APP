import { useMemo, useState } from "react";
import { Info, SlidersHorizontal } from "lucide-react";
import { Emoji } from "@/comum/emoji";
import { LogoLoja } from "@/comum/logo";
import { Sheet } from "@/comum/sheet";
import { cn, dataCurta, diaLocal, eurC, mesDe, nomeMes, nomeMesCurto } from "@/comum/util";
import { categoriaDe, corPessoa, useAnalise, useEstado } from "./estado";
import { chaveOrcamento, guardarConfig, JUNTOS, nomeDe, type Classe } from "./db";
import { movimentosDa, pessoasDa, ultimosMeses } from "./calc";
import { calcularIndicadores, gastoPorMes, NOMES_DIA, periodoDe, type TipoPeriodo } from "./analise";
import { Legenda, Medidor, Sparkline } from "./graficos";
import { useNav } from "./nav";
import { Cartao, SeletorMes } from "./resumo";

const PERIODOS: { id: TipoPeriodo; nome: string }[] = [
  { id: "mes", nome: "Mês" }, { id: "3m", nome: "3 meses" }, { id: "6m", nome: "6 meses" }, { id: "12m", nome: "12 meses" }, { id: "ano", nome: "Ano" },
];
const pctTxt = (v: number | null | undefined, sinal = false) => (v == null ? "—" : `${sinal && v > 0 ? "+" : ""}${String(v).replace(".", ",")}%`);
const fraseFimDeSemana = (x: number) => (Math.abs(x - 1) < 0.1 ? "Gasta-se o mesmo por dia" : x > 1 ? `Ao fim de semana gasta-se ${x.toFixed(1).replace(".", ",")}× mais por dia` : `Ao fim de semana gasta-se ${Math.round((1 - x) * 100)}% menos por dia`);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Fundo de emergência: o objetivo com "emergência" no nome; senão o valor indicado no simulador. */
export function useFundoEmergencia(visao: string) {
  const { objetivos, config } = useEstado();
  const o = objetivos.find((x) => /emerg/i.test(x.nome) && (visao === JUNTOS || x.dono === visao || x.dono === JUNTOS));
  if (o) return { valor: o.contribuicoes.reduce((s, c) => s + c.valorCentimos, 0), origem: `objetivo “${o.nome}”` };
  if (config.simulador?.poupancaInicial) return { valor: config.simulador.poupancaInicial, origem: "valor do Simulador" };
  return null;
}

export function Indicadores() {
  const { pessoas, movimentos, porCodigo, orcamentos, objetivos } = useEstado();
  const { visao, mes, ir } = useNav();
  const [tipo, setTipo] = useState<TipoPeriodo>("mes");
  const [classificar, setClassificar] = useState(false);
  const hoje = diaLocal();
  const ps = pessoasDa(visao, pessoas);
  const ms = useMemo(() => movimentosDa(visao, movimentos), [visao, movimentos]);
  const a = useAnalise(visao);
  const fundo = useFundoEmergencia(visao);
  const periodo = periodoDe(tipo, mes, hoje);
  const objs = objetivos.filter((o) => visao === JUNTOS || o.dono === visao || o.dono === JUNTOS);

  const r = useMemo(() => calcularIndicadores({
    movimentos: ms, pessoas: ps, recorrentes: a.recorrentes, periodo, hoje, grupoDe: a.grupoDe, classeDe: a.classeDe,
    orcamento: orcamentos.find((o) => o.chave === chaveOrcamento(visao, mes)), objetivos: objs, fundoEmergencia: fundo?.valor ?? null,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ms, ps.length, a, tipo, mes, hoje, orcamentos, objetivos, fundo?.valor]);

  // Tendências: os 12 meses até ao mês escolhido
  const meses = ultimosMeses(mes, 12);
  const rotulos = meses.map(nomeMesCurto);
  const tendencia = useMemo(() => {
    const gasto = gastoPorMes(ms, meses);
    const desp = (m: string) => ms.filter((x) => x.tipo === "despesa" && mesDe(x.data) === m);
    const compras = meses.map((m) => desp(m).length);
    return {
      gasto, compras,
      diaria: meses.map((m, i) => Math.round(gasto[i]! / (m === mesDe(hoje) ? Number(hoje.slice(8)) : new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()))),
      ticket: meses.map((_, i) => (compras[i] ? Math.round(gasto[i]! / compras[i]!) : 0)),
      fatura: meses.map((m) => { const d = desp(m); return d.length ? Math.round((d.filter((x) => x.faturas.length).length / d.length) * 100) : 0; }),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, mes, hoje]);
  const umMes = tipo === "mes";
  const nomeCat = (c: string) => { const x = categoriaDe(porCodigo, { categoria: { codigo: c, nome: c }, tipo: "despesa" }); return <><Emoji e={x.emoji} /> {x.nome}</>; };
  const descPeriodo = umMes ? nomeMes(mes) : tipo === "ano" ? `${mes.slice(0, 4)}${periodo.completo ? "" : " (até hoje)"}` : `${nomeMesCurto(periodo.meses[0]!)} – ${nomeMes(mes)}`;
  const tons = ["var(--color-brand)", "color-mix(in oklab, var(--color-brand) 35%, var(--color-surface-2))"];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <SeletorMes />
        <div role="radiogroup" aria-label="Período" className="flex gap-1 rounded-xl bg-surface p-1">
          {PERIODOS.map((p) => (
            <button key={p.id} role="radio" aria-checked={tipo === p.id} onClick={() => setTipo(p.id)}
              className={cn("h-8 rounded-lg px-3 text-sm font-medium", tipo === p.id ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2")}>{p.nome}</button>
          ))}
        </div>
        <button onClick={() => setClassificar(true)} className="ml-auto flex h-10 items-center gap-2 rounded-xl bg-surface px-3 text-sm font-medium hover:bg-surface-2">
          <SlidersHorizontal className="size-4" /> Essenciais e supérfluas
        </button>
      </div>
      <p className="sobre-fundo -mt-2 text-xs text-ink-3">{descPeriodo} · {plural(periodo.dias, "dia", "dias")} · {plural(r.compras, "compra", "compras")} · gasto {eurC(r.gasto)}</p>

      <Grupo titulo="⏱️ Ritmo">
        <Tile nome="Média diária" valor={eurC(r.ritmo.mediaDiaria)} testid="pc-kpi-media" ajuda="Gasto do período a dividir pelos dias decorridos."
          extra={<Sparkline valores={tendencia.diaria} rotulos={rotulos} />} />
        <Tile nome="Previsão do fim do mês" valor={r.ritmo.previsaoMes === null ? "—" : eurC(r.ritmo.previsaoMes)} testid="pc-kpi-previsao"
          ajuda="Ritmo das despesas variáveis até agora, mais as despesas fixas que ainda faltam este mês."
          sub={r.ritmo.previsaoMes === null ? "Só para o mês corrente" : r.tendencia.medias[0]!.media ? `Média dos últimos 3 meses: ${eurC(r.tendencia.medias[0]!.media)}` : undefined} />
        <Tile nome="Dias até ao ordenado" valor={r.ritmo.diasAteOrdenado === null ? "—" : String(r.ritmo.diasAteOrdenado)} testid="pc-kpi-ordenado"
          ajuda="Pela despesa fixa “Salário” do telemóvel ou pelo dia em que costuma cair."
          sub={r.ritmo.diasAteOrdenado === 0 ? "É hoje! 🎉" : r.ritmo.diasAteOrdenado === null ? "Sem ordenado registado" : undefined} />
      </Grupo>

      <Grupo titulo="🛒 Hábitos">
        <Tile nome="Compras" valor={String(r.compras)} testid="pc-kpi-compras" extra={<Sparkline valores={tendencia.compras} rotulos={rotulos} formatar={String} />} />
        <Tile nome="Ticket médio" valor={eurC(r.habitos.ticketMedio)} testid="pc-kpi-ticket" ajuda="Valor médio de cada despesa." extra={<Sparkline valores={tendencia.ticket} rotulos={rotulos} />} />
        <Tile nome="Dias úteis vs fim de semana" testid="pc-kpi-semana" ajuda="Média gasta por dia em dias úteis e ao fim de semana."
          valor={<span className="flex items-baseline gap-3"><span>{eurC(r.habitos.uteis.media, true)}</span><span className="text-base text-ink-3">vs</span><span>{eurC(r.habitos.fimDeSemana.media, true)}</span></span>}
          sub={r.habitos.uteis.media && r.habitos.fimDeSemana.media ? fraseFimDeSemana(r.habitos.fimDeSemana.media / r.habitos.uteis.media) : "por dia útil · por dia de fim de semana"} />
        <Tile nome="Dia mais caro" testid="pc-kpi-dia-caro" ajuda="Sem contar as despesas fixas (renda, assinaturas…). Clique para ver os movimentos desse dia." valor={r.habitos.diaMaisCaro ? eurC(r.habitos.diaMaisCaro.valor) : "—"}
          sub={r.habitos.diaMaisCaro && <>{dataCurta(r.habitos.diaMaisCaro.data)}{r.habitos.diaSemanaMaisCaro && <> · em média, a {NOMES_DIA[r.habitos.diaSemanaMaisCaro.dia]} é o dia mais caro</>}</>}
          onClick={r.habitos.diaMaisCaro ? () => ir("movimentos", { dia: r.habitos.diaMaisCaro!.data }) : undefined} />
        <Tile nome="Efeito café" testid="pc-kpi-cafe" ajuda="Despesas abaixo de 5 €: pequenas, mas somam." valor={eurC(r.habitos.cafe.total)}
          sub={`${plural(r.habitos.cafe.vezes, "compra", "compras")} abaixo de 5 €${umMes ? "" : ` · ${eurC(r.habitos.cafe.porMes, true)}/mês`}`} />
        <Tile nome="Delivery" testid="pc-kpi-delivery" valor={eurC(r.habitos.delivery.total)} sub={`${plural(r.habitos.delivery.vezes, "pedido", "pedidos")} · ${pctTxt(r.habitos.delivery.pct)} do gasto`} />
        <Tile nome="Lojas frequentes" testid="pc-kpi-lojas" largo valor={null}
          extra={r.habitos.lojasFrequentes.length ? (
            <ul className="mt-1 space-y-1.5 text-sm">
              {r.habitos.lojasFrequentes.map((l) => (
                <li key={l.loja}><button onClick={() => ir("movimentos", { loja: l.loja })} className="flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left hover:bg-surface-2">
                  <LogoLoja loja={l.loja} tamanho="sm" /><span className="truncate">{l.loja}</span><span className="tabular ml-auto text-ink-2">{l.vezes}×</span><span className="tabular w-20 text-right text-ink-3">{eurC(l.total, true)}</span>
                </button></li>
              ))}
            </ul>) : <p className="text-sm text-ink-3">Sem lojas registadas.</p>} />
      </Grupo>

      <Grupo titulo="🧱 Estrutura">
        <Tile nome="Fixas vs variáveis" testid="pc-kpi-fixas" ajuda="Fixas: as despesas que coincidem com uma despesa fixa do telemóvel (mesma categoria, loja e valor)."
          valor={pctTxt(r.gasto ? Math.round((r.estrutura.fixas / r.gasto) * 100) : null)} sub={r.estrutura.temFixas ? "do gasto em despesas fixas" : "Sem despesas fixas no telemóvel"}
          extra={<Partes partes={[{ nome: "Fixas", valor: r.estrutura.fixas, cor: tons[0]! }, { nome: "Variáveis", valor: r.estrutura.variaveis, cor: tons[1]! }]} />} />
        <Tile nome="Essenciais vs supérfluas" testid="pc-kpi-essenciais" ajuda="Pode mudar a classe de cada categoria no botão “Essenciais e supérfluas”."
          valor={pctTxt(r.gasto ? Math.round((r.estrutura.essenciais / r.gasto) * 100) : null)} sub="do gasto em essenciais"
          extra={<Partes partes={[{ nome: "Essenciais", valor: r.estrutura.essenciais, cor: tons[0]! }, { nome: "Supérfluas", valor: r.estrutura.superfluas, cor: tons[1]! }]} />} />
        <Tile nome="Regra 50/30/20" testid="pc-kpi-503020" ajuda="Necessidades (essenciais), desejos (supérfluas) e poupança, em % do que entrou. Pode testar outras regras no Simulador."
          valor={null} extra={r.estrutura.regra ? (
            <ul className="mt-1 space-y-2 text-sm">
              {([["Necessidades", r.estrutura.regra.necessidades, 50, true], ["Desejos", r.estrutura.regra.desejos, 30, true], ["Poupança", r.estrutura.regra.poupanca, 20, false]] as const).map(([n, v, alvo, maximo]) => {
                const ok = maximo ? v <= alvo : v >= alvo;
                return (
                  <li key={n}>
                    <p className="flex justify-between"><span>{n}</span><span className="tabular"><b>{v}%</b> <span className="text-ink-3">/ {alvo}%</span> <span className={ok ? "text-positive" : "text-warning"}>{ok ? "✓" : "!"}</span></span></p>
                    <Medidor pct={(Math.max(0, v) / alvo) * (maximo ? 80 : 100)} nivel={ok ? "ok" : "warning"} fina />
                  </li>
                );
              })}
            </ul>) : <p className="text-sm text-ink-3">Sem receitas no período.</p>} />
        <Tile nome="Casa" testid="pc-kpi-casa" ajuda="Habitação (renda ou crédito, condomínio, água, luz, gás, internet…) em % do que entrou."
          valor={pctTxt(r.estrutura.casaPct)} sub={r.estrutura.casaPct === null ? `${eurC(r.estrutura.casa)} em habitação · sem receitas no período` : `${eurC(r.estrutura.casa)} · do rendimento`} />
      </Grupo>

      <Grupo titulo="📈 Tendência">
        <Tile nome={umMes ? "Gasto do mês vs médias" : "Gasto mensal vs médias"} testid="pc-kpi-medias" ajuda={umMes && periodo.meses[0] === mesDe(hoje) ? "No mês corrente compara-se a previsão do fim do mês." : "Média mensal do período comparada com a dos meses anteriores."}
          valor={eurC(r.tendencia.mensalAgora)} extra={
            <ul className="mt-2 space-y-1 text-sm">
              {r.tendencia.medias.map((x) => (
                <li key={x.meses} className="flex justify-between gap-2 whitespace-nowrap"><span className="text-ink-2">vs média {x.meses} meses</span>
                  <span className={cn("tabular font-medium", x.variacao === null ? "text-ink-3" : x.variacao > 0 ? "text-negative" : "text-positive")}>{x.media === null ? "sem dados" : `${pctTxt(x.variacao, true)} (${eurC(x.media, true)})`}</span></li>
              ))}
            </ul>} />
        <Tile nome="Categoria que mais subiu" testid="pc-kpi-subiu" ajuda="Média mensal no período comparada com a dos 3 meses anteriores (subidas a partir de 10 €)."
          valor={r.tendencia.subiu ? <span className="text-lg">{nomeCat(r.tendencia.subiu.codigo)}</span> : "—"}
          sub={r.tendencia.subiu ? `+${eurC(r.tendencia.subiu.diferenca, true)}/mês (${eurC(r.tendencia.subiu.antes, true)} → ${eurC(r.tendencia.subiu.agora, true)})` : "Nenhuma subiu de forma relevante"} />
        <Tile nome="Inflação pessoal" testid="pc-kpi-inflacao" ajuda="Quanto mudou o valor médio de cada compra nas mesmas lojas (pelo menos 2 compras em cada período), ponderado pelo gasto."
          valor={pctTxt(r.tendencia.inflacao?.pct, true)}
          sub={r.tendencia.inflacao ? `nas mesmas ${plural(r.tendencia.inflacao.lojas, "loja", "lojas")}, vs ${r.tendencia.inflacao.base === "ano" ? "há um ano" : "o período anterior"}` : "Ainda sem compras repetidas para comparar"} />
      </Grupo>

      {visao === JUNTOS && (
        <Grupo titulo="💑 Casal">
          <Tile nome="Quem pagou" testid="pc-kpi-pago" largo valor={null} extra={
            <div className="mt-1 space-y-2">
              <Legenda series={ps.map((p) => ({ id: p.id, nome: nomeDe(p), cor: corPessoa(p) }))} />
              <Partes semLegenda partes={r.casal.pagoPor.map((x) => { const p = ps.find((y) => y.id === x.pessoaId)!; return { nome: nomeDe(p), valor: x.valor, cor: corPessoa(p) }; })} />
              <ul className="flex flex-wrap gap-x-5 text-sm">{r.casal.pagoPor.map((x) => <li key={x.pessoaId}>{nomeDe(ps.find((y) => y.id === x.pessoaId)!)}: <b className="tabular">{x.pct}%</b> <span className="tabular text-ink-3">({eurC(x.valor, true)})</span></li>)}</ul>
            </div>} />
          <Tile nome="Contribuição para objetivos" testid="pc-kpi-contrib" valor={eurC(r.casal.contribuicoes.reduce((s, x) => s + x.valor, 0))} sub="no período"
            extra={r.casal.contribuicoes.length > 0 && <ul className="mt-2 space-y-0.5 text-sm">{r.casal.contribuicoes.map((x) => { const p = x.pessoaId ? ps.find((y) => y.id === x.pessoaId) : null; return <li key={x.pessoaId ?? "-"} className="flex items-center gap-1.5">{p ? <span className="size-2 rounded-sm" style={{ background: corPessoa(p) }} /> : null}{p ? nomeDe(p) : "Os dois"}<span className="tabular ml-auto">{eurC(x.valor, true)}</span></li>; })}</ul>} />
        </Grupo>
      )}

      <Grupo titulo="🎯 Metas">
        <Tile nome="Ritmo do orçamento" testid="pc-kpi-orcamento" ajuda="Quanto do orçamento já foi usado, comparado com quanto do mês já passou."
          valor={r.metas.orcamento ? `${r.metas.orcamento.usadoPct}%` : "—"}
          sub={r.metas.orcamento ? `usado, com ${r.metas.orcamento.tempoPct}% do mês passado` : umMes ? "Sem orçamento para este mês" : "Escolha o período Mês"}
          extra={r.metas.orcamento && <div className="relative mt-2"><Medidor pct={r.metas.orcamento.usadoPct} nivel={r.metas.orcamento.usadoPct > 100 ? "exceeded" : r.metas.orcamento.usadoPct > r.metas.orcamento.tempoPct + 10 ? "warning" : "ok"} />
            <span className="absolute -top-1 h-4.5 w-0.5 rounded bg-ink" style={{ left: `${Math.min(100, r.metas.orcamento.tempoPct)}%` }} title="Hoje" /></div>}
          onClick={() => ir("orcamentos")} />
        <Tile nome="Categorias em risco" testid="pc-kpi-risco" ajuda="Categorias do orçamento que, ao ritmo atual, vão passar do previsto."
          valor={r.metas.orcamento ? String(r.metas.orcamento.emRisco.length) : "—"} extra={r.metas.orcamento && r.metas.orcamento.emRisco.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">{r.metas.orcamento.emRisco.slice(0, 4).map((l) => <li key={l.codigo} className="flex justify-between gap-2"><span className="truncate">{nomeCat(l.codigo)}</span><span className="tabular shrink-0 text-warning">! {eurC(l.projetado, true)} / {eurC(l.previsto, true)}</span></li>)}</ul>)} />
        <Tile nome="Previsão dos objetivos" testid="pc-kpi-objetivos" ajuda="Ao ritmo das contribuições dos últimos 3 meses." largo valor={null} extra={r.metas.objetivos.length ? (
          <ul className="mt-1 space-y-1.5 text-sm">
            {r.metas.objetivos.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2"><span className="truncate"><Emoji e={o.emoji} /> {o.nome}</span>
                <span className="shrink-0 text-ink-2">{o.falta === 0 ? "✓ Atingido" : o.mesPrevisto ? <>{nomeMes(o.mesPrevisto)}{o.aTempo !== null && <span className={o.aTempo ? "text-positive" : "text-warning"}> {o.aTempo ? "✓ a tempo" : "! depois do prazo"}</span>}</> : "sem contribuições recentes"}</span></li>
            ))}
          </ul>) : <p className="text-sm text-ink-3">Sem objetivos ativos.</p>} />
        <Tile nome="Fundo de emergência" testid="pc-kpi-emergencia" ajuda="Quantos meses de despesas essenciais o fundo aguenta (média dos últimos 3 meses)."
          valor={r.metas.emergencia ? `${String(r.metas.emergencia.meses).replace(".", ",")} meses` : "—"}
          sub={r.metas.emergencia ? `${eurC(r.metas.emergencia.fundo, true)} (${fundo!.origem}) · ${eurC(r.metas.emergencia.mensal, true)}/mês essenciais` : "Crie um objetivo “Emergência” ou indique o valor no Simulador"} />
      </Grupo>

      <Grupo titulo="🧾 Faturas">
        <Tile nome="Despesas com fatura" testid="pc-kpi-fatura" valor={pctTxt(r.faturas.comFatura)} extra={<Sparkline valores={tendencia.fatura} rotulos={rotulos} formatar={(v) => `${v}%`} />} />
        <Tile nome="Despesas grandes sem fatura" testid="pc-kpi-sem-fatura" ajuda="Despesas a partir de 50 € sem fatura anexada." largo
          valor={r.faturas.grandesSemFatura.vezes ? `${r.faturas.grandesSemFatura.vezes} · ${eurC(r.faturas.grandesSemFatura.total, true)}` : "0 ✓"}
          extra={r.faturas.grandesSemFatura.lista.length > 0 && <ul className="mt-2 space-y-1 text-sm">{r.faturas.grandesSemFatura.lista.map((m) => (
            <li key={m.id}><button onClick={() => ir("movimentos", { dia: m.data })} className="flex w-full items-center gap-2 rounded-lg px-1 text-left hover:bg-surface-2">
              <span className="w-14 shrink-0 text-ink-3">{dataCurta(m.data)}</span><span className="truncate">{m.loja ?? categoriaDe(porCodigo, m).nome}</span><span className="tabular ml-auto">{eurC(m.valorCentimos)}</span></button></li>
          ))}</ul>} />
      </Grupo>

      <Classificar aberto={classificar} onFechar={() => setClassificar(false)} classeDe={a.classeDe} />
    </div>
  );
}

const Grupo = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section>
    <h2 className="sobre-fundo mb-2 text-sm font-semibold text-ink-2">{titulo}</h2>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
  </section>
);

function Tile({ nome, valor, sub, extra, ajuda, testid, largo, onClick }: {
  nome: string; valor: React.ReactNode; sub?: React.ReactNode; extra?: React.ReactNode; ajuda?: string; testid: string; largo?: boolean; onClick?: () => void;
}) {
  return (
    <div data-testid={testid} className={cn("group relative rounded-2xl bg-surface p-4", largo && "sm:col-span-2", onClick && "cursor-pointer hover:ring-2 hover:ring-brand/30")} onClick={onClick}>
      <p className="flex items-center gap-1 text-xs text-ink-3">{nome}
        {ajuda && <span className="group/ajuda relative outline-none" tabIndex={0} aria-label={ajuda} onClick={(e) => e.stopPropagation()}><Info className="size-3.5" />
          <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-20 mt-1 hidden w-56 -translate-x-1/2 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink-2 shadow-lg group-hover/ajuda:block group-focus/ajuda:block">{ajuda}</span></span>}
      </p>
      {valor !== null && <div className="tabular mt-1 text-2xl font-semibold tracking-tight">{valor}</div>}
      {sub && <p className="mt-0.5 text-xs text-ink-2">{sub}</p>}
      {extra && <div className="mt-1">{extra}</div>}
    </div>
  );
}

/** Barra 100% dividida em partes, com legenda (valor e %) por baixo. */
function Partes({ partes, semLegenda }: { partes: { nome: string; valor: number; cor: string }[]; semLegenda?: boolean }) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (!total) return null;
  return (
    <div className="mt-2">
      <div className="flex h-2.5 gap-[2px]" role="img" aria-label={partes.map((p) => `${p.nome}: ${eurC(p.valor)}`).join(", ")}>
        {partes.filter((p) => p.valor > 0).map((p) => <span key={p.nome} title={`${p.nome}: ${eurC(p.valor)}`} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" style={{ flexGrow: p.valor, flexBasis: 0, background: p.cor, minWidth: 2 }} />)}
      </div>
      {!semLegenda && (
        <ul className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-ink-2">
          {partes.map((p) => <li key={p.nome} className="flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: p.cor }} />{p.nome} <span className="tabular">{eurC(p.valor, true)}</span></li>)}
        </ul>
      )}
    </div>
  );
}

function Classificar({ aberto, onFechar, classeDe }: { aberto: boolean; onFechar: () => void; classeDe: (c: string) => Classe }) {
  const { categorias, config, recarregar } = useEstado();
  const grupos = new Map<string, typeof categorias>();
  for (const c of categorias) if (c.tipo === "despesa" && !c.escondida) grupos.set(c.grupoNome, [...(grupos.get(c.grupoNome) ?? []), c]);
  const mudar = async (codigo: string, classe: Classe) => {
    await guardarConfig("classes", { ...config.classes, [codigo]: classe });
    await recarregar();
  };
  return (
    <Sheet open={aberto} onClose={onFechar} title="Essenciais e supérfluas" className="sm:max-w-xl">
      <div className="space-y-4 px-5">
        <p className="text-sm text-ink-2">Decida que categorias são essenciais (necessidades) e quais são supérfluas (desejos). Conta para os indicadores, para a regra 50/30/20 e para o Simulador.</p>
        {[...grupos.entries()].map(([g, cs]) => (
          <section key={g}>
            <h3 className="mb-1 text-xs font-semibold text-ink-3">{g}</h3>
            <ul className="divide-y divide-border">
              {cs.map((c) => (
                <li key={c.codigo} className="flex items-center justify-between gap-2 py-1.5 text-sm" data-testid="classe-categoria">
                  <span><Emoji e={c.emoji} /> {c.nome}</span>
                  <span role="radiogroup" aria-label={`Classe de ${c.nome}`} className="flex gap-0.5 rounded-lg bg-surface-2 p-0.5">
                    {(["essencial", "superflua"] as const).map((k) => (
                      <button key={k} role="radio" aria-checked={classeDe(c.codigo) === k} onClick={() => void mudar(c.codigo, k)}
                        className={cn("rounded-md px-2.5 py-1 text-xs font-medium", classeDe(c.codigo) === k ? "bg-surface text-ink shadow-sm" : "text-ink-3")}>{k === "essencial" ? "Essencial" : "Supérflua"}</button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {config.classes && <button onClick={async () => { await guardarConfig("classes", undefined); await recarregar(); }} className="text-sm font-medium text-brand hover:underline">Repor as classes de origem</button>}
      </div>
    </Sheet>
  );
}
