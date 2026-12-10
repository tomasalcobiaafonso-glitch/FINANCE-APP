"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

/** Três modos de visualização: Pessoal · Parceiro(a) (só leitura) · Conjunta */
export function ViewSwitcher({ partnerName }: { partnerName: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const view = params.get("view") ?? "joint";
  const opts = [
    { v: "personal", l: "Pessoal" },
    { v: "partner", l: partnerName },
    { v: "joint", l: "Conjunta" },
  ];
  return (
    <div role="tablist" aria-label="Modo de visualização" className="inline-flex rounded-xl bg-surface-2 p-1 text-sm">
      {opts.map((o) => (
        <button
          key={o.v}
          role="tab"
          aria-selected={view === o.v}
          onClick={() => router.push(`${path}?view=${o.v}`)}
          className={cn("rounded-lg px-3 py-1.5 text-ink-2 transition", view === o.v && "bg-surface font-medium text-ink shadow-sm")}
        >
          {o.l}
          {o.v === "partner" && <span className="ml-1 text-[10px] uppercase tracking-wide text-ink-3">leitura</span>}
        </button>
      ))}
    </div>
  );
}
