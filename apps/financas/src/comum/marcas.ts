import { normalizeMerchant } from "@fc/domain";
import { MARCAS, type Marca } from "./marcas-lista";

export { MARCAS, type Marca };

const cache = new Map<string, Marca | null>();

/** A marca de uma loja escrita à mão ("Pingo Doce Benfica" → Pingo Doce), ou null. */
export function marcaDe(loja: string | null | undefined): Marca | null {
  if (!loja) return null;
  if (cache.has(loja)) return cache.get(loja)!;
  const n = `_${normalizeMerchant(loja)}_`;
  // A chave mais comprida ganha ("bolt_food" antes de "bolt", "uber_eats" antes de "uber")
  let melhor: Marca | null = null, tam = 0;
  for (const m of MARCAS) for (const c of m.chaves) if (c.length > tam && n.includes(`_${c}_`)) { melhor = m; tam = c.length; }
  cache.set(loja, melhor);
  return melhor;
}
