import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { cn, diaLocal, eurC, lerValor, mesDe, mudarMes, nomeMes, nomeMesCurto, novoId, valorParaTexto } from "@/comum/util";
import { useAnalise, useEstado } from "./estado";
import { guardarConfig, type ConfigPC, type RegraBalde } from "./db";
import { movimentosDa } from "./calc";
import { fimDoAno, horizontes, mesesAte, pctGuardado, PREDEFINICOES, projetar, realPorBalde, REGRAS_PADRAO, somaPct, TIPOS_BALDE, type TipoBalde } from "./simulacao";
import { Legenda, Linhas, Medidor } from "./graficos";
import { useNav } from "./nav";
import { Cartao } from "./resumo";
import { useFundoEmergencia } from "./indicadores";

type Sim = Required<NonNullable<ConfigPC["simulador"]>>;
const SIM_PADRAO: Sim = { rendimento: null, poupancaInicial: 0, retorno: 2, mesesEmergencia: 6 };
const CORES = { regra: "var(--color-brand)", atual: "var(--color-ink-3)" };

export function Simulador() {
  const { movimentos, config, recarregar } = useEstado();
  const { visao } = useNav();
  const hoje = diaLocal();
  const ms = useMemo(() => movimentosDa(visao, movimentos), [visao, movimentos]);
  const { classeDe } = useAnalise(visao);
  const fundoObj = useFundoEmergencia(visao);

  const [regras, setRegras] = useState<RegraBalde[]>(config.regras ?? REGRAS_PADRAO);
  const [sim, setSim] = useState<Sim>({ ...SIM_PADRAO, ...config.simulador });
  const [horizonte, setHorizonte] = useState("5a");

  // Guarda as alterações meio segundo depois da última
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    const t = setTimeout(async () => { await guardarConfig("regras", regras); await guardarConfig("simulador", sim); await recarregar(); }, 500);
    return () => clearTimeout(t);
  }, [regras, sim, recarregar]);

  // Média dos últimos 3 meses completos com movimentos
  const base = useMemo(() => {
    const meses = [3, 2, 1].map((n) => mudarMes(mesDe(hoje), -n)).filter((m) => ms.some((x) => mesDe(x.data) === m));
    const n = meses.length || 1;
    const sum = (f: (m: (typeof ms)[number]) => boolean) => Math.round(ms.filter((m) => meses.includes(mesDe(m.data)) && f(m)).reduce((s, m) => s + m.valorCentimos, 0) / n);
    const recebido = sum((m) => m.tipo === "receita"), gasto = sum((m) => m.tipo === "despesa");
    const essenciais = sum((m) => m.tipo === "despesa" && classeDe(m.categoria.codigo) === "essencial");
    const doAno = ms.filter((m) => m.data.startsWith(hoje.slice(0, 4)));
    return {
      meses, recebido, gasto, essenciais, superfluas: gasto - essenciais, poupado: recebido - gasto,
      jaGasto: doAno.filter((m) => m.tipo === "despesa").reduce((s, m) => s + m.valorCentimos, 0),
      jaRecebido: doAno.filter((m) => m.tipo === "receita").reduce((s, m) => s + m.valorCentimos, 0),
    };
  }, [ms, hoje, classeDe]);

  const rendimento = sim.rendimento ?? base.recebido;
  const total = somaPct(regras);
  const guardarRegra = Math.round((rendimento * pctGuardado(regras)) / 100);
  const guardarAtual = base.poupado;
  const reais = realPorBalde(regras, base);
  const hs = horizontes(hoje);
  const h = hs.find((x) => x.id === horizonte) ?? hs.at(-1)!;
  const fundoAtual = fundoObj?.valor ?? sim.poupancaInicial;
  const projRegra = projetar(fundoAtual, guardarRegra, sim.retorno, h.meses);
  const projAtual = projetar(fundoAtual, guardarAtual, sim.retorno, h.meses);
  const rotulos = projRegra.map((_, i) => (i === 0 ? "Hoje" : `${nomeMesCurto(mudarMes(mesDe(hoje), i))} ${mudarMes(mesDe(hoje), i).slice(0, 4)}`));
  const ano = fimDoAno(base.jaGasto, base.jaRecebido, base.gasto, base.recebido, hoje);

  const alvoEmergencia = sim.mesesEmergencia * base.essenciais;
  const pctEmerg = regras.filter((r) => r.tipo === "emergencia").reduce((s, r) => s + r.pct, 0) || pctGuardado(regras);
  const paraEmergencia = Math.round((rendimento * pctEmerg) / 100);
  const mesesEmerg = mesesAte(fundoAtual, alvoEmergencia, paraEmergencia);

  const mudar = (id: string, m: Partial<RegraBalde>) => setRegras((rs) => rs.map((r) => (r.id === id ? { ...r, ...m } : r)));
  const inputCls = "h-9 rounded-lg border border-border bg-surface px-2.5 text-sm";

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Cartao titulo="As vossas regras" acao={<button onClick={() => setRegras(REGRAS_PADRAO)} className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"><RotateCcw className="size-3.5" /> Repor</button>}>
          <div className="mb-4 flex flex-wrap gap-1.5" aria-label="Predefinições">
            {PREDEFINICOES.map((p) => (
              <button key={p.nome} onClick={() => setRegras(p.regras.map((r) => ({ ...r })))}
                className={cn("rounded-full px-3 py-1.5 text-xs font-medium", JSON.stringify(p.regras) === JSON.stringify(regras) ? "bg-ink text-bg" : "bg-surface-2 text-ink-2 hover:text-ink")}>{p.nome}</button>
            ))}
          </div>
          <ul className="space-y-3">
            {regras.map((r) => (
              <li key={r.id} data-testid="balde" className="rounded-xl bg-surface-2/60 p-3">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{TIPOS_BALDE[r.tipo].emoji}</span>
                  <input value={r.nome} onChange={(e) => mudar(r.id, { nome: e.target.value })} aria-label="Nome do balde" className={cn(inputCls, "min-w-0 flex-1 font-medium")} />
                  <select value={r.tipo} onChange={(e) => mudar(r.id, { tipo: e.target.value as TipoBalde })} aria-label="Tipo" className={inputCls}>
                    {Object.entries(TIPOS_BALDE).map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}
                  </select>
                  <button onClick={() => setRegras((rs) => rs.filter((x) => x.id !== r.id))} disabled={regras.length <= 1} aria-label={`Apagar ${r.nome}`} className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-surface hover:text-negative disabled:opacity-30"><Trash2 className="size-4" /></button>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <input type="range" min={0} max={100} value={r.pct} onChange={(e) => mudar(r.id, { pct: Number(e.target.value) })} aria-label={`Percentagem de ${r.nome}`} className="flex-1 accent-[var(--color-brand)]" />
                  <label className="flex items-center gap-1 text-sm"><input type="number" min={0} max={100} value={r.pct} onChange={(e) => mudar(r.id, { pct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} aria-label={`${r.nome} (%)`} className={cn(inputCls, "tabular w-16 text-right")} />%</label>
                  <span className="tabular w-24 text-right text-sm text-ink-2">{eurC(Math.round((rendimento * r.pct) / 100), true)}/mês</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between">
            <button onClick={() => setRegras((rs) => [...rs, { id: novoId(), nome: "Novo balde", pct: Math.max(0, 100 - total), tipo: "poupanca" }])} className="flex items-center gap-1 text-sm font-medium text-brand hover:underline"><Plus className="size-4" /> Adicionar balde</button>
            <p data-testid="soma-regras" className={cn("text-sm font-medium", total === 100 ? "text-positive" : "text-warning")}>{total === 100 ? "✓ Soma 100%" : `! Soma ${total}% (deve dar 100%)`}</p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
            <Campo nome="Rendimento mensal" ajuda={`Média dos últimos ${base.meses.length || 3} meses: ${eurC(base.recebido)}`}>
              <ValorInput valor={sim.rendimento} placeholder={valorParaTexto(base.recebido)} onMudar={(v) => setSim((s) => ({ ...s, rendimento: v }))} rotulo="Rendimento mensal" />
            </Campo>
            <Campo nome="Já poupado" ajuda={fundoObj ? `Do ${fundoObj.origem}` : "Ponto de partida das previsões"}>
              <ValorInput valor={fundoObj ? fundoObj.valor : sim.poupancaInicial || null} placeholder="0,00" desligado={!!fundoObj} onMudar={(v) => setSim((s) => ({ ...s, poupancaInicial: v ?? 0 }))} rotulo="Já poupado" />
            </Campo>
            <Campo nome="Rendimento das poupanças" ajuda="Juro anual (p.ex. certificados, depósitos)">
              <label className="flex items-center gap-1"><input type="number" step={0.5} min={0} max={20} value={sim.retorno} onChange={(e) => setSim((s) => ({ ...s, retorno: Math.max(0, Number(e.target.value) || 0) }))} aria-label="Rendimento anual (%)" className={cn(inputCls, "tabular w-20 text-right")} />% / ano</label>
            </Campo>
            <Campo nome="Fundo de emergência" ajuda="Meses de despesas essenciais">
              <label className="flex items-center gap-1"><input type="number" min={1} max={24} value={sim.mesesEmergencia} onChange={(e) => setSim((s) => ({ ...s, mesesEmergencia: Math.max(1, Number(e.target.value) || 6) }))} aria-label="Meses de emergência" className={cn(inputCls, "tabular w-20 text-right")} /> meses</label>
            </Campo>
          </div>
        </Cartao>

        <div className="space-y-5">
          <Cartao titulo="Regra vs. realidade" acao={<span className="text-xs text-ink-3">média por mês{base.meses.length ? ` · ${base.meses.map(nomeMesCurto).join(", ")}` : ""}</span>}>
            {base.meses.length ? (
              <ul className="space-y-3">
                {regras.map((r, i) => {
                  const alvo = Math.round((rendimento * r.pct) / 100), real = reais[i]!.valor;
                  const gastar = r.tipo === "gastos" || r.tipo === "desejos";
                  const ok = gastar ? real <= alvo : real >= alvo;
                  return (
                    <li key={r.id} data-testid="regra-real">
                      <p className="flex items-baseline justify-between gap-2 text-sm"><span>{TIPOS_BALDE[r.tipo].emoji} {r.nome} <span className="text-ink-3">{r.pct}%</span></span>
                        <span className="tabular"><b>{eurC(real, true)}</b> <span className="text-ink-3">/ {eurC(alvo, true)}</span> <span className={ok ? "text-positive" : "text-warning"}>{ok ? "✓" : "!"}</span></span></p>
                      <div className="mt-1"><Medidor pct={alvo ? (real / alvo) * (gastar ? 80 : 100) : real ? 100 : 0} nivel={ok ? "ok" : "warning"} /></div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="py-6 text-center text-sm text-ink-3">Ainda não há meses completos para comparar.</p>}
            <p className="mt-3 text-xs text-ink-3">Gastos e desejos usam a classificação Essenciais/Supérfluas dos Indicadores. O que sobrou divide-se pelos baldes de guardar.</p>
          </Cartao>

          <Cartao titulo={`Até ao fim de ${hoje.slice(0, 4)}`}>
            <dl className="grid grid-cols-3 gap-3">
              <div><dt className="text-xs text-ink-3">Gasto previsto</dt><dd className="tabular text-xl font-semibold" data-testid="ano-gasto">{eurC(ano.gasto, true)}</dd></div>
              <div><dt className="text-xs text-ink-3">Recebido previsto</dt><dd className="tabular text-xl font-semibold">{eurC(ano.recebido, true)}</dd></div>
              <div><dt className="text-xs text-ink-3">Poupado no ano</dt><dd className={cn("tabular text-xl font-semibold", ano.poupado < 0 && "text-negative")}>{eurC(ano.poupado, true)}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-ink-3">O que já aconteceu este ano mais a média dos últimos meses no tempo que falta.</p>
          </Cartao>
        </div>
      </div>

      <Cartao titulo="Previsão da poupança" acao={<Legenda linha series={[{ id: "r", nome: "Seguindo a regra", cor: CORES.regra }, { id: "a", nome: "Ao ritmo atual", cor: CORES.atual }]} />}>
        <div className="mb-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Horizonte">
          {hs.map((x) => <button key={x.id} role="radio" aria-checked={x.id === h.id} onClick={() => setHorizonte(x.id)} className={cn("rounded-full px-3 py-1.5 text-xs font-medium", x.id === h.id ? "bg-ink text-bg" : "bg-surface-2 text-ink-2 hover:text-ink")}>{x.nome}</button>)}
        </div>
        <Linhas rotulos={rotulos} series={[{ id: "r", nome: "Seguindo a regra", cor: CORES.regra, valores: projRegra }, { id: "a", nome: "Ao ritmo atual", cor: CORES.atual, valores: projAtual }]} />
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm" data-testid="tabela-previsao">
            <thead className="text-left text-xs text-ink-3"><tr><th className="py-1.5 font-medium">Daqui a</th><th className="py-1.5 text-right font-medium">Ao ritmo atual ({eurC(guardarAtual, true)}/mês)</th><th className="py-1.5 text-right font-medium">Seguindo a regra ({eurC(guardarRegra, true)}/mês)</th><th className="py-1.5 text-right font-medium">Diferença</th></tr></thead>
            <tbody className="divide-y divide-border">
              {hs.map((x) => {
                const a = projetar(fundoAtual, guardarAtual, sim.retorno, x.meses).at(-1)!, r = projetar(fundoAtual, guardarRegra, sim.retorno, x.meses).at(-1)!;
                return (
                  <tr key={x.id} className={cn(x.id === h.id && "bg-brand-soft/50")}>
                    <td className="py-2">{x.nome} <span className="text-xs text-ink-3">({nomeMes(mudarMes(mesDe(hoje), x.meses))})</span></td>
                    <td className={cn("tabular py-2 text-right", a < 0 && "text-negative")}>{eurC(a, true)}</td>
                    <td className="tabular py-2 text-right font-semibold">{eurC(r, true)}</td>
                    <td className={cn("tabular py-2 text-right", r - a >= 0 ? "text-positive" : "text-ink-2")}>{r - a >= 0 ? "+" : ""}{eurC(r - a, true)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-3">Começa em {eurC(fundoAtual, true)}{sim.retorno ? `, com ${String(sim.retorno).replace(".", ",")}% ao ano` : ""}. É uma estimativa: não conta com inflação nem com mudanças de rendimento.</p>
      </Cartao>

      <Cartao titulo="🛟 Fundo de emergência">
        {base.essenciais ? (
          <div className="space-y-2" data-testid="emergencia">
            <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm"><span><b className="tabular">{eurC(fundoAtual, true)}</b> <span className="text-ink-3">de {eurC(alvoEmergencia, true)} ({sim.mesesEmergencia} meses × {eurC(base.essenciais, true)} essenciais)</span></span>
              <span className="text-ink-2">{mesesEmerg === 0 ? "✓ Objetivo atingido" : mesesEmerg === null ? "Sem dinheiro a ir para a emergência" : `Faltam ${mesesEmerg} ${mesesEmerg === 1 ? "mês" : "meses"} a ${eurC(paraEmergencia, true)}/mês · ${nomeMes(mudarMes(mesDe(hoje), mesesEmerg))}`}</span></p>
            <Medidor pct={alvoEmergencia ? (fundoAtual / alvoEmergencia) * 100 : 0} nivel="ok" />
          </div>
        ) : <p className="py-4 text-center text-sm text-ink-3">Ainda não há despesas essenciais suficientes para calcular.</p>}
      </Cartao>
    </div>
  );
}

const Campo = ({ nome, ajuda, children }: { nome: string; ajuda: string; children: React.ReactNode }) => (
  <div><p className="mb-1 text-xs font-medium text-ink-2">{nome}</p>{children}<p className="mt-0.5 text-[11px] text-ink-3">{ajuda}</p></div>
);

/** Campo de valor em euros (vazio = usar o valor sugerido). */
function ValorInput({ valor, placeholder, onMudar, rotulo, desligado }: { valor: number | null; placeholder: string; onMudar: (v: number | null) => void; rotulo: string; desligado?: boolean }) {
  const [txt, setTxt] = useState(valor === null ? "" : valorParaTexto(valor));
  useEffect(() => { if (desligado) setTxt(valor === null ? "" : valorParaTexto(valor)); }, [valor, desligado]);
  return (
    <label className="flex items-center gap-1">
      <input inputMode="decimal" value={txt} placeholder={placeholder} disabled={desligado} aria-label={rotulo}
        onChange={(e) => { setTxt(e.target.value); const v = e.target.value.trim() ? lerValor(e.target.value) : null; if (v === null || Number.isFinite(v)) onMudar(v === null ? null : Math.max(0, v)); }}
        className="tabular h-9 w-28 rounded-lg border border-border bg-surface px-2.5 text-right text-sm disabled:opacity-60" /> €
    </label>
  );
}
