export const cn = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

const eur = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
/** Formata cêntimos em euros, sempre com 2 casas: 1200 → "12,00 €". */
export const eurC = (centimos: number) => eur.format(centimos / 100);
/** Só para as marcas dos eixos dos gráficos (escala, não valores): 400000 → "4000 €". */
export const eurEixo = (centimos: number) => eur0.format(centimos / 100);

/** "12,40" / "12.4" / "1 234,5" / "1.234,50" → 1240 cêntimos (NaN se inválido). */
export function lerValor(s: string): number {
  let t = s.replace(/[\s€]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, ""); // 1.234,50
  t = t.replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}
export const valorParaTexto = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Data local AAAA-MM-DD (não UTC: às 00:30 em Lisboa ainda é "hoje"). */
export const diaLocal = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
export const ontem = () => diaLocal(new Date(Date.now() - 864e5));
export const mesDe = (dia: string) => dia.slice(0, 7);
export const mudarMes = (mes: string, n: number) => {
  const [y, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
export const nomeMes = (mes: string, comAno = true) =>
  new Date(`${mes}-15T12:00:00`).toLocaleDateString("pt-PT", comAno ? { month: "long", year: "numeric" } : { month: "long" }).replace(/^./, (c) => c.toUpperCase());
export const nomeMesCurto = (mes: string) => new Date(`${mes}-15T12:00:00`).toLocaleDateString("pt-PT", { month: "short" }).replace(".", "");

export function nomeDia(dia: string) {
  if (dia === diaLocal()) return "Hoje";
  if (dia === ontem()) return "Ontem";
  return new Date(`${dia}T12:00:00`).toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
}
/** "11 dez 2026" (o ano omite-se se for o atual). */
export const dataCurta = (dia: string) => `${Number(dia.slice(8, 10))} ${nomeMesCurto(dia.slice(0, 7))}${dia.slice(0, 4) === diaLocal().slice(0, 4) ? "" : ` ${dia.slice(0, 4)}`}`;

export const novoId = () => crypto.randomUUID();
export const agoraISO = () => new Date().toISOString();

export const pesquisavel = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function descarregar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Pede ao browser para não apagar os dados desta app quando falta espaço. */
export const pedirArmazenamentoPersistente = () => navigator.storage?.persist?.().catch(() => false);
