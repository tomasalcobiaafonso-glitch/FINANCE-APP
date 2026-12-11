import { useEffect, useState } from "react";
import { cn } from "./util";
import { usePreferencias, type EstiloEmoji } from "./preferencias";

const cache = new Map<EstiloEmoji, Record<string, string>>();
const urls = new Map<string, string>();
const carregar: Record<Exclude<EstiloEmoji, "sistema">, () => Promise<{ default: Record<string, string> }>> = {
  fluent: () => import("virtual:emojis/fluent"),
  noto: () => import("virtual:emojis/noto"),
  twemoji: () => import("virtual:emojis/twemoji"),
};

/** Desenhos do estilo escolhido (carregados uma vez, só quando o estilo é escolhido). */
export function useDesenhosEmoji() {
  const { emojis } = usePreferencias();
  const [d, setD] = useState(() => cache.get(emojis) ?? null);
  useEffect(() => {
    if (emojis === "sistema") return setD(null);
    if (cache.has(emojis)) return setD(cache.get(emojis)!);
    let vivo = true;
    void carregar[emojis]().then((m) => { cache.set(emojis, m.default); if (vivo) setD(m.default); });
    return () => { vivo = false; };
  }, [emojis]);
  return emojis === "sistema" ? null : d;
}

const urlDe = (estilo: string, e: string, svg: string) => {
  const k = `${estilo}:${e}`;
  let u = urls.get(k);
  if (!u) urls.set(k, (u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))));
  return u;
};

/** Um emoji no estilo escolhido na Personalização. `tamanho` em em (1 = tamanho do texto). */
export function Emoji({ e, className, tamanho = 1.15, rotulo }: { e: string; className?: string; tamanho?: number; rotulo?: string }) {
  const { emojis } = usePreferencias();
  const d = useDesenhosEmoji();
  const svg = d?.[e];
  const estilo = { width: `${tamanho}em`, height: `${tamanho}em` };
  if (!svg) return <span className={cn("inline-block text-center leading-none", className)} style={{ fontSize: `${tamanho}em` }} role={rotulo ? "img" : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true}>{e}</span>;
  return <img src={urlDe(emojis, e, svg)} alt={rotulo ?? ""} aria-hidden={rotulo ? undefined : true} draggable={false} className={cn("inline-block shrink-0 align-[-0.2em]", className)} style={estilo} />;
}
