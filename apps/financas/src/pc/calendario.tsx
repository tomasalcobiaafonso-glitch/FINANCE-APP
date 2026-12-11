import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn, diaLocal, eurC, nomeDia, nomeMesCurto } from "@/comum/util";
import { categoriaDe, useAnalise, useEstado } from "./estado";
import { movimentosDa } from "./calc";
import { diaSemana, NOMES_DIA, somarDias } from "./analise";
import { useNav } from "./nav";
import { Cartao } from "./resumo";
import type { MovimentoPC } from "./db";

/** Um só tom (a cor de destaque), do claro ao escuro: 5 níveis pelos quintis dos dias com gastos. */
const NIVEIS = [20, 38, 56, 76, 100].map((p) => `color-mix(in oklab, var(--color-brand) ${p}%, var(--color-surface-2))`);

export function Calendario() {
  const { movimentos, porCodigo } = useEstado();
  const { visao, ir } = useNav();
  const hoje = diaLocal();
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const [hover, setHover] = useState<{ dia: string; x: number; y: number } | null>(null);
  const ms = useMemo(() => movimentosDa(visao, movimentos), [visao, movimentos]);
  const { semGastos } = useAnalise(visao);
  const anos = [...new Set(ms.map((m) => Number(m.data.slice(0, 4))))];
  const minAno = Math.min(...anos, Number(hoje.slice(0, 4)));

  const { porDia, cortes, primeiro } = useMemo(() => {
    const porDia = new Map<string, { total: number; ms: MovimentoPC[] }>();
    for (const m of ms) {
      if (m.tipo !== "despesa" || !m.data.startsWith(String(ano))) continue;
      const d = porDia.get(m.data) ?? { total: 0, ms: [] };
      d.total += m.valorCentimos; d.ms.push(m);
      porDia.set(m.data, d);
    }
    const vs = [...porDia.values()].map((d) => d.total).sort((a, b) => a - b);
    const q = (p: number) => vs[Math.min(vs.length - 1, Math.floor(p * vs.length))] ?? 0;
    return { porDia, cortes: [q(0.2), q(0.4), q(0.6), q(0.8)], primeiro: ms.reduce((min, m) => (m.data < min ? m.data : min), "9999") };
  }, [ms, ano]);
  const nivel = (v: number) => cortes.filter((c) => v > c).length;
  const marcados = new Set(semGastos);

  // Semanas de segunda a domingo; a primeira começa na segunda antes de 1 de janeiro
  const inicio = somarDias(`${ano}-01-01`, -diaSemana(`${ano}-01-01`));
  const semanas: string[][] = [];
  for (let d = inicio; d <= `${ano}-12-31`; d = somarDias(d, 7)) semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(d, i)));
  const rotulosMes = semanas.map((s, i) => { const d = s.find((x) => x.endsWith("-01") && x.startsWith(String(ano))); return d && i < semanas.length ? nomeMesCurto(d.slice(0, 7)) : null; });

  // Resumo do ano
  const fim = `${ano}-12-31` < hoje ? `${ano}-12-31` : hoje;
  const desde = primeiro > `${ano}-01-01` ? primeiro : `${ano}-01-01`;
  let comGastos = 0, sem = 0, serie = 0, maiorSerie = 0;
  const semana = Array.from({ length: 7 }, () => ({ total: 0, dias: 0 }));
  for (let d = desde; d <= fim; d = somarDias(d, 1)) {
    const v = porDia.get(d)?.total ?? 0;
    semana[diaSemana(d)]!.total += v; semana[diaSemana(d)]!.dias++;
    if (v) { comGastos++; serie = 0; } else { sem++; serie++; maiorSerie = Math.max(maiorSerie, serie); }
  }
  const mediaSemana = semana.map((s) => (s.dias ? Math.round(s.total / s.dias) : 0));
  const maxSemana = Math.max(...mediaSemana, 1);
  const top = [...porDia.entries()].sort((a, b) => b[1].total - a[1].total)[0];
  const h = hover && porDia.get(hover.dia);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 self-start rounded-xl bg-surface p-1 w-fit">
        <button onClick={() => setAno(ano - 1)} disabled={ano <= minAno} aria-label="Ano anterior" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-30"><ChevronLeft className="size-4" /></button>
        <span className="min-w-20 text-center text-sm font-medium" data-testid="ano">{ano}</span>
        <button onClick={() => setAno(ano + 1)} disabled={ano >= Number(hoje.slice(0, 4))} aria-label="Ano seguinte" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-30"><ChevronRight className="size-4" /></button>
      </div>

      <Cartao titulo={`Gastos por dia · ${ano}`} acao={
        <div className="flex items-center gap-1.5 text-[11px] text-ink-3" aria-label="Legenda">
          <span>Menos</span><span className="size-3 rounded-[3px] bg-surface-2" />
          {NIVEIS.map((c) => <span key={c} className="size-3 rounded-[3px]" style={{ background: c }} />)}<span>Mais</span>
          <span className="ml-3 flex items-center gap-1"><span className="grid size-3 place-items-center rounded-[3px] bg-surface-2"><span className="size-1.5 rounded-full bg-positive" /></span>“Hoje não gastei”</span>
        </div>}>
        <div className="relative overflow-x-auto pb-1" onPointerLeave={() => setHover(null)}>
          <div className="grid min-w-[760px] gap-[3px]" style={{ gridTemplateColumns: `28px repeat(${semanas.length}, minmax(10px, 1fr))` }}>
            <span />
            {rotulosMes.map((r, i) => <span key={i} className="h-4 whitespace-nowrap text-[11px] text-ink-3">{r}</span>)}
            {Array.from({ length: 7 }, (_, l) => (
              <div key={l} className="contents">
                <span className="self-center pr-1 text-right text-[10px] text-ink-3">{l % 2 === 0 ? NOMES_DIA[l]!.slice(0, 3) : ""}</span>
                {semanas.map((s) => {
                  const d = s[l]!;
                  if (!d.startsWith(String(ano))) return <span key={d} />;
                  const v = porDia.get(d)?.total ?? 0;
                  const futuro = d > hoje;
                  return (
                    <button key={d} type="button" data-testid="dia-calendario" data-dia={d} data-total={v} disabled={futuro}
                      aria-label={`${nomeDia(d)}: ${v ? eurC(v) : "sem gastos"}`}
                      onPointerEnter={(e) => { const r = (e.currentTarget.offsetParent as HTMLElement).getBoundingClientRect(), b = e.currentTarget.getBoundingClientRect(); setHover({ dia: d, x: b.left - r.left + 7, y: b.top - r.top }); }}
                      onFocus={(e) => { const r = (e.currentTarget.offsetParent as HTMLElement).getBoundingClientRect(), b = e.currentTarget.getBoundingClientRect(); setHover({ dia: d, x: b.left - r.left + 7, y: b.top - r.top }); }}
                      onClick={() => v && ir("movimentos", { dia: d })}
                      className={cn("grid aspect-square w-full place-items-center rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ink", futuro && "opacity-30", d === hoje && "ring-1 ring-ink", hover?.dia === d && "ring-2 ring-ink")}
                      style={{ background: v ? NIVEIS[nivel(v)] : "var(--color-surface-2)" }}>
                      {!v && marcados.has(d) && <span className="size-[35%] rounded-full bg-positive" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {hover && (
            <div role="tooltip" className="pointer-events-none absolute z-10 min-w-44 rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg"
              style={{ left: hover.x, top: hover.y, transform: `translate(${hover.x > 500 ? "-105%" : "12px"}, -30%)` }}>
              <p className="text-ink-3">{nomeDia(hover.dia)}</p>
              <p className="tabular text-sm font-semibold">{h ? eurC(h.total) : marcados.has(hover.dia) ? "🐥 Marcado sem gastos" : "Sem gastos"}</p>
              {h && h.ms.sort((a, b) => b.valorCentimos - a.valorCentimos).slice(0, 3).map((m) => (
                <p key={m.id} className="flex justify-between gap-3 text-ink-2"><span className="truncate">{m.loja ?? categoriaDe(porCodigo, m).nome}</span><span className="tabular">{eurC(m.valorCentimos)}</span></p>
              ))}
              {h && h.ms.length > 3 && <p className="text-ink-3">+{h.ms.length - 3} · clique para ver</p>}
            </div>
          )}
        </div>
      </Cartao>

      <div className="grid gap-5 lg:grid-cols-3">
        <Cartao titulo="O ano em dias">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-ink-3">Dias com gastos</dt><dd className="tabular text-xl font-semibold" data-testid="dias-com-gastos">{comGastos}</dd></div>
            <div><dt className="text-xs text-ink-3">Dias sem gastos</dt><dd className="tabular text-xl font-semibold" data-testid="dias-sem-gastos">{sem}</dd></div>
            <div><dt className="text-xs text-ink-3">Mais dias seguidos sem gastar</dt><dd className="tabular text-xl font-semibold">{maiorSerie}</dd></div>
            <div><dt className="text-xs text-ink-3">Dia mais caro</dt><dd>{top ? <button className="text-left hover:underline" onClick={() => ir("movimentos", { dia: top[0] })}><span className="tabular block text-xl font-semibold">{eurC(top[1].total, true)}</span><span className="text-xs text-ink-3">{nomeDia(top[0])}</span></button> : "—"}</dd></div>
          </dl>
        </Cartao>
        <Cartao titulo="Média por dia da semana" className="lg:col-span-2">
          <ul className="flex h-36 items-end gap-3" aria-label="Média gasta por dia da semana">
            {mediaSemana.map((v, i) => (
              <li key={i} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${NOMES_DIA[i]}: ${eurC(v)}`}>
                <span className="tabular text-[11px] text-ink-2">{eurC(v, true)}</span>
                <span className="w-full max-w-10 rounded-t-[4px] bg-brand" style={{ height: `${(v / maxSemana) * 75}%`, minHeight: v ? 2 : 0 }} />
                <span className="text-[11px] text-ink-3">{NOMES_DIA[i]!.slice(0, 3)}</span>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
    </div>
  );
}
