"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ListOrdered, PiggyBank, Target, Plus, FileText, Settings, LogOut } from "lucide-react";
import { useQuickAdd } from "./quick-add";
import { logoutAction } from "@/lib/actions";
import { cn } from "@/lib/utils";

const MAIN = [
  { href: "/", label: "Início", icon: Home },
  { href: "/movimentos", label: "Movimentos", icon: ListOrdered },
  { href: "/orcamentos", label: "Orçamentos", icon: PiggyBank },
  { href: "/objetivos", label: "Objetivos", icon: Target },
];
const EXTRA = [
  { href: "/documentos", label: "Faturas", icon: FileText },
  { href: "/definicoes", label: "Definições", icon: Settings },
];
const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

/** Telemóvel: barra inferior com o botão "+" ao centro. Computador: barra lateral. */
export function Nav() {
  const path = usePathname();
  const { open } = useQuickAdd();
  return (
    <>
      {/* Telemóvel */}
      <nav aria-label="Navegação" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          {MAIN.slice(0, 2).map((i) => <Tab key={i.href} {...i} active={isActive(path, i.href)} />)}
          <div className="flex justify-center">
            <button onClick={() => open()} aria-label="Novo movimento" data-testid="fab"
              className="-mt-6 grid size-14 place-items-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 transition active:scale-90">
              <Plus className="size-7" strokeWidth={2.5} />
            </button>
          </div>
          {MAIN.slice(2).map((i) => <Tab key={i.href} {...i} active={isActive(path, i.href)} />)}
        </div>
      </nav>

      {/* Computador */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface px-3 py-5 lg:flex">
        <div className="mb-6 flex items-center gap-2 px-3">
          <div className="grid size-8 place-items-center rounded-lg bg-brand text-sm font-semibold text-white">€</div>
          <span className="font-semibold tracking-tight">Finanças Casal</span>
        </div>
        <button onClick={() => open()} className="mb-4 flex items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-medium text-white">
          <Plus className="size-4" /> Novo movimento <kbd className="ml-1 rounded bg-white/20 px-1.5 text-[10px]">N</kbd>
        </button>
        <div className="flex flex-col gap-0.5">
          {[...MAIN, ...EXTRA].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink", isActive(path, href) && "bg-surface-2 font-medium text-ink")}>
              <Icon className="size-4" strokeWidth={1.75} /> {label}
            </Link>
          ))}
        </div>
        <form action={logoutAction} className="mt-auto">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink"><LogOut className="size-4" strokeWidth={1.75} /> Terminar sessão</button>
        </form>
      </aside>
    </>
  );
}

function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Home; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-brand" : "text-ink-3")}>
      <Icon className="size-6" strokeWidth={active ? 2.2 : 1.75} /> {label}
    </Link>
  );
}

/** Cabeçalho das páginas no telemóvel: título + atalhos para Faturas e Definições. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        {subtitle && <p className="text-sm text-ink-2">{subtitle}</p>}
        <h1 className="truncate text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {children}
        {EXTRA.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-label={label} className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-surface-2 lg:hidden"><Icon className="size-5" /></Link>
        ))}
      </div>
    </header>
  );
}
