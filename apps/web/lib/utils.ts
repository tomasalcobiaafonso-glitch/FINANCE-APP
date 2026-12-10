import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const eur = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export const fmtEUR = (v: number | null | undefined, compact = false) => (v == null || Number.isNaN(v) ? "—" : (compact ? eur0 : eur).format(v));
export const fmtPct = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? "—" : `${v.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`);
export const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString("pt-PT", { day: "2-digit", month: "short" });
