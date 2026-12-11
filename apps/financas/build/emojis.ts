/**
 * Emojis embutidos na app (para funcionarem sem internet e iguais em qualquer telemóvel).
 * No build, junta todos os emojis que aparecem no código e gera um módulo por estilo:
 *   import desenhos from "virtual:emojis/fluent"  →  { "🛒": "<svg …>", … }
 * Só o estilo escolhido é carregado. Emojis que não estejam na lista usam os do sistema.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";

export const ESTILOS = ["fluent", "noto", "twemoji"] as const;
const PREFIXO = "virtual:emojis/";
const require = createRequire(import.meta.url);

interface IconSet { icons: Record<string, { body: string; width?: number; height?: number; left?: number; top?: number }>; aliases?: Record<string, { parent: string }>; width?: number; height?: number }

/** Emojis extra que não aparecem literalmente no código (escolhas livres). */
const EXTRA = "🐥🐣🐤🔥🎉🎊💸💰💵🤑🥳✨🏆⭐🌟❤️💛🧡💜💙💚🖤🤍😀😎🥹🙌👏🎯🏖️🏠🚗💍🛟🎓👶✈️🎁💻🐶🍀☕🍺🎮🧴🚲🏋️🧘💇🚬🍕🍔🍣🥐🍷🎬🎵📚🧾💳🏦📈📉";

function ficheiros(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === "node_modules" || n === "dist") return [];
    return statSync(p).isDirectory() ? ficheiros(p) : /\.(tsx?|json)$/.test(n) ? [p] : [];
  });
}

const segmentador = new Intl.Segmenter("pt", { granularity: "grapheme" });
function emojisEm(texto: string) {
  const out = new Set<string>();
  for (const { segment } of segmentador.segment(texto)) if (/\p{Extended_Pictographic}/u.test(segment)) out.add(segment);
  return out;
}

const hex = (e: string) => [...e].map((c) => c.codePointAt(0)!.toString(16)).join("-");

export function emojis(raiz: string): Plugin {
  let lista: string[] = [];
  return {
    name: "fc-emojis",
    buildStart() {
      const todos = new Set(emojisEm(EXTRA));
      for (const dir of [resolve(raiz, "src"), resolve(raiz, "../../packages/formato/src")])
        for (const f of ficheiros(dir)) for (const e of emojisEm(readFileSync(f, "utf8"))) todos.add(e);
      lista = [...todos];
    },
    resolveId: (id) => (id.startsWith(PREFIXO) ? "\0" + id : null),
    load(id) {
      if (!id.startsWith("\0" + PREFIXO)) return null;
      const estilo = id.slice(PREFIXO.length + 1);
      const nomes = require("@iconify-json/noto/chars.json") as Record<string, string>;
      const set = require(`@iconify-json/${estilo === "fluent" ? "fluent-emoji" : estilo}/icons.json`) as IconSet;
      const chars = estilo === "twemoji" ? (require("@iconify-json/twemoji/chars.json") as Record<string, string>) : nomes;
      const desenhos: Record<string, string> = {};
      for (const e of lista) {
        const h = hex(e);
        let nome = chars[h] ?? chars[h.replace(/-fe0f/g, "")] ?? nomes[h] ?? nomes[h.replace(/-fe0f/g, "")];
        if (!nome) continue;
        if (!set.icons[nome] && set.aliases?.[nome]) nome = set.aliases[nome]!.parent;
        const i = set.icons[nome];
        if (!i) continue;
        const w = i.width ?? set.width ?? 16, hgt = i.height ?? set.height ?? 16;
        desenhos[e] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${i.left ?? 0} ${i.top ?? 0} ${w} ${hgt}">${i.body}</svg>`;
      }
      return `export default ${JSON.stringify(desenhos)};`;
    },
  };
}
