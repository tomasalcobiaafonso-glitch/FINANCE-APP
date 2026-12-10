"use client";
import { useOptimistic, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, Plus, Search, Trash2 } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toast";
import { createMonthBudget, deleteBudget, setBudgetLine } from "@/lib/quick-actions";
import type { Cat } from "@/lib/categories";
import { cn, fmtEUR } from "@/lib/utils";

type Level = "ok" | "warning" | "danger" | "exceeded";
interface Line { categoryId: string; name: string; emoji: string; planned: number; actual: number; usedPct: number; level: Level }

const BAR: Record<Level, string> = { ok: "bg-positive", warning: "bg-warning", danger: "bg-warning", exceeded: "bg-negative" };
const levelOf = (pct: number): Level => (pct > 100 ? "exceeded" : pct >= 90 ? "danger" : pct >= 80 ? "warning" : "ok");
const shift = (mes: string, d: number) => { const [y, m] = mes.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); };
const parse = (s: string) => Number(s.replace(/\s|€/g, "").replace(",", "."));

export function BudgetView({ mes, budgetId, lines, totals, previous, categories }: {
  mes: string; budgetId: string | null; lines: Line[]; totals: { planned: number; actual: number } | null;
  previous: { id: string; label: string } | null; categories: Cat[];
}) {
  const router = useRouter();
  const path = usePathname();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const [items, patch] = useOptimistic(lines, (xs: Line[], p: { categoryId: string; planned: number; add?: Line }) => {
    if (p.add) return [...xs, p.add];
    return p.planned > 0 ? xs.map((l) => (l.categoryId === p.categoryId ? { ...l, planned: p.planned, usedPct: (l.actual / p.planned) * 100, level: levelOf((l.actual / p.planned) * 100) } : l)) : xs.filter((l) => l.categoryId !== p.categoryId);
  });
  const [y, m] = mes.split("-").map(Number);
  const thisMonth = new Date().toISOString().slice(0, 7);
  const label = new Date(y, m - 1, 15).toLocaleDateString("pt-PT", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
  const planned = items.reduce((s, l) => s + l.planned, 0);
  const actual = items.reduce((s, l) => s + l.actual, 0);
  const pct = planned ? (actual / planned) * 100 : 0;

  const save = (categoryId: string, value: number, add?: Line) =>
    start(async () => {
      patch({ categoryId, planned: value, add });
      const r = budgetId ? await setBudgetLine(budgetId, categoryId, value) : await createMonthBudget(y, m, { categoryId, planned: value });
      if (!r.ok) toast({ text: r.error, tone: "error" });
      else if (value === 0) toast({ text: "Categoria retirada do orçamento", action: { label: "Anular", run: () => save(categoryId, lines.find((l) => l.categoryId === categoryId)?.planned ?? 0) } });
    });

  const nav = (d: number) => start(() => router.replace(`${path}?mes=${shift(mes, d)}`, { scroll: false }));

  return (
    <div className={cn("space-y-4", pending && "[&_[data-busy]]:opacity-60")}>
      <div className="flex items-center justify-between">
        <button onClick={() => nav(-1)} aria-label="Mês anterior" className="grid size-9 place-items-center rounded-full bg-surface active:scale-90"><ChevronLeft className="size-5" /></button>
        <span className="font-medium" data-testid="month-label">{label}</span>
        <button onClick={() => nav(1)} disabled={mes > thisMonth} aria-label="Mês seguinte" className="grid size-9 place-items-center rounded-full bg-surface active:scale-90 disabled:opacity-30"><ChevronRight className="size-5" /></button>
      </div>

      {!budgetId && items.length === 0 ? (
        <div className="rounded-3xl bg-surface p-6 text-center">
          <p className="text-4xl" aria-hidden>🐷</p>
          <p className="mt-2 font-medium">Ainda sem orçamento para {label.toLowerCase()}</p>
          <p className="mt-1 text-sm text-ink-2">Definam quanto querem gastar em cada categoria. A app avisa quando chegarem aos 80%, 90% e 100%.</p>
          <div className="mt-4 flex flex-col gap-2">
            {previous && (
              <button disabled={pending} onClick={() => start(async () => { const r = await createMonthBudget(y, m, { budgetId: previous.id }); if (!r.ok) toast({ text: r.error, tone: "error" }); })}
                className="flex items-center justify-center gap-2 rounded-full bg-brand py-3 font-medium text-white active:scale-95">
                <Copy className="size-4" /> Copiar o de {previous.label}
              </button>
            )}
            <button onClick={() => setAdding(true)} className={cn("flex items-center justify-center gap-2 rounded-full py-3 font-medium active:scale-95", previous ? "bg-surface-2" : "bg-brand text-white")}>
              <Plus className="size-4" /> Começar do zero
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-3xl bg-surface p-5" data-busy data-testid="budget-total">
            <div className="flex items-baseline justify-between">
              <p className="text-sm text-ink-2">Gasto</p>
              <p className="text-sm text-ink-2">Planeado <b className="tabular text-ink">{fmtEUR(planned)}</b></p>
            </div>
            <p className="tabular text-3xl font-semibold tracking-tight">{fmtEUR(actual)}</p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full transition-all duration-500", BAR[levelOf(pct)])} style={{ width: `${Math.min(100, pct)}%` }} /></div>
            <p className={cn("mt-2 text-sm", planned - actual < 0 ? "text-negative" : "text-ink-2")}>
              {planned - actual >= 0 ? `Ainda podem gastar ${fmtEUR(planned - actual)}` : `Passaram ${fmtEUR(actual - planned)} do planeado`}
            </p>
          </div>

          <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface" data-busy>
            {items.map((l) => <LineRow key={l.categoryId} l={l} onSave={(v) => save(l.categoryId, v)} />)}
          </ul>
          <p className="px-1 text-xs text-ink-3">Toque no valor planeado para o alterar. O “gasto” inclui as subcategorias.</p>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-sm font-medium active:scale-95"><Plus className="size-4" /> Categoria</button>
            {budgetId && (
              <button onClick={() => { if (confirm(`Apagar o orçamento de ${label.toLowerCase()}?`)) start(async () => { const r = await deleteBudget(budgetId); toast(r.ok ? { text: "Orçamento apagado" } : { text: r.error, tone: "error" }); }); }}
                className="ml-auto flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-negative active:scale-95"><Trash2 className="size-4" /> Apagar orçamento</button>
            )}
          </div>
        </>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Adicionar categoria">
        <AddLine categories={categories.filter((c) => !items.some((l) => l.categoryId === c.id))}
          onAdd={(c, v) => { setAdding(false); save(c.id, v, { categoryId: c.id, name: c.name, emoji: c.emoji, planned: v, actual: 0, usedPct: 0, level: "ok" }); }} />
      </Sheet>
    </div>
  );
}

function LineRow({ l, onSave }: { l: Line; onSave: (v: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  const commit = () => {
    setEditing(false);
    const v = parse(val);
    if (Number.isFinite(v) && v >= 0 && v !== l.planned) onSave(Math.round(v * 100) / 100);
  };
  const left = l.planned - l.actual;
  return (
    <li className="px-4 py-3" data-testid="budget-line">
      <div className="flex items-center gap-3">
        <span className="text-xl" aria-hidden>{l.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{l.name}</span>
          <span className={cn("block text-xs", l.level === "exceeded" ? "text-negative" : l.level === "ok" ? "text-ink-3" : "text-warning")}>
            {left >= 0 ? `Faltam ${fmtEUR(left)}` : `Excedido ${fmtEUR(-left)}`}{l.level !== "ok" && l.level !== "exceeded" ? ` · ${Math.round(l.usedPct)}%` : ""}
          </span>
        </span>
        <span className="tabular text-right text-sm">
          <span className="font-medium">{fmtEUR(l.actual)}</span>
          <span className="text-ink-3"> / </span>
          {editing ? (
            <span className="inline-flex items-center gap-1">
              <input autoFocus inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} onBlur={commit} aria-label={`Planeado para ${l.name}`}
                onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
                className="w-20 rounded-lg border border-brand bg-bg px-2 py-1 text-right" />
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => { setEditing(false); onSave(0); }} aria-label={`Retirar ${l.name}`} className="text-ink-3"><Trash2 className="size-4" /></button>
            </span>
          ) : (
            <button onClick={() => { setVal(String(l.planned).replace(".", ",")); setEditing(true); }} className="rounded-md px-1 text-ink-2 underline decoration-dotted underline-offset-4" aria-label={`Alterar planeado de ${l.name}`}>
              {fmtEUR(l.planned, true)}
            </button>
          )}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full transition-all duration-500", BAR[l.level])} style={{ width: `${Math.min(100, l.usedPct)}%` }} /></div>
    </li>
  );
}

function AddLine({ categories, onAdd }: { categories: Cat[]; onAdd: (c: Cat, v: number) => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Cat | null>(null);
  const [val, setVal] = useState("");
  const list = categories.filter((c) => !q || `${c.name} ${c.parentName ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  if (sel) {
    const v = parse(val);
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (v > 0) onAdd(sel, v); }} className="space-y-4">
        <p className="text-center text-lg"><span className="text-3xl" aria-hidden>{sel.emoji}</span><br />{sel.name}</p>
        <label className="block text-center">
          <span className="text-sm text-ink-2">Quanto por mês?</span>
          <span className="mt-1 flex items-baseline justify-center gap-1 text-4xl font-semibold">
            <input autoFocus inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder="0" aria-label="Valor planeado" className="tabular w-40 bg-transparent text-center outline-none" />€
          </span>
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={() => setSel(null)} className="flex-1 rounded-full bg-surface-2 py-3">Voltar</button>
          <button disabled={!(v > 0)} className="flex-1 rounded-full bg-brand py-3 font-medium text-white disabled:opacity-40">Adicionar</button>
        </div>
      </form>
    );
  }
  return (
    <div className="space-y-3">
      <label className="relative block">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar categoria" className="h-11 w-full rounded-xl bg-surface-2 pl-9 pr-3 outline-none" />
      </label>
      <div className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto">
        {list.map((c) => (
          <button key={c.id} onClick={() => setSel(c)} className="flex flex-col items-center gap-1 rounded-xl bg-surface-2 px-1 py-3 text-xs active:scale-95">
            <span className="text-2xl" aria-hidden>{c.emoji}</span><span className="line-clamp-2 text-center">{c.name}</span>
          </button>
        ))}
        {!list.length && <p className="col-span-3 py-6 text-center text-sm text-ink-3">Nenhuma categoria.</p>}
      </div>
    </div>
  );
}
