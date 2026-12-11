import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Emoji } from "./emoji";
import { preferencias } from "./preferencias";
import { eurC } from "./util";

/**
 * Festas em ecrã inteiro. Lançam-se de qualquer sítio com lancarPayday(valor) / lancarFesta(…)
 * e aparecem por cima de tudo. Respeitam a opção "Animações" da Personalização.
 */
type Festa = { tipo: "payday"; valor: number } | { tipo: "marco"; emoji: string; titulo: string; texto: string };
const EVENTO = "financas:festa";

export const lancarPayday = (valorCentimos: number) => dispatchEvent(new CustomEvent<Festa>(EVENTO, { detail: { tipo: "payday", valor: valorCentimos } }));
export const lancarFesta = (emoji: string, titulo: string, texto: string) => dispatchEvent(new CustomEvent<Festa>(EVENTO, { detail: { tipo: "marco", emoji, titulo, texto } }));

const DINHEIRO = ["💸", "💵", "💰", "🤑", "💶", "🪙", "💎"];
const aleatorio = (a: number, b: number) => a + Math.random() * (b - a);

export function Festas() {
  const [festa, setFesta] = useState<(Festa & { chave: number }) | null>(null);
  useEffect(() => {
    const ouvir = (e: Event) => {
      const d = (e as CustomEvent<Festa>).detail;
      if (preferencias().animacoes === "reduzidas") return; // "Poucas": só o aviso normal
      setFesta({ ...d, chave: Date.now() });
    };
    addEventListener(EVENTO, ouvir);
    return () => removeEventListener(EVENTO, ouvir);
  }, []);
  if (!festa) return null;
  const fechar = () => setFesta(null);
  return festa.tipo === "payday" ? <Payday key={festa.chave} valor={festa.valor} onFim={fechar} /> : <Marco key={festa.chave} {...festa} onFim={fechar} />;
}

/** Confettis em rajadas dos dois lados + chuva de notas (canvas-confetti desenha os emojis). */
function chuvaDeConfettis(exagerado: boolean, fim: number) {
  const notas = ["💸", "💵", "💰", "🤑"].map((text) => confetti.shapeFromText({ text, scalar: 2.2 }));
  const cores = ["#f5b301", "#22c55e", "#ffffff", "#ea6a2a", "#ec4899", "#4f46e5"];
  confetti({ particleCount: exagerado ? 220 : 120, spread: 110, startVelocity: 55, origin: { y: 0.6 }, colors: cores, zIndex: 90 });
  const id = setInterval(() => {
    if (Date.now() > fim) return clearInterval(id);
    confetti({ particleCount: 7, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors: cores, zIndex: 90 });
    confetti({ particleCount: 7, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors: cores, zIndex: 90 });
    if (exagerado) confetti({ particleCount: 2, shapes: notas, scalar: 2.2, gravity: 0.7, drift: aleatorio(-1, 1), ticks: 260, origin: { x: Math.random(), y: -0.1 }, zIndex: 90, flat: true });
  }, 140);
  return () => { clearInterval(id); confetti.reset(); };
}

function Payday({ valor, onFim }: { valor: number; onFim: () => void }) {
  const exagerado = preferencias().animacoes === "exageradas";
  const duracao = exagerado ? 6500 : 3800;
  const [mostrado, setMostrado] = useState(0);
  const notas = useRef(Array.from({ length: exagerado ? 34 : 16 }, (_, i) => ({
    e: DINHEIRO[i % DINHEIRO.length], x: aleatorio(0, 100), atraso: aleatorio(0, 2.2), dur: aleatorio(2.4, 4.2), tam: aleatorio(1.6, 3.2), roda: aleatorio(-540, 540), balanco: aleatorio(-60, 60),
  })));
  const voadoras = useRef(Array.from({ length: exagerado ? 6 : 2 }, (_, i) => ({ y: aleatorio(10, 80), atraso: i * 0.55 + aleatorio(0, 0.3), dur: aleatorio(2, 3.2), sentido: i % 2 ? -1 : 1 })));

  useEffect(() => {
    navigator.vibrate?.(exagerado ? [80, 60, 80, 60, 200] : [60, 40, 120]);
    const parar = chuvaDeConfettis(exagerado, Date.now() + duracao - 1200);
    // O valor sobe a contar até ao recebido
    const t0 = performance.now();
    let raf = 0;
    const contar = (t: number) => { const p = Math.min(1, (t - t0) / 1400); setMostrado(Math.round(valor * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(contar); };
    raf = requestAnimationFrame(contar);
    const fim = setTimeout(onFim, duracao);
    return () => { parar(); cancelAnimationFrame(raf); clearTimeout(fim); };
  }, [valor, duracao, exagerado, onFim]);

  return (
    <div role="dialog" aria-label="Payday!" onClick={onFim} data-testid="festa-payday"
      className="fixed inset-0 z-[80] grid cursor-pointer place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_42%,rgba(245,179,1,.6),rgba(12,12,12,.95)_65%)] backdrop-blur-[3px] animate-[fade_.25s_ease-out]">
      {notas.current.map((n, i) => (
        <span key={i} className="festa-cai pointer-events-none absolute -top-16" aria-hidden
          style={{ left: `${n.x}%`, animationDelay: `${n.atraso}s`, animationDuration: `${n.dur}s`, ["--roda" as string]: `${n.roda}deg`, ["--balanco" as string]: `${n.balanco}px` }}>
          <Emoji e={n.e} tamanho={n.tam} />
        </span>
      ))}
      {voadoras.current.map((v, i) => (
        <span key={`v${i}`} className="festa-voa pointer-events-none absolute" aria-hidden
          style={{ top: `${v.y}%`, animationDelay: `${v.atraso}s`, animationDuration: `${v.dur}s`, ["--sentido" as string]: v.sentido }}>
          <Emoji e="💸" tamanho={3.4} />
        </span>
      ))}
      <div className="relative text-center">
        <p className="select-none whitespace-nowrap text-[clamp(3.6rem,19vw,9rem)] font-black leading-none tracking-tighter" aria-hidden>
          {"PAYDAY".split("").map((l, i) => <span key={i} className="festa-letra festa-brilho inline-block" style={{ animationDelay: `${0.08 * i}s, ${0.6 + 0.08 * i}s, ${-0.15 * i}s` }}>{l}</span>)}
        </p>
        <p className="sr-only">Payday!</p>
        <p className="festa-sobe mt-3 text-[clamp(1.8rem,9vw,3rem)] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.5)]">
          <span className="tabular">+{eurC(mostrado)}</span>
        </p>
        <p className="festa-sobe mt-1 text-lg font-semibold text-white/90 [animation-delay:.35s]">O ordenado caiu! <Emoji e="🤑" /> <Emoji e="🥳" /></p>
        <p className="mt-8 text-xs text-white/60">Toque para fechar</p>
      </div>
    </div>
  );
}

function Marco({ emoji, titulo, texto, onFim }: { emoji: string; titulo: string; texto: string; onFim: () => void }) {
  const exagerado = preferencias().animacoes === "exageradas";
  useEffect(() => {
    navigator.vibrate?.([40, 40, 80]);
    const pintos = confetti.shapeFromText({ text: emoji, scalar: 2 });
    confetti({ particleCount: exagerado ? 160 : 80, spread: 100, origin: { y: 0.55 }, zIndex: 90 });
    if (exagerado) confetti({ particleCount: 24, shapes: [pintos], scalar: 2, spread: 120, startVelocity: 40, origin: { y: 0.55 }, zIndex: 90, flat: true });
    const fim = setTimeout(onFim, exagerado ? 3800 : 2600);
    return () => { clearTimeout(fim); confetti.reset(); };
  }, [emoji, exagerado, onFim]);
  return (
    <div role="dialog" aria-label={titulo} onClick={onFim} data-testid="festa-marco"
      className="fixed inset-0 z-[80] grid cursor-pointer place-items-center bg-black/55 px-8 animate-[fade_.2s_ease-out]">
      <div className="festa-sobe rounded-3xl bg-surface px-8 py-7 text-center shadow-2xl">
        <p className="festa-salta"><Emoji e={emoji} tamanho={4.5} /></p>
        <p className="mt-3 text-2xl font-black">{titulo}</p>
        <p className="mt-1 text-sm text-ink-2">{texto}</p>
      </div>
    </div>
  );
}
