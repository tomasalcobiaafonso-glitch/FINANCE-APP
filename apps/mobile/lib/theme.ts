/** Tokens partilhados com a Web (docs/04-design-system.md). */
export const t = {
  bg: "#f7f7f5", surface: "#ffffff", surface2: "#f1f1ef", border: "#e7e5e4",
  ink: "#191919", ink2: "#666666", ink3: "#9c9c9c",
  brand: "#4f46e5", brandSoft: "#eef2ff", positive: "#0a7d32", negative: "#c62828", warning: "#b26b00",
  radius: 16, space: (n: number) => n * 4,
  font: { hero: 40, h1: 24, h2: 18, body: 15, small: 13 },
};
export const eur = (v: number) => new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(v);
