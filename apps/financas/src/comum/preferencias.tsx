/**
 * Personalização (tema, cores, fundo, emojis, animações). Fica só neste aparelho:
 * as escolhas em localStorage e a imagem de fundo em IndexedDB. Nada disto vai no ficheiro exportado.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { openDB } from "idb";

export type Tema = "auto" | "claro" | "escuro";
export type EstiloEmoji = "sistema" | "fluent" | "noto" | "twemoji";
export type Animacoes = "exageradas" | "normais" | "reduzidas";

export interface Preferencias {
  tema: Tema;
  /** Cor de destaque (botões, seleção). */
  destaque: string;
  emojis: EstiloEmoji;
  animacoes: Animacoes;
  fundo: { ativo: boolean; escurecer: number; desfocar: number; posicao: number };
  /** Cartões semitransparentes por cima da imagem de fundo. */
  vidro: boolean;
  /** Mostrar o pintinho dos dias seguidos. */
  mascote: boolean;
  /** Logótipos das lojas conhecidas em vez do emoji da categoria. */
  logos: boolean;
  /** Arredondamento dos cantos: 0 = quadrado … 2 = muito redondo. */
  cantos: number;
  tamanhoTexto: number;
}

export const CORES_DESTAQUE = [
  { nome: "Índigo", cor: "#4f46e5" }, { nome: "Pôr do sol", cor: "#ea6a2a" }, { nome: "Pintinho", cor: "#f5b301" },
  { nome: "Rosa", cor: "#db2777" }, { nome: "Vermelho", cor: "#dc2626" }, { nome: "Lilás", cor: "#8b5cf6" },
  { nome: "Azul", cor: "#2563eb" }, { nome: "Verde", cor: "#16a34a" }, { nome: "Turquesa", cor: "#0d9488" }, { nome: "Grafite", cor: "#374151" },
];

const PADRAO: Preferencias = {
  tema: "auto", destaque: "#4f46e5", emojis: "fluent", animacoes: "exageradas",
  fundo: { ativo: false, escurecer: 35, desfocar: 0, posicao: 50 }, vidro: true, mascote: true, logos: true, cantos: 1, tamanhoTexto: 100,
};

let app = "telemovel";
let atual: Preferencias = PADRAO;
const ouvintes = new Set<() => void>();
const chave = () => `financas-preferencias-${app}`;

export function iniciarPreferencias(nomeApp: "telemovel" | "pc") {
  app = nomeApp;
  try { atual = { ...PADRAO, ...JSON.parse(localStorage.getItem(chave()) ?? "{}") }; atual.fundo = { ...PADRAO.fundo, ...atual.fundo }; } catch { atual = PADRAO; }
  aplicar();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", aplicar);
}

export function mudarPreferencias(m: Partial<Preferencias>) {
  atual = { ...atual, ...m };
  localStorage.setItem(chave(), JSON.stringify(atual));
  aplicar();
  ouvintes.forEach((f) => f());
}
export const repor = () => mudarPreferencias(PADRAO);

export const usePreferencias = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => atual);
export const preferencias = () => atual;
export const animacoesReduzidas = () => atual.animacoes === "reduzidas" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Texto escuro ou claro por cima da cor de destaque, conforme o contraste. */
function textoSobre(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return (1.05) / (l + 0.05) >= (l + 0.05) / 0.05 ? "#ffffff" : "#1a1a1a";
}

function aplicar() {
  const raiz = document.documentElement;
  const escuro = atual.tema === "escuro" || (atual.tema === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  raiz.dataset.tema = escuro ? "escuro" : "claro";
  raiz.style.setProperty("--color-brand", atual.destaque);
  raiz.style.setProperty("--color-on-brand", textoSobre(atual.destaque));
  raiz.style.setProperty("--color-brand-soft", `color-mix(in srgb, ${atual.destaque} ${escuro ? 22 : 12}%, var(--superficie))`);
  raiz.style.setProperty("--k-cantos", String([0.35, 1, 1.6][atual.cantos] ?? 1));
  raiz.style.fontSize = `${atual.tamanhoTexto}%`;
  raiz.classList.toggle("com-fundo", atual.fundo.ativo);
  raiz.classList.toggle("vidro", atual.fundo.ativo && atual.vidro);
  raiz.classList.toggle("sem-animacoes", atual.animacoes === "reduzidas");
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", escuro ? "#0f0f10" : "#f7f7f5"));
}

// ------------------------------------------------------------------ imagem de fundo

const bdFundos = () => openDB("financas-preferencias", 1, { upgrade: (d) => d.createObjectStore("fundos") });
const ouvintesFundo = new Set<() => void>();

export async function guardarFundo(f: File | null) {
  const d = await bdFundos();
  if (f) await d.put("fundos", f, app); else await d.delete("fundos", app);
  mudarPreferencias({ fundo: { ...atual.fundo, ativo: !!f } });
  ouvintesFundo.forEach((x) => x());
}

/** URL da imagem de fundo escolhida (ou null). */
export function useImagemFundo() {
  const [url, setUrl] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => { const f = () => setVersao((v) => v + 1); ouvintesFundo.add(f); return () => { ouvintesFundo.delete(f); }; }, []);
  useEffect(() => {
    let u: string | null = null, vivo = true;
    void bdFundos().then((d) => d.get("fundos", app)).then((b: Blob | undefined) => { if (vivo) setUrl(b ? (u = URL.createObjectURL(b)) : null); });
    return () => { vivo = false; if (u) URL.revokeObjectURL(u); };
  }, [versao]);
  return url;
}

/** A imagem de fundo, fixa atrás de tudo. */
export function Fundo() {
  const p = usePreferencias();
  const url = useImagemFundo();
  if (!p.fundo.ativo || !url) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <img src={url} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${p.fundo.posicao}% 50%`, filter: p.fundo.desfocar ? `blur(${p.fundo.desfocar}px)` : undefined, transform: p.fundo.desfocar ? "scale(1.06)" : undefined }} />
      <div className="absolute inset-0" style={{ background: `color-mix(in srgb, var(--superficie-fundo) ${p.fundo.escurecer}%, transparent)` }} />
    </div>
  );
}
