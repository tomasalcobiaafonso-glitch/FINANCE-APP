import { useState } from "react";
import { cn, eurC } from "@/comum/util";

export interface Serie { id: string; nome: string; cor: string; valores: number[] }

/** Legenda (só com 2+ séries). A forma imita a marca: retângulo para barras. */
export function Legenda({ series, linha = false }: { series: Pick<Serie, "id" | "nome" | "cor">[]; linha?: boolean }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Legenda">
      {series.map((s) => <li key={s.id} className="flex items-center gap-1.5"><span className={linha ? "h-0.5 w-4 rounded" : "h-2.5 w-2.5 rounded-sm"} style={{ background: s.cor }} />{s.nome}</li>)}
    </ul>
  );
}

const passo = (max: number) => {
  // Passo "redondo" da grelha (em cêntimos) para ~3 linhas
  const bruto = max / 3;
  const p10 = 10 ** Math.floor(Math.log10(Math.max(bruto, 1)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p10).find((x) => x >= bruto) ?? p10 * 10;
};

/**
 * Barras verticais por mês, empilhadas por série (pessoa). Passar o rato (ou o foco) numa coluna mostra
 * o valor de cada série e o total.
 */
export function BarrasMensais({ rotulos, series, destaque, onEscolher, altura = 180 }: {
  rotulos: { chave: string; curto: string; longo: string }[];
  series: Serie[];
  destaque?: string;
  onEscolher?: (chave: string) => void;
  altura?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totais = rotulos.map((_, i) => series.reduce((s, x) => s + (x.valores[i] ?? 0), 0));
  const max = Math.max(...totais, 1);
  const p = passo(max);
  const topo = Math.ceil(max / p) * p;
  const linhas = Array.from({ length: Math.round(topo / p) + 1 }, (_, i) => i * p);

  return (
    <div className="relative">
      <div className="relative flex" style={{ height: altura }}>
        {/* Grelha recessiva com valores à esquerda */}
        <div className="pointer-events-none absolute inset-0 left-12">
          {linhas.map((v) => (
            <div key={v} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${(v / topo) * 100}%` }}>
              <span className="tabular absolute -left-12 -translate-y-1/2 text-[11px] text-ink-3">{eurC(v, true)}</span>
            </div>
          ))}
        </div>
        <div className="relative ml-12 flex flex-1 items-end">
          {rotulos.map((r, i) => (
            <button key={r.chave} type="button" data-testid="barra-mes" data-total={totais[i]}
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              onClick={() => onEscolher?.(r.chave)} aria-label={`${r.longo}: ${eurC(totais[i]!)}`}
              className={cn("group relative flex h-full flex-1 flex-col items-center justify-end rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand", hover === i && "bg-surface-2/60")}>
              <div className="flex w-[min(28px,60%)] flex-col-reverse gap-[2px]" style={{ height: `${(totais[i]! / topo) * 100}%` }}>
                {series.map((s, k) => {
                  const v = s.valores[i] ?? 0;
                  if (!v) return null;
                  const ultima = series.slice(k + 1).every((x) => !(x.valores[i] ?? 0));
                  return <div key={s.id} className={cn("w-full transition-opacity", ultima && "rounded-t-[4px]", hover !== null && hover !== i && "opacity-60")} style={{ flexGrow: v, flexBasis: 0, minHeight: 2, background: s.cor }} />;
                })}
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="ml-12 flex">
        {rotulos.map((r) => (
          <span key={r.chave} className={cn("flex-1 pt-1.5 text-center text-[11px]", r.chave === destaque ? "font-semibold text-ink" : "text-ink-3")}>{r.curto}</span>
        ))}
      </div>
      {hover !== null && (
        <div role="tooltip" className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg"
          style={{ left: `calc(3rem + (100% - 3rem) * ${(hover + 0.5) / rotulos.length})`, transform: `translateX(${hover > rotulos.length / 2 ? "-105%" : "5%"})` }}>
          <p className="mb-1 text-ink-3">{rotulos[hover]!.longo}</p>
          {series.length > 1 && series.map((s) => (
            <p key={s.id} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-ink-2"><span className="h-0.5 w-3 rounded" style={{ background: s.cor }} />{s.nome}</span>
              <span className="tabular font-semibold">{eurC(s.valores[hover] ?? 0)}</span>
            </p>
          ))}
          <p className={cn("tabular flex justify-between gap-3 font-semibold", series.length > 1 && "mt-1 border-t border-border pt-1")}>
            {series.length > 1 && <span className="font-normal text-ink-2">Total</span>}{eurC(totais[hover]!)}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Barras horizontais (categorias, lojas), empilhadas por pessoa no separador Juntos.
 * Os valores ficam sempre escritos à direita; o detalhe por pessoa aparece ao passar o rato.
 */
export function BarrasHorizontais({ linhas, series, onEscolher }: {
  linhas: { chave: string; rotulo: React.ReactNode; valores: number[] }[];
  series: Pick<Serie, "id" | "nome" | "cor">[];
  onEscolher?: (chave: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = (l: { valores: number[] }) => l.valores.reduce((a, b) => a + b, 0);
  const max = Math.max(...linhas.map(total), 1);
  return (
    <ul className="space-y-2.5">
      {linhas.map((l) => {
        const t = total(l);
        return (
          <li key={l.chave} className="relative">
            <button type="button" onClick={() => onEscolher?.(l.chave)} onPointerEnter={() => setHover(l.chave)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(l.chave)} onBlur={() => setHover(null)}
              className={cn("w-full rounded-lg px-1.5 py-1 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand", hover === l.chave && "bg-surface-2", !onEscolher && "cursor-default")}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate">{l.rotulo}</span>
                <span className="tabular shrink-0 text-ink-2">{eurC(t)}</span>
              </span>
              <span className="mt-1 flex h-2 gap-[2px]" style={{ width: `${Math.max(1, (t / max) * 100)}%` }}>
                {l.valores.map((v, k) => v > 0 && <span key={k} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" style={{ flexGrow: v, flexBasis: 0, background: series[k]?.cor, minWidth: 2 }} />)}
              </span>
            </button>
            {hover === l.chave && series.length > 1 && (
              <div role="tooltip" className="pointer-events-none absolute right-0 top-full z-10 mt-1 min-w-36 rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                {series.map((s, k) => (
                  <p key={s.id} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-ink-2"><span className="h-0.5 w-3 rounded" style={{ background: s.cor }} />{s.nome}</span>
                    <span className="tabular font-semibold">{eurC(l.valores[k] ?? 0)}</span>
                  </p>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Nível de um orçamento: cor de estado + ícone/texto (nunca só a cor). */
export const NIVEL = {
  ok: { cor: "var(--color-positive)", texto: "Dentro do previsto", simbolo: "✓" },
  warning: { cor: "var(--color-warning)", texto: "Atenção", simbolo: "!" },
  danger: { cor: "var(--color-warning)", texto: "Quase no limite", simbolo: "!!" },
  exceeded: { cor: "var(--color-negative)", texto: "Ultrapassado", simbolo: "✕" },
} as const;

export function Medidor({ pct, nivel, fina = false }: { pct: number; nivel: keyof typeof NIVEL; fina?: boolean }) {
  return (
    <div className={cn("relative w-full rounded-full bg-surface-2", fina ? "h-1.5" : "h-2.5")} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} aria-label={NIVEL[nivel].texto}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%`, background: NIVEL[nivel].cor }} />
    </div>
  );
}

/** Linha pequena (tendência) para um indicador. O último ponto fica marcado; passar o rato mostra o valor de cada mês. */
export function Sparkline({ valores, rotulos, formatar = (v) => eurC(v, true), largura = 120, altura = 32 }: {
  valores: number[]; rotulos: string[]; formatar?: (v: number) => string; largura?: number; altura?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (valores.length < 2) return null;
  const max = Math.max(...valores), min = Math.min(...valores, 0);
  const x = (i: number) => 3 + (i / (valores.length - 1)) * (largura - 6);
  const y = (v: number) => altura - 3 - ((v - min) / (max - min || 1)) * (altura - 6);
  const d = valores.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const i = hover ?? valores.length - 1;
  return (
    <div className="relative inline-block" onPointerLeave={() => setHover(null)}>
      <svg width={largura} height={altura} className="overflow-visible" role="img" aria-label={`Tendência: ${valores.map((v, k) => `${rotulos[k]} ${formatar(v)}`).join(", ")}`}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(valores.length - 1, Math.round(((e.clientX - r.left - 3) / (largura - 6)) * (valores.length - 1))))); }}>
        <path d={d} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(i)} cy={y(valores[i]!)} r={3.5} fill="var(--color-brand)" stroke="var(--color-surface)" strokeWidth={2} />
      </svg>
      {hover !== null && (
        <span role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-border bg-surface px-2 py-1 text-[11px] shadow-lg" style={{ left: x(hover), transform: "translateX(-50%)" }}>
          <span className="text-ink-3">{rotulos[hover]}</span> <b className="tabular">{formatar(valores[hover]!)}</b>
        </span>
      )}
    </div>
  );
}

/**
 * Linhas no mesmo eixo (p.ex. poupança ao ritmo atual vs. seguindo a regra). Cruz + dica com o valor de cada série
 * ao passar o rato; a legenda fica acima do gráfico.
 */
export function Linhas({ series, rotulos, altura = 220 }: { series: Serie[]; rotulos: string[]; altura?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = rotulos.length;
  const max = Math.max(...series.flatMap((s) => s.valores), 1);
  const min = Math.min(0, ...series.flatMap((s) => s.valores));
  const p = passo(max - min);
  const topo = Math.ceil(max / p) * p, fundo = Math.floor(min / p) * p;
  const linhas = Array.from({ length: Math.round((topo - fundo) / p) + 1 }, (_, i) => fundo + i * p);
  const W = 1000;
  const x = (i: number) => (n < 2 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => ((topo - v) / (topo - fundo || 1)) * altura;
  const marcas = n <= 13 ? rotulos.map((_, i) => i) : rotulos.map((_, i) => i).filter((i) => i % Math.ceil(n / 10) === 0 || i === n - 1);
  return (
    <div className="relative">
      <div className="relative ml-14" style={{ height: altura }}>
        {linhas.map((v) => (
          <div key={v} className="pointer-events-none absolute inset-x-0 border-t border-border" style={{ top: y(v) }}>
            <span className="tabular absolute -left-14 w-12 -translate-y-1/2 text-right text-[11px] text-ink-3">{eurC(v, true)}</span>
          </div>
        ))}
        <svg viewBox={`0 0 ${W} ${altura}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible"
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))))); }}
          onPointerLeave={() => setHover(null)}>
          {series.map((s) => (
            <path key={s.id} d={s.valores.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} fill="none" stroke={s.cor} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={altura} stroke="var(--color-ink-3)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="3 3" />}
        </svg>
        {hover !== null && series.map((s) => (
          <span key={s.id} className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface" style={{ left: `${(x(hover) / W) * 100}%`, top: y(s.valores[hover]!), background: s.cor }} />
        ))}
        {hover !== null && (
          <div role="tooltip" className="pointer-events-none absolute top-0 z-10 min-w-40 rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? "-108%" : "8%"})` }}>
            <p className="mb-1 text-ink-3">{rotulos[hover]}</p>
            {series.map((s) => (
              <p key={s.id} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-ink-2"><span className="h-0.5 w-3 rounded" style={{ background: s.cor }} />{s.nome}</span>
                <span className="tabular font-semibold">{eurC(s.valores[hover]!, true)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="relative ml-14 h-5">
        {marcas.map((i) => <span key={i} className="absolute top-1 -translate-x-1/2 whitespace-nowrap text-[11px] text-ink-3" style={{ left: `${(x(i) / W) * 100}%` }}>{rotulos[i]}</span>)}
      </div>
    </div>
  );
}
