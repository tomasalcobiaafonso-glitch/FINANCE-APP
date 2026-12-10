"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ArrowLeftRight, Scale, Target, PiggyBank, Landmark, LineChart, FileText, Sparkles, Settings, Download } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Visão geral", icon: LayoutDashboard },
  { href: "/movimentos", label: "Movimentos", icon: ArrowLeftRight },
  { href: "/acertos", label: "Acertos", icon: Scale },
  { href: "/orcamentos", label: "Orçamentos", icon: PiggyBank },
  { href: "/objetivos", label: "Objetivos", icon: Target },
  { href: "/patrimonio", label: "Património", icon: Landmark },
  { href: "/investimentos", label: "Investimentos", icon: LineChart },
  { href: "/documentos", label: "Arquivo", icon: FileText },
  { href: "/copiloto", label: "Copiloto IA", icon: Sparkles },
  { href: "/relatorios", label: "Relatórios", icon: Download },
  { href: "/definicoes", label: "Definições", icon: Settings },
];

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-surface px-3 py-5 lg:flex">
      <div className="mb-6 flex items-center gap-2 px-3">
        <div className="grid size-8 place-items-center rounded-lg bg-brand text-sm font-semibold text-white">€</div>
        <span className="font-semibold tracking-tight">Finanças Casal</span>
      </div>
      <nav className="flex flex-col gap-0.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink", active && "bg-surface-2 font-medium text-ink")}>
              <Icon className="size-4" strokeWidth={1.75} /> {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto rounded-xl bg-brand-soft p-3 text-xs text-ink-2">
        <span className="font-medium text-ink">Dica:</span> carrega <kbd className="rounded border border-border bg-surface px-1">N</kbd> para um novo movimento.
      </div>
    </aside>
  );
}
