import { Nav } from "@/components/nav";
import { QuickAddProvider } from "@/components/quick-add";
import { ToastProvider } from "@/components/toast";
import { api } from "@/lib/api";
import { flattenCategories } from "@/lib/categories";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Carregado uma vez por navegação: o registo rápido abre instantaneamente em qualquer página
  const [tree, merchants] = await Promise.all([api<any[]>("/categories"), api<any[]>("/merchants")]);
  return (
    <ToastProvider>
      <QuickAddProvider categories={flattenCategories(tree)} merchants={merchants}>
        <div className="flex min-h-dvh">
          <Nav />
          <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-[max(1.25rem,env(safe-area-inset-top))] lg:px-8 lg:pb-10 lg:pt-8">{children}</main>
        </div>
      </QuickAddProvider>
    </ToastProvider>
  );
}
