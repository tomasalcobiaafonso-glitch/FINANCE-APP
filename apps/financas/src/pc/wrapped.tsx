import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Gift, Pause, Play, X } from "lucide-react";
import { Emoji } from "@/comum/emoji";
import { LogoLoja } from "@/comum/logo";
import { animacoesReduzidas, preferencias } from "@/comum/preferencias";
import { cn, diaLocal, eurC, mudarMes, nomeDia, nomeMes, nomeMesCurto } from "@/comum/util";
import { categoriaDe, corPessoa, useAnalise, useEstado } from "./estado";
import { JUNTOS, nomeDe } from "./db";
import { movimentosDa, pessoasDa } from "./calc";
import { ehFixa, NOMES_DIA, somarDias } from "./analise";
import { abreEm, dadosWrapped, edicaoDe, edicoesDisponiveis, type DadosWrapped, type Edicao } from "./wrapped-dados";
import { useNav } from "./nav";
import { Vazio } from "./resumo";

// ------------------------------------------------------------------ edições vistas

const CHAVE_VISTOS = "financas-wrapped-vistos";
const vistos = (): string[] => { try { return JSON.parse(localStorage.getItem(CHAVE_VISTOS) ?? "[]") as string[]; } catch { return []; } };
const marcarVisto = (chave: string) => localStorage.setItem(CHAVE_VISTOS, JSON.stringify([...new Set([...vistos(), chave])]));
export const nomeEdicao = (e: Edicao) => (e.tipo === "ano" ? e.chave : nomeMes(e.chave, false));

/** Aviso no Resumo quando há um Wrapped novo (o mais recente que ainda não foi visto). */
export function AvisoWrapped() {
  const { movimentos } = useEstado();
  const { ir } = useNav();
  const [, forcar] = useState(0);
  const e = edicoesDisponiveis(movimentos, diaLocal())[0];
  if (!e || vistos().includes(e.chave)) return null;
  return (
    <div data-testid="aviso-wrapped" className="relative flex flex-wrap items-center gap-3 overflow-hidden rounded-2xl p-4 text-white shadow-lg" style={{ background: "linear-gradient(110deg,#4c1d95,#be185d 55%,#f59e0b)" }}>
      <span className="festa-salta text-3xl">🎁</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">O Wrapped {e.tipo === "ano" ? `de ${e.chave}` : `de ${nomeEdicao(e).toLowerCase()}`} está pronto!</p>
        <p className="text-sm text-white/80">{e.tipo === "ano" ? "O ano inteiro em números, com festa no fim." : "O mês em números: a categoria, a loja e o dia que marcaram."}</p>
      </div>
      <button onClick={() => ir("wrapped", { wrapped: e.chave })} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#4c1d95] hover:bg-white/90">Ver agora</button>
      <button onClick={() => { marcarVisto(e.chave); forcar((x) => x + 1); }} aria-label="Dispensar" className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/15"><X className="size-4" /></button>
    </div>
  );
}

// ------------------------------------------------------------------ secção

const GRADIENTES = [
  "linear-gradient(135deg,#1e1b4b,#7c3aed 55%,#db2777)",
  "linear-gradient(160deg,#042f2e,#0f766e 50%,#84cc16)",
  "linear-gradient(135deg,#431407,#c2410c 50%,#facc15)",
  "linear-gradient(150deg,#0c0a09,#1d4ed8 55%,#06b6d4)",
  "linear-gradient(135deg,#500724,#be123c 50%,#fb923c)",
  "linear-gradient(160deg,#172554,#4338ca 50%,#a855f7)",
  "linear-gradient(135deg,#052e16,#15803d 50%,#fde047)",
];

export function Wrapped() {
  const { movimentos } = useEstado();
  const { filtro } = useNav();
  const hoje = diaLocal();
  const edicoes = edicoesDisponiveis(movimentos, hoje);
  const [aberta, setAberta] = useState<string | null>(filtro.wrapped ?? null);
  useEffect(() => { if (filtro.wrapped) setAberta(filtro.wrapped); }, [filtro]);
  const proximo = [edicaoDe(hoje.slice(0, 7)), edicaoDe(hoje.slice(0, 4))].map(abreEm).filter((d) => d > hoje).sort()[0] ?? abreEm(edicaoDe(mudarMes(hoje.slice(0, 7), 1)));

  return (
    <div className="space-y-5">
      <div className="sobre-fundo">
        <h1 className="text-xl font-semibold">🎁 Wrapped</h1>
        <p className="text-sm text-ink-2">O resumo animado de cada mês (no último dia do mês) e do ano (a 30 de dezembro). O próximo abre a {nomeDia(proximo).replace(/^./, (c) => c.toLowerCase())}.</p>
      </div>
      {edicoes.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {edicoes.map((e, i) => (
            <li key={e.chave} className={cn(e.tipo === "ano" && "sm:col-span-2")}>
              <button data-testid="edicao-wrapped" onClick={() => setAberta(e.chave)} className={cn("group relative flex w-full flex-col justify-between overflow-hidden rounded-3xl p-5 text-left text-white shadow-lg transition-transform hover:-translate-y-1 hover:shadow-xl", e.tipo === "ano" ? "h-full min-h-48" : "aspect-[4/3]")}
                style={{ background: GRADIENTES[i % GRADIENTES.length] }}>
                <span className="text-xs font-semibold uppercase tracking-widest text-white/70">{e.tipo === "ano" ? "O ano" : "O mês"}</span>
                <span className={cn("font-black tracking-tight", e.tipo === "ano" ? "text-6xl" : "text-4xl")}>{nomeEdicao(e)}{e.tipo === "mes" && <span className="block text-lg font-semibold text-white/70">{e.chave.slice(0, 4)}</span>}</span>
                <span className="flex items-center gap-2 text-sm font-semibold"><Play className="size-4 fill-current" /> Ver {!vistos().includes(e.chave) && <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px]">novo</span>}</span>
                <span className="absolute -right-4 -top-4 text-7xl opacity-30 transition-transform group-hover:rotate-12 group-hover:scale-110">{e.tipo === "ano" ? "🏆" : "🎁"}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <div className="rounded-2xl bg-surface"><Vazio>Ainda não há nenhum Wrapped. O primeiro abre a {nomeDia(proximo).replace(/^./, (c) => c.toLowerCase())}. 🎁</Vazio></div>}
      {aberta && <Reprodutor edicao={edicaoDe(aberta)} onFechar={() => setAberta(null)} />}
    </div>
  );
}

// ------------------------------------------------------------------ reprodutor

/** Número que sobe de 0 até ao valor. */
function useContador(alvo: number, ativo: boolean, ms = 1400) {
  const [v, setV] = useState(animacoesReduzidas() ? alvo : 0);
  useEffect(() => {
    if (!ativo) return;
    if (animacoesReduzidas()) { setV(alvo); return; }
    const t0 = performance.now();
    let id = 0;
    const passo = (t: number) => { const p = Math.min(1, (t - t0) / ms); setV(Math.round(alvo * (1 - (1 - p) ** 3))); if (p < 1) id = requestAnimationFrame(passo); };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, ativo, ms]);
  return v;
}

const Letras = ({ texto, className }: { texto: string; className?: string }) => (
  <span className={cn("inline-flex flex-wrap justify-center", className)} aria-label={texto}>
    {[...texto].map((c, i) => <span key={i} aria-hidden className="festa-letra festa-brilho inline-block" style={{ animationDelay: `${i * 0.06}s, ${0.6 + i * 0.06}s, 0s` }}>{c === " " ? " " : c}</span>)}
  </span>
);
const Sobe = ({ atraso = 0, className, children }: { atraso?: number; className?: string; children: React.ReactNode }) => (
  <div className={cn("festa-sobe", className)} style={{ animationDelay: `${atraso}s` }}>{children}</div>
);
const Chuva = ({ emojis, n = 14 }: { emojis: string[]; n?: number }) => {
  const itens = useRef(Array.from({ length: n }, (_, i) => ({ e: emojis[i % emojis.length]!, x: Math.random() * 100, atraso: Math.random() * 3, dur: 3 + Math.random() * 3, tam: 1.4 + Math.random() * 1.8, roda: Math.random() * 720 - 360, balanco: Math.random() * 80 - 40 })));
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {itens.current.map((x, i) => <span key={i} className="festa-cai absolute -top-16" style={{ left: `${x.x}%`, fontSize: `${x.tam}rem`, animationDelay: `${x.atraso}s`, animationDuration: `${x.dur}s`, animationIterationCount: "infinite", "--roda": `${x.roda}deg`, "--balanco": `${x.balanco}px` } as React.CSSProperties}>{x.e}</span>)}
    </div>
  );
};

interface Slide { id: string; fundo: string; dur?: number; conteudo: (ativo: boolean) => React.ReactNode; confettis?: boolean }

function Reprodutor({ edicao, onFechar }: { edicao: Edicao; onFechar: () => void }) {
  const { movimentos, pessoas, porCodigo } = useEstado();
  const { visao } = useNav();
  const { grupoDe, recorrentes } = useAnalise(visao);
  const ps = pessoasDa(visao, pessoas);
  const d = useMemo(() => dadosWrapped(movimentosDa(visao, movimentos), ps, edicao, grupoDe, (m) => ehFixa(m, recorrentes)), [visao, movimentos, edicao.chave, grupoDe, recorrentes]); // eslint-disable-line react-hooks/exhaustive-deps
  const slides = useMemo(() => criarSlides(d, ps.map((p) => ({ id: p.id, nome: nomeDe(p), cor: corPessoa(p) })), (c) => categoriaDe(porCodigo, { categoria: { codigo: c, nome: c }, tipo: "despesa" }), visao === JUNTOS), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const s = slides[i]!;
  const dur = (s.dur ?? 6) * 1000;

  useEffect(() => { marcarVisto(edicao.chave); }, [edicao.chave]);
  const ir = useCallback((n: number) => { setProgresso(0); setI((x) => Math.max(0, Math.min(slides.length - 1, x + n))); }, [slides.length]);

  // Avança sozinho (pausa com o botão, com o rato premido ou no último)
  useEffect(() => {
    if (pausa || i === slides.length - 1) return;
    let t0 = performance.now() - progresso * dur, id = 0;
    const passo = (t: number) => {
      const p = (t - t0) / dur;
      if (p >= 1) { ir(1); return; }
      setProgresso(p); id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(id); t0 = 0; };
  }, [i, pausa, dur, ir]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
      else if (e.key === "ArrowRight") ir(1);
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === " ") { e.preventDefault(); setPausa((p) => !p); }
    };
    addEventListener("keydown", tecla);
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", tecla); document.body.style.overflow = ""; };
  }, [ir, onFechar]);

  // Confettis no primeiro e no último
  useEffect(() => {
    if (!s.confettis || animacoesReduzidas()) return;
    const exagerado = preferencias().animacoes === "exageradas";
    const cores = ["#f5b301", "#22c55e", "#ffffff", "#ec4899", "#06b6d4", "#a855f7"];
    confetti({ particleCount: exagerado ? 200 : 110, spread: 120, startVelocity: 50, origin: { y: 0.55 }, colors: cores, zIndex: 95 });
    if (!exagerado) return;
    const fim = Date.now() + 2500;
    const id = setInterval(() => {
      if (Date.now() > fim) return clearInterval(id);
      confetti({ particleCount: 6, angle: 60, spread: 65, origin: { x: 0, y: 0.8 }, colors: cores, zIndex: 95 });
      confetti({ particleCount: 6, angle: 120, spread: 65, origin: { x: 1, y: 0.8 }, colors: cores, zIndex: 95 });
    }, 150);
    return () => { clearInterval(id); confetti.reset(); };
  }, [s]);

  return (
    <div role="dialog" aria-modal="true" aria-label={`Wrapped de ${nomeEdicao(edicao)}`} data-testid="wrapped" className="fixed inset-0 z-[80] grid place-items-center bg-black/85 backdrop-blur-sm animate-[fade_.2s_ease-out]">
      <div className="relative h-[min(92dvh,820px)] w-[min(94vw,480px)] overflow-hidden rounded-[2rem] text-white shadow-2xl transition-[background] duration-700" style={{ background: s.fundo }}
        onPointerDown={() => setPausa(true)} onPointerUp={() => setPausa(false)}>
        {/* Barras de progresso */}
        <div className="absolute inset-x-4 top-3 z-20 flex gap-1">
          {slides.map((x, k) => (
            <span key={x.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <span className="block h-full rounded-full bg-white" style={{ width: `${k < i ? 100 : k === i ? (i === slides.length - 1 ? 100 : progresso * 100) : 0}%` }} />
            </span>
          ))}
        </div>
        <div className="absolute right-3 top-6 z-30 flex gap-1">
          <button onClick={(e) => { e.stopPropagation(); setPausa((p) => !p); }} onPointerDown={(e) => e.stopPropagation()} aria-label={pausa ? "Continuar" : "Pausa"} className="grid size-9 place-items-center rounded-full hover:bg-white/15">{pausa ? <Play className="size-4 fill-current" /> : <Pause className="size-4 fill-current" />}</button>
          <button onClick={(e) => { e.stopPropagation(); onFechar(); }} onPointerDown={(e) => e.stopPropagation()} aria-label="Fechar" className="grid size-9 place-items-center rounded-full hover:bg-white/15"><X className="size-5" /></button>
        </div>
        <p className="absolute left-5 top-7 z-20 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-white/80"><Gift className="size-3.5" /> Wrapped · {nomeEdicao(edicao)}</p>

        <div key={s.id} data-testid={`slide-${s.id}`} className="absolute inset-0 flex flex-col items-center justify-center px-7 pb-12 pt-16 text-center animate-[fade_.35s_ease-out]">
          {s.conteudo(true)}
        </div>

        {/* Zonas de toque: esquerda volta, direita avança */}
        <button aria-label="Anterior" onClick={() => ir(-1)} className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-w-resize" />
        <button aria-label="Seguinte" onClick={() => (i === slides.length - 1 ? onFechar() : ir(1))} className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-e-resize" />
        <p className="absolute inset-x-0 bottom-4 z-20 text-center text-[11px] text-white/60">{i + 1} / {slides.length} · ← → para navegar · espaço para pausar</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ os diapositivos

type CatInfo = { emoji: string; nome: string };

function criarSlides(d: DadosWrapped, ps: { id: string; nome: string; cor: string }[], cat: (c: string) => CatInfo, juntos: boolean): Slide[] {
  const e = d.edicao;
  const nome = nomeEdicao(e);
  const vos = juntos ? "vosso" : "seu";
  const g = (k: number) => GRADIENTES[k % GRADIENTES.length]!;
  const slides: Slide[] = [];

  slides.push({ id: "intro", fundo: g(0), dur: 5, confettis: true, conteudo: () => (
    <>
      <Chuva emojis={["🎁", "✨", "💸", "🎉", "💜"]} />
      <span className="festa-salta mb-4 text-7xl">🎁</span>
      <p className="festa-sobe text-sm font-semibold uppercase tracking-[0.3em] text-white/80">O {vos} {e.tipo === "ano" ? "ano" : "mês"}</p>
      <h2 className="my-3 text-6xl font-black tracking-tight"><Letras texto={nome.toUpperCase()} /></h2>
      <Sobe atraso={1.2}><p className="text-lg text-white/85">{juntos ? ps.map((p) => p.nome).join(" & ") : ps[0]?.nome}, preparados? Vamos aos números.</p></Sobe>
    </>
  ) });

  slides.push({ id: "total", fundo: g(3), conteudo: (a) => <Total d={d} ativo={a} juntos={juntos} /> });

  const top = d.categorias[0];
  if (top) slides.push({ id: "categoria", fundo: g(2), dur: 7, conteudo: () => {
    const c = cat(top.codigo);
    return (
      <>
        <p className="festa-sobe text-lg text-white/85">A categoria que mais levou foi…</p>
        <span className="festa-salta my-5 text-8xl"><Emoji e={c.emoji} /></span>
        <Sobe atraso={0.7}><h2 className="text-4xl font-black">{c.nome}</h2><p className="mt-1 text-xl font-semibold">{eurC(top.valor)} · {Math.round((top.valor / d.gasto) * 100)}%</p></Sobe>
        <Sobe atraso={1.3} className="mt-7 w-full space-y-2 text-left">
          {d.categorias.slice(1, 4).map((x, k) => { const ci = cat(x.codigo); return (
            <div key={x.codigo}><p className="flex justify-between text-sm"><span><Emoji e={ci.emoji} /> {ci.nome}</span><span className="tabular">{eurC(x.valor, true)}</span></p>
              <span className="mt-1 block h-2 rounded-full bg-white/20"><span className="wrapped-barra block h-full rounded-full bg-white" style={{ width: `${(x.valor / top.valor) * 100}%`, animationDelay: `${1.5 + k * 0.2}s` }} /></span></div>
          ); })}
        </Sobe>
      </>
    );
  } });

  if (d.topLoja) slides.push({ id: "loja", fundo: g(1), dur: 6, conteudo: () => (
    <>
      <p className="festa-sobe text-lg text-white/85">{juntos ? "A vossa" : "A sua"} loja do coração</p>
      <div className="my-6 grid size-36 place-items-center"><div className="wrapped-zoom rounded-full shadow-2xl ring-4 ring-white/80"><LogoLoja loja={d.topLoja!.loja} tamanho="lg" emoji="🛍️" /></div></div>
      <Sobe atraso={0.8}><h2 className="text-4xl font-black">{d.topLoja!.loja}</h2></Sobe>
      <Sobe atraso={1.2}><p className="mt-2 text-xl">{d.topLoja!.vezes} {d.topLoja!.vezes === 1 ? "visita" : "visitas"} · {eurC(d.topLoja!.total)}</p></Sobe>
      <Sobe atraso={1.8}><p className="mt-6 text-sm text-white/75">No total, {d.lojasDiferentes} {d.lojasDiferentes === 1 ? "loja diferente" : "lojas diferentes"}.</p></Sobe>
    </>
  ) });

  if (d.diaMaisCaro) slides.push({ id: "dia", fundo: g(4), conteudo: (a) => <DiaCaro d={d} ativo={a} /> });

  if (d.cafe.vezes) slides.push({ id: "cafe", fundo: g(2), conteudo: () => (
    <>
      <Chuva emojis={["☕", "🥐", "🍪", "🧃"]} n={12} />
      <p className="festa-sobe text-lg text-white/85">O efeito café</p>
      <span className="festa-salta my-4 text-8xl">☕</span>
      <Sobe atraso={0.6}><h2 className="text-5xl font-black">{eurC(d.cafe.total)}</h2></Sobe>
      <Sobe atraso={1}><p className="mt-2 text-lg">em {d.cafe.vezes} {d.cafe.vezes === 1 ? "compra" : "compras"} abaixo de 5 €</p></Sobe>
      <Sobe atraso={1.6}><p className="mt-5 text-sm text-white/75">Pequenas, mas juntas dão {Math.round(d.cafe.total / 80)} bicas. 🤏</p></Sobe>
    </>
  ) });

  slides.push({ id: "sem-gastos", fundo: g(6), conteudo: () => <SemGastos d={d} /> });

  if (d.taxaPoupanca !== null) slides.push({ id: "poupanca", fundo: g(5), conteudo: (a) => <Poupanca d={d} ativo={a} juntos={juntos} /> });

  if (juntos && ps.length > 1 && d.gasto) slides.push({ id: "casal", fundo: g(0), conteudo: () => {
    const mais = [...d.porPessoa].sort((a, b) => b.valor - a.valor)[0]!;
    return (
      <>
        <p className="festa-sobe text-lg text-white/85">A dois, quem pagou o quê?</p>
        <span className="festa-salta my-4 text-7xl">💑</span>
        <Sobe atraso={0.6} className="w-full">
          <div className="flex h-14 w-full gap-1 overflow-hidden rounded-2xl">
            {d.porPessoa.map((x, k) => <span key={x.pessoaId} className="wrapped-barra grid h-full place-items-center text-sm font-bold" style={{ width: `${(x.valor / d.gasto) * 100}%`, background: ps[k]!.cor, animationDelay: `${0.8 + k * 0.25}s` }}>{Math.round((x.valor / d.gasto) * 100)}%</span>)}
          </div>
          <ul className="mt-3 flex justify-between text-sm">{d.porPessoa.map((x, k) => <li key={x.pessoaId} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: ps[k]!.cor }} />{ps[k]!.nome} · {eurC(x.valor, true)}</li>)}</ul>
        </Sobe>
        <Sobe atraso={1.6}><p className="mt-6 text-lg">{ps.find((p) => p.id === mais.pessoaId)?.nome} pagou mais {Math.round((mais.valor / d.gasto) * 100) === 50 ? "— mas foi quase taco a taco!" : "desta vez. 💸"}</p></Sobe>
      </>
    );
  } });

  if (e.tipo === "ano") slides.push({ id: "meses", fundo: g(3), dur: 7, conteudo: () => {
    const max = Math.max(...d.meses, 1);
    const k = d.meses.indexOf(max);
    return (
      <>
        <p className="festa-sobe text-lg text-white/85">Mês a mês</p>
        <div className="my-6 flex h-52 w-full items-end gap-1.5" aria-label="Despesas por mês">
          {d.meses.map((v, m) => <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className={cn("wrapped-sobe w-full rounded-t-md", m === k ? "bg-white" : "bg-white/45")} style={{ height: `${(v / max) * 100}%`, animationDelay: `${0.3 + m * 0.08}s` }} />
            <span className="text-[10px] text-white/70">{nomeMesCurto(`${e.chave}-${String(m + 1).padStart(2, "0")}`).slice(0, 3)}</span>
          </div>)}
        </div>
        <Sobe atraso={1.4}><p className="text-xl">O mês mais caro foi <b>{nomeMes(`${e.chave}-${String(k + 1).padStart(2, "0")}`, false)}</b>: {eurC(max, true)}</p></Sobe>
      </>
    );
  } });

  slides.push({ id: "personalidade", fundo: g(5), dur: 7, conteudo: () => (
    <>
      <Chuva emojis={[d.personalidade.emoji, "✨"]} n={10} />
      <p className="festa-sobe text-lg text-white/85">A {juntos ? "vossa" : "sua"} personalidade financeira</p>
      <span className="festa-salta my-5 text-8xl">{d.personalidade.emoji}</span>
      <h2 className="text-4xl font-black"><Letras texto={d.personalidade.nome} /></h2>
      <Sobe atraso={1.4}><p className="mt-4 text-lg text-white/90">{d.personalidade.texto}</p></Sobe>
    </>
  ) });

  slides.push({ id: "fim", fundo: g(0), confettis: true, conteudo: () => (
    <>
      <p className="festa-sobe text-sm font-semibold uppercase tracking-[0.3em] text-white/80">{nome} em resumo</p>
      <Sobe atraso={0.3} className="mt-5 grid w-full grid-cols-2 gap-3 text-left">
        {[
          ["💸", "Gasto", eurC(d.gasto, true)],
          ["🧾", "Compras", String(d.compras)],
          ["🏆", "Categoria", d.categorias[0] ? cat(d.categorias[0].codigo).nome : "—"],
          ["🛍️", "Loja", d.topLoja?.loja ?? "—"],
          ["🐥", "Dias sem gastos", String(d.diasSemGastos)],
          ["🐷", "Poupança", d.taxaPoupanca === null ? "—" : `${d.taxaPoupanca}%`],
        ].map(([em, n, v], k) => (
          <div key={n} className="festa-sobe rounded-2xl bg-white/15 p-3 backdrop-blur" style={{ animationDelay: `${0.4 + k * 0.12}s` }}>
            <p className="text-xs text-white/75">{em} {n}</p><p className="truncate text-lg font-bold">{v}</p>
          </div>
        ))}
      </Sobe>
      <Sobe atraso={1.3}><p className="mt-5 text-3xl">{d.personalidade.emoji} <b>{d.personalidade.nome}</b></p></Sobe>
      <Sobe atraso={1.8}><p className="mt-3 text-sm text-white/75">Até ao próximo Wrapped! 👋</p></Sobe>
    </>
  ) });

  return slides;
}

function Total({ d, ativo, juntos }: { d: DadosWrapped; ativo: boolean; juntos: boolean }) {
  const v = useContador(d.gasto, ativo, 1800);
  const anterior = d.edicao.tipo === "mes" ? nomeMes(mudarMes(d.edicao.chave, -1), false).toLowerCase() : String(Number(d.edicao.chave) - 1);
  return (
    <>
      <Chuva emojis={["💸", "💶", "🪙"]} n={12} />
      <p className="festa-sobe text-lg text-white/85">{juntos ? "Gastaram" : "Gastou"}</p>
      <h2 className="tabular my-3 text-6xl font-black tracking-tight" data-testid="wrapped-total">{eurC(v)}</h2>
      <Sobe atraso={0.8}><p className="text-xl">em {d.compras} {d.compras === 1 ? "compra" : "compras"}</p></Sobe>
      {d.variacao !== null && <Sobe atraso={1.5}><p className="mt-6 rounded-full bg-white/15 px-4 py-2 text-sm">{d.variacao === 0 ? `Igual a ${anterior}` : `${d.variacao > 0 ? "📈 Mais" : "📉 Menos"} ${Math.abs(d.variacao)}% do que em ${anterior}`}</p></Sobe>}
    </>
  );
}

function DiaCaro({ d, ativo }: { d: DadosWrapped; ativo: boolean }) {
  const v = useContador(d.diaMaisCaro!.valor, ativo);
  const m = d.diaMaisCaro!.maior;
  return (
    <>
      <p className="festa-sobe text-lg text-white/85">O dia mais caro <span className="text-white/60">(sem contar as fixas)</span></p>
      <span className="festa-salta my-4 text-7xl">📅</span>
      <Sobe atraso={0.5}><h2 className="text-3xl font-black">{nomeDia(d.diaMaisCaro!.data)}</h2></Sobe>
      <p className="tabular mt-3 text-5xl font-black">{eurC(v)}</p>
      <Sobe atraso={1.4}><p className="mt-5 flex items-center justify-center gap-2 text-sm text-white/85">A maior compra: {m.loja && <LogoLoja loja={m.loja} tamanho="sm" />} {m.loja ?? m.categoria.nome} · {eurC(m.valorCentimos)}</p></Sobe>
    </>
  );
}

function SemGastos({ d }: { d: DadosWrapped }) {
  const dias: string[] = [];
  for (let x = d.edicao.inicio; x <= d.edicao.fim; x = somarDias(x, 1)) dias.push(x);
  const comGasto = new Set(d.diasComGastos);
  const n = d.diasSemGastos;
  return (
    <>
      <p className="festa-sobe text-lg text-white/85">Dias sem gastar nada</p>
      <span className="festa-salta my-3 text-7xl">🐥</span>
      <h2 className="text-6xl font-black">{n}</h2>
      <Sobe atraso={0.6}><p className="mt-1 text-lg">de {d.diasNoPeriodo} dias</p></Sobe>
      {d.edicao.tipo === "mes" && (
        <div className="mt-6 grid grid-cols-7 gap-1.5" aria-hidden>
          {dias.map((x, k) => <span key={x} className={cn("festa-sobe size-6 rounded-md", x >= d.primeiroRegisto && !comGasto.has(x) ? "bg-yellow-300" : "bg-white/20")} style={{ animationDelay: `${0.8 + k * 0.03}s` }} />)}
        </div>
      )}
      <Sobe atraso={1.8}><p className="mt-5 text-sm text-white/80">{n >= d.diasNoPeriodo / 3 ? "O pintinho está orgulhoso! 🐥💛" : d.diaSemanaFavorito !== null ? `O dia favorito para compras: ${NOMES_DIA[d.diaSemanaFavorito]}.` : ""}</p></Sobe>
    </>
  );
}

function Poupanca({ d, ativo, juntos }: { d: DadosWrapped; ativo: boolean; juntos: boolean }) {
  const t = d.taxaPoupanca!;
  const v = useContador(Math.abs(t), ativo);
  return (
    <>
      {t >= 20 && <Chuva emojis={["🐷", "💰", "✨"]} n={10} />}
      <p className="festa-sobe text-lg text-white/85">Do que entrou, {juntos ? "guardaram" : "guardou"}</p>
      <h2 className="tabular my-4 text-8xl font-black">{t < 0 ? "−" : ""}{v}%</h2>
      <Sobe atraso={0.8}><p className="text-xl">{eurC(d.recebido - d.gasto)} de {eurC(d.recebido, true)}</p></Sobe>
      <Sobe atraso={1.4}><p className="mt-6 text-lg text-white/90">{t >= 30 ? "Nível esquilo profissional. 🐿️" : t >= 20 ? "Acima dos 20% da regra 50/30/20! 🎯" : t >= 0 ? "Cada euro guardado conta. 💪" : "Gastou-se mais do que entrou. Próximo é melhor! 🌱"}</p></Sobe>
    </>
  );
}
