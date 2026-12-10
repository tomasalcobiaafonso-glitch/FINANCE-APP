import { cn } from "@/lib/utils";

/** Barra de progresso; o estado usa cor + texto (nunca só cor). */
export function Progress({ value, level = "ok", className }: { value: number; level?: "ok" | "warning" | "danger" | "exceeded"; className?: string }) {
  const color = { ok: "bg-brand", warning: "bg-warning", danger: "bg-warning", exceeded: "bg-negative" }[level];
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-2", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}
