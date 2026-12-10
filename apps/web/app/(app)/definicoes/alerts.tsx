"use client";
import { useOptimistic, useTransition } from "react";
import { markNotificationsRead } from "@/lib/quick-actions";
import { cn } from "@/lib/utils";

export function Alerts({ items }: { items: { id: string; title: string; body: string; createdAt: string; read: boolean }[] }) {
  const [list, markAll] = useOptimistic(items, (xs) => xs.map((x) => ({ ...x, read: true })));
  const [, start] = useTransition();
  if (!list.length) return <p className="text-sm text-ink-3">Sem alertas. Aparecem aqui quando um orçamento chega aos 80%, 90% ou 100%.</p>;
  const unread = list.some((x) => !x.read);
  return (
    <>
      <ul className="space-y-2">
        {list.map((n) => (
          <li key={n.id} className={cn("rounded-xl px-3 py-2 text-sm", n.read ? "bg-surface-2/50 text-ink-2" : "bg-brand-soft")}>
            <p className="font-medium">{n.title}</p>
            <p>{n.body}</p>
            <p className="text-xs text-ink-3">{new Date(n.createdAt).toLocaleString("pt-PT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
          </li>
        ))}
      </ul>
      {unread && <button onClick={() => start(async () => { markAll(undefined); await markNotificationsRead(); })} className="text-sm text-brand">Marcar todos como lidos</button>}
    </>
  );
}
