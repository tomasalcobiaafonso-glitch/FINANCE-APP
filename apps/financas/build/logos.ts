/**
 * Logótipos das lojas embutidos na app (sem internet, sem pedidos a terceiros).
 *   import logos from "virtual:logos"  →  { pingodoce: { cor: "#00833e", svg: "<svg …>" }, worten: { cor: "#e30613" }, … }
 * Desenhos: Simple Icons (CC0) e Arcticons (CC BY-SA 4.0). Marcas sem desenho livre só levam a cor.
 */
import { createRequire } from "node:module";
import type { Plugin } from "vite";
import { MARCAS } from "../src/comum/marcas-lista";

const ID = "virtual:logos";
const require = createRequire(import.meta.url);

export function logos(): Plugin {
  return {
    name: "logos",
    resolveId: (id) => (id === ID ? "\0" + ID : null),
    load(id) {
      if (id !== "\0" + ID) return null;
      const si = Object.values(require("simple-icons") as Record<string, { slug?: string; hex: string; path: string }>).filter((x) => x?.slug);
      const arc = require("@iconify-json/arcticons/icons.json") as { icons: Record<string, { body: string }>; aliases?: Record<string, { parent: string }>; width?: number; height?: number };
      const saida: Record<string, { cor: string; svg?: string }> = {};
      for (const m of MARCAS) {
        const [tipo, nome] = (m.icone ?? ":").split(":");
        if (tipo === "si") {
          const i = si.find((x) => x.slug === nome);
          if (!i) this.error(`Simple Icons não tem "${nome}" (marca ${m.id})`);
          // margem à volta para o símbolo não tocar no círculo
          saida[m.id] = { cor: m.cor ?? `#${i.hex.toLowerCase()}`, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 34 34"><path fill="currentColor" d="${i.path}"/></svg>` };
        } else if (tipo === "arc") {
          const i = arc.icons[nome] ?? arc.icons[arc.aliases?.[nome]?.parent ?? ""];
          if (!i) this.error(`Arcticons não tem "${nome}" (marca ${m.id})`);
          const w = arc.width ?? 48;
          saida[m.id] = { cor: m.cor!, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-w * 0.06} ${-w * 0.06} ${w * 1.12} ${w * 1.12}" stroke-width="2.6">${i.body}</svg>` };
        } else {
          if (!m.cor) this.error(`A marca ${m.id} não tem ícone nem cor`);
          saida[m.id] = { cor: m.cor! };
        }
      }
      return `export default ${JSON.stringify(saida)};`;
    },
  };
}
