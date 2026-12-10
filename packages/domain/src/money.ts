/**
 * Aritmética monetária em cêntimos inteiros — evita erros de vírgula flutuante.
 * Na BD os valores são Decimal(14,2); no domínio trabalhamos sempre em cêntimos.
 */
export type Cents = number;

export const toCents = (euros: number | string): Cents => Math.round(Number(euros) * 100);
export const fromCents = (c: Cents): number => c / 100;

const eurFormatter = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
export const formatEUR = (c: Cents): string => eurFormatter.format(fromCents(c));

/**
 * Divide um valor por percentagens garantindo que a soma das partes é exatamente o total
 * (método do maior resto). Ex.: 100,01€ a 50/50 → [50,01€, 50,00€].
 */
export function allocate(total: Cents, percentages: number[]): Cents[] {
  const sum = percentages.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 1e-9) throw new Error(`As percentagens devem somar 100 (recebido ${sum})`);
  const raw = percentages.map((p) => (total * p) / 100);
  const floors = raw.map(Math.floor);
  let remainder = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((x, y) => y.frac - x.frac);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floors[i] += 1;
    remainder -= 1;
  }
  return floors;
}
