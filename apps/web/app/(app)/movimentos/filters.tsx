"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { Sp } from "./page";
import { cn } from "@/lib/utils";

const shift = (mes: string, d: number) => {
  const [y, m] = mes.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + d, 1));
  return dt.toISOString().slice(0, 7);
};
const label = (mes: string) => new Date(`${mes}-15`).toLocaleDateString("pt-PT", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());

export function TxFilters({ sp, mes, category }: { sp: Sp; mes: string; category?: string }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.q ?? "");

  const go = (patch: Partial<Sp>) => {
    const next = { ...sp, ...patch } as Record<string, string | undefined>;
    const p = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    start(() => router.replace(`${path}?${p}`, { scroll: false }));
  };

  // Pesquisa enquanto escreve (com pequena pausa)
  useEffect(() => {
    if ((sp.q ?? "") === q) return;
    const t = setTimeout(() => go({ q: q || undefined }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const thisMonth = new Date().toISOString().slice(0, 7);
  const chip = (on: boolean, text: string, onClick: () => void) => (
    <button onClick={onClick} aria-pressed={on} className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition active:scale-95", on ? "border-ink bg-ink text-bg" : "border-border bg-surface text-ink-2")}>{text}</button>
  );

  return (
    <div className={cn("space-y-3 transition-opacity", pending && "opacity-60")}>
      <label className="relative block">
        <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Pesquisar comerciante, nota ou valor…" aria-label="Pesquisar"
          className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-10 outline-none focus:border-brand" />
        {q && <button onClick={() => setQ("")} aria-label="Limpar pesquisa" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3"><X className="size-4" /></button>}
      </label>

      {!sp.q && (
        <div className="flex items-center justify-between">
          <button onClick={() => go({ mes: shift(mes, -1) })} aria-label="Mês anterior" className="grid size-9 place-items-center rounded-full bg-surface active:scale-90"><ChevronLeft className="size-5" /></button>
          <span className="font-medium" data-testid="month-label">{label(mes)}</span>
          <button onClick={() => go({ mes: shift(mes, 1) })} disabled={mes >= thisMonth} aria-label="Mês seguinte" className="grid size-9 place-items-center rounded-full bg-surface active:scale-90 disabled:opacity-30"><ChevronRight className="size-5" /></button>
        </div>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
        {category && chip(true, `${category} ✕`, () => go({ cat: undefined }))}
        {chip(sp.tipo === "despesas", "Despesas", () => go({ tipo: sp.tipo === "despesas" ? undefined : "despesas" }))}
        {chip(sp.tipo === "receitas", "Receitas", () => go({ tipo: sp.tipo === "receitas" ? undefined : "receitas" }))}
        {chip(!!sp.fatura, "Com fatura", () => go({ fatura: sp.fatura ? undefined : "1" }))}
        {chip(!!sp.meus, "Só meus", () => go({ meus: sp.meus ? undefined : "1" }))}
      </div>
    </div>
  );
}
