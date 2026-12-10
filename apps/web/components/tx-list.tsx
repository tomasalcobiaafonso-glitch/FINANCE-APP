"use client";
import { useOptimistic, useRef, useTransition } from "react";
import { Paperclip, Lock, Trash2 } from "lucide-react";
import { useQuickAdd } from "./quick-add";
import { useToast } from "./toast";
import { deleteTransaction } from "@/lib/quick-actions";
import type { TxRow } from "@/lib/data";
import { cn, fmtEUR } from "@/lib/utils";

const dayLabel = (iso: string) => {
  const d = new Date(iso.slice(0, 10) + "T12:00:00");
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const diff = Math.round((today.getTime() - d.getTime()) / 864e5);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return d.toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
};

/** Lista de movimentos agrupada por dia. Tocar abre para editar; arrastar para a esquerda mostra "Apagar". */
export function TxList({ rows, showOwner = true, empty }: { rows: TxRow[]; showOwner?: boolean; empty?: React.ReactNode }) {
  const [items, removeOptimistic] = useOptimistic(rows, (xs: TxRow[], id: string) => xs.filter((x) => x.id !== id));
  const [, start] = useTransition();
  const toast = useToast();

  const remove = (id: string) =>
    start(async () => {
      removeOptimistic(id);
      const r = await deleteTransaction(id);
      toast(r.ok ? { text: "Movimento apagado" } : { text: r.error, tone: "error" });
    });

  if (!items.length) return <div className="rounded-2xl bg-surface px-5 py-10 text-center text-sm text-ink-3">{empty ?? "Sem movimentos."}</div>;

  const groups: [string, TxRow[]][] = [];
  for (const t of items) {
    const k = t.date.slice(0, 10);
    const g = groups.at(-1);
    if (g && g[0] === k) g[1].push(t); else groups.push([k, [t]]);
  }

  return (
    <div className="space-y-4">
      {groups.map(([day, list]) => {
        const total = list.reduce((s, t) => s + (t.type === "INCOME" ? t.amount : -t.amount), 0);
        return (
          <section key={day}>
            <div className="mb-1.5 flex items-baseline justify-between px-1 text-xs font-medium text-ink-3">
              <h3>{dayLabel(day)}</h3>
              <span className="tabular">{total > 0 ? "+" : ""}{fmtEUR(total)}</span>
            </div>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface">
              {list.map((t) => <Row key={t.id} t={t} showOwner={showOwner} onDelete={() => remove(t.id)} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Row({ t, showOwner, onDelete }: { t: TxRow; showOwner: boolean; onDelete: () => void }) {
  const { open } = useQuickAdd();
  const el = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x0: number; y0: number; dx: number; locked?: "x" | "y" } | null>(null);
  const REVEAL = 88;

  const set = (x: number, animate = false) => {
    if (!el.current) return;
    el.current.style.transition = animate ? "transform .2s ease-out" : "none";
    el.current.style.transform = x ? `translateX(${x}px)` : "";
    el.current.dataset.open = x ? "1" : "";
  };
  const down = (e: React.PointerEvent) => {
    if (!t.editable || e.pointerType === "mouse") return;
    drag.current = { x0: e.clientX - (el.current?.dataset.open ? -REVEAL : 0), y0: e.clientY, dx: 0 };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.locked) d.locked = Math.abs(dx) > Math.abs(dy) + 4 ? "x" : Math.abs(dy) > 8 ? "y" : undefined;
    if (d.locked !== "x") return;
    d.dx = Math.max(-REVEAL * 1.4, Math.min(0, dx));
    set(d.dx);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.locked !== "x") return;
    set(d.dx < -REVEAL / 2 ? -REVEAL : 0, true);
  };
  const click = (e: React.MouseEvent) => {
    if (el.current?.dataset.open) { e.preventDefault(); set(0, true); return; }
    open({ id: t.id, type: t.type, amount: t.amount, categoryId: t.categoryId, date: t.date, merchantName: t.merchantName, notes: t.notes, editable: t.editable });
  };

  return (
    <li className="relative">
      {t.editable && (
        <button onClick={onDelete} aria-label={`Apagar ${t.merchantName ?? t.category}`} tabIndex={-1}
          className="absolute inset-y-0 right-0 flex w-[88px] items-center justify-center gap-1 bg-negative text-sm font-medium text-white">
          <Trash2 className="size-4" /> Apagar
        </button>
      )}
      <button ref={el} onClick={click} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="relative flex w-full touch-pan-y items-center gap-3 bg-surface px-4 py-3 text-left active:bg-surface-2" data-testid="tx-row">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xl" aria-hidden>{t.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 truncate font-medium">
            {t.merchantName ?? t.category}
            {t.hasDoc && <Paperclip className="size-3.5 shrink-0 text-ink-3" aria-label="Com fatura" />}
            {!t.editable && <Lock className="size-3.5 shrink-0 text-ink-3" aria-label="Só leitura" />}
          </span>
          <span className="block truncate text-xs text-ink-3">{t.merchantName ? t.category : ""}{showOwner ? `${t.merchantName ? " · " : ""}${t.owner}` : ""}</span>
        </span>
        <span className={cn("tabular shrink-0 font-semibold", t.type === "INCOME" && "text-positive")}>{t.type === "INCOME" ? "+" : "−"}{fmtEUR(t.amount)}</span>
      </button>
    </li>
  );
}
