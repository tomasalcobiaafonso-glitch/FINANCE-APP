"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Folha que sobe do fundo (telemóvel) ou janela centrada (computador).
 * Fecha com Esc, toque fora ou arrastando para baixo pela pega.
 */
export function Sheet({ open, onClose, title, children, className }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; className?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y0: number; dy: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);

  const onPointerDown = (e: React.PointerEvent) => { drag.current = { y0: e.clientY, dy: 0 }; (e.target as HTMLElement).setPointerCapture(e.pointerId); };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !panel.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y0);
    panel.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onPointerUp = () => {
    if (!drag.current || !panel.current) return;
    const close = drag.current.dy > 100;
    panel.current.style.transform = "";
    drag.current = null;
    if (close) onClose();
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-[fade_.15s_ease-out] bg-black/40" onClick={onClose} />
      <div ref={panel} className={cn("relative max-h-[92dvh] w-full animate-[slide-up_.22s_cubic-bezier(.2,.9,.3,1)] overflow-y-auto rounded-t-3xl bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl transition-transform sm:max-w-lg sm:rounded-3xl", className)}>
        <div className="sticky top-0 z-10 bg-surface/95 px-5 pb-2 pt-2 backdrop-blur">
          <div className="mx-auto mb-2 h-1.5 w-10 cursor-grab touch-none rounded-full bg-border sm:hidden" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} aria-hidden />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button onClick={onClose} aria-label="Fechar" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2"><X className="size-5" /></button>
          </div>
        </div>
        <div className="px-5">{children}</div>
      </div>
    </div>
  );
}
