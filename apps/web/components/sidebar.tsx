"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ArrowLeftRight, Scale, PiggyBank, FileText, Sparkles, Settings, Wallet, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/lib/actions";

const NAV = [
  { href: "/", label: "Visão geral", icon: LayoutDashboard },
  { href: "/movimentos", label: "Movimentos", icon: ArrowLeftRight },
  { href: "/acertos", label: "Acertos", icon: Scale },
  { href: "/contas", label: "Contas", icon: Wallet },
  { href: "/orcamentos", label: "Orçamentos", icon: PiggyBank },
  { href: "/documentos", label: "Arquivo", icon: FileText },
  { href: "/copiloto", label: "Copiloto IA", icon: Sparkles },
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
      <form action={logoutAction} className="mt-auto">
        <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink"><LogOut className="size-4" strokeWidth={1.75} /> Terminar sessão</button>
      </form>
    </aside>
  );
}
