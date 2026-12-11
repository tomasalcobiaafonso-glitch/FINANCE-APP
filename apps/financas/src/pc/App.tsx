import { useCallback, useEffect, useMemo, useState } from "react";
import { Calculator, CalendarDays, FolderOpen, Gauge, Gift, Goal, LayoutDashboard, List, Palette, PiggyBank, Receipt, Settings, Upload, Users } from "lucide-react";
import { PainelPersonalizacao } from "@/comum/personalizar";
import { cn, diaLocal, mesDe } from "@/comum/util";
import { corPessoa, useEstado } from "./estado";
import { JUNTOS, nomeDe } from "./db";
import { ImportarProvider, useImportar } from "./importar";
import { NavCtx, type FiltroMovimentos, type Secao } from "./nav";
import { Resumo } from "./resumo";
import { Movimentos } from "./movimentos";
import { Orcamentos } from "./orcamentos";
import { Objetivos } from "./objetivos";
import { Faturas } from "./faturas";
import { Definicoes } from "./definicoes";
import { Indicadores } from "./indicadores";
import { Calendario } from "./calendario";
import { Simulador } from "./simulador";
import { Wrapped } from "./wrapped";

const SECOES: { id: Secao; nome: string; icone: typeof List }[] = [
  { id: "resumo", nome: "Resumo", icone: LayoutDashboard },
  { id: "indicadores", nome: "Indicadores", icone: Gauge },
  { id: "calendario", nome: "Calendário", icone: CalendarDays },
  { id: "movimentos", nome: "Movimentos", icone: List },
  { id: "orcamentos", nome: "Orçamentos", icone: PiggyBank },
  { id: "objetivos", nome: "Objetivos", icone: Goal },
  { id: "simulador", nome: "Simulador", icone: Calculator },
  { id: "wrapped", nome: "Wrapped", icone: Gift },
  { id: "faturas", nome: "Faturas", icone: Receipt },
  { id: "personalizar", nome: "Personalizar", icone: Palette },
  { id: "definicoes", nome: "Definições", icone: Settings },
];

/** Separador e secção ficam no endereço (#/visao/secao): recarregar a página mantém o sítio. */
const lerHash = () => {
  const [, visao = "", secao = "resumo"] = location.hash.split("/");
  return { visao, secao: (SECOES.some((s) => s.id === secao) ? secao : "resumo") as Secao };
};

export function App() {
  const { pronto, pessoas } = useEstado();
  const [{ visao: v, secao }, setLocal] = useState(lerHash);
  const [mes, setMes] = useState(() => mesDe(diaLocal()));
  const [filtro, setFiltro] = useState<FiltroMovimentos>({});

  // O separador "Juntos" só existe com 2+ pessoas
  const visao = pessoas.some((p) => p.id === v) || (v === JUNTOS && pessoas.length > 1) ? v : pessoas.length > 1 ? JUNTOS : pessoas[0]?.id ?? "";
  const ir = useCallback((s: Secao, f: FiltroMovimentos = {}, nv?: string) => {
    setFiltro(f);
    setLocal((x) => ({ visao: nv ?? x.visao, secao: s }));
  }, []);
  useEffect(() => { if (visao) history.replaceState(null, "", `#/${visao}/${secao}`); }, [visao, secao]);
  useEffect(() => { const f = () => setLocal(lerHash()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [secao, visao]);
  const nav = useMemo(() => ({ visao, mes, setMes, ir, filtro }), [visao, mes, ir, filtro]);

  if (!pronto) return null;
  return (
    <ImportarProvider onImportado={(id) => ir("resumo", {}, pessoas.length >= 1 && !pessoas.some((p) => p.id === id) ? JUNTOS : id)}>
      {pessoas.length === 0 ? <BoasVindas /> : (
        <NavCtx.Provider value={nav}>
          <div className="min-h-dvh lg:grid lg:grid-cols-[220px_1fr]">
            <aside className="border-b border-border bg-surface px-4 py-4 lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
              <p className="mb-4 hidden px-2 text-sm font-semibold lg:block">💶 Finanças do casal</p>
              <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Secções">
                {SECOES.map((s) => (
                  <button key={s.id} onClick={() => ir(s.id)} aria-current={secao === s.id ? "page" : undefined}
                    className={cn("flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium", secao === s.id ? "bg-brand-soft text-brand" : "text-ink-2 hover:bg-surface-2")}>
                    <s.icone className="size-4" /> {s.nome}
                  </button>
                ))}
              </nav>
            </aside>
            <main className="min-w-0 px-4 py-5 lg:px-8">
              <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <Separadores visao={visao} onMudar={(id) => setLocal((x) => ({ ...x, visao: id }))} />
                <BotaoImportar />
              </header>
              <Frescura visao={visao} />
              {secao === "resumo" && <Resumo />}
              {secao === "indicadores" && <Indicadores />}
              {secao === "calendario" && <Calendario />}
              {secao === "movimentos" && <Movimentos />}
              {secao === "orcamentos" && <Orcamentos />}
              {secao === "objetivos" && <Objetivos />}
              {secao === "simulador" && <Simulador key={visao} />}
              {secao === "wrapped" && <Wrapped />}
              {secao === "faturas" && <Faturas />}
              {secao === "personalizar" && <div className="max-w-2xl rounded-2xl bg-surface p-6"><PainelPersonalizacao pc /></div>}
              {secao === "definicoes" && <Definicoes />}
            </main>
          </div>
        </NavCtx.Provider>
      )}
    </ImportarProvider>
  );
}

function Separadores({ visao, onMudar }: { visao: string; onMudar: (id: string) => void }) {
  const { pessoas } = useEstado();
  const tabs = [...pessoas.map((p) => ({ id: p.id, nome: nomeDe(p), cor: corPessoa(p) })), ...(pessoas.length > 1 ? [{ id: JUNTOS, nome: "Juntos", cor: null }] : [])];
  return (
    <div role="tablist" aria-label="De quem" className="flex gap-1 rounded-2xl bg-surface p-1">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={visao === t.id} onClick={() => onMudar(t.id)}
          className={cn("flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium", visao === t.id ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2")}>
          {t.cor ? <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.cor }} /> : <Users className="size-4" />}
          {t.nome}
        </button>
      ))}
    </div>
  );
}

function BotaoImportar({ grande = false }: { grande?: boolean }) {
  const { escolherFicheiro, escolherPasta } = useImportar();
  return (
    <div className={cn("flex items-center gap-2", grande && "flex-col sm:flex-row")}>
      <button onClick={escolherFicheiro} className={cn("flex items-center gap-2 rounded-xl bg-brand font-semibold text-on-brand", grande ? "h-12 px-6" : "h-10 px-4 text-sm")}>
        <Upload className="size-4" /> Importar ficheiro do telemóvel
      </button>
      <button onClick={escolherPasta} title="Se descomprimiu o .zip" className={cn("sobre-fundo flex items-center gap-2 rounded-xl text-ink-2 hover:bg-surface-2", grande ? "h-12 px-4" : "h-10 px-3 text-sm")}>
        <FolderOpen className="size-4" /> Pasta
      </button>
    </div>
  );
}

/** Lembra quando os dados de alguém já são antigos. */
function Frescura({ visao }: { visao: string }) {
  const { pessoas } = useEstado();
  const antigas = pessoas.filter((p) => (visao === JUNTOS || p.id === visao) && Date.now() - Date.parse(p.exportadoEm) > 7 * 864e5);
  if (!antigas.length) return null;
  return (
    <p className="mb-5 rounded-xl bg-warning/10 px-4 py-2.5 text-sm text-warning">
      {antigas.map((p) => `${nomeDe(p)}: dados de ${new Date(p.exportadoEm).toLocaleDateString("pt-PT", { day: "numeric", month: "long" })}`).join(" · ")}. Exportem do telemóvel para ver os movimentos mais recentes.
    </p>
  );
}

function BoasVindas() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-6 py-12">
      <div>
        <p className="text-4xl">💶</p>
        <h1 className="mt-3 text-3xl font-semibold">Finanças do casal</h1>
        <p className="mt-2 text-ink-2">Aqui veem os números dos dois: resumos, orçamentos e objetivos. Os dados ficam só neste computador.</p>
      </div>
      <ol className="space-y-3 text-sm">
        {[
          ["No telemóvel", "abram a app, toquem em Exportar e enviem o ficheiro por email (Gmail) para vocês próprios."],
          ["Neste PC", "abram o email e arrastem o .zip para esta janela — ou usem o botão abaixo. Não é preciso descomprimir."],
          ["Repitam com o outro telemóvel", "aparece um separador para cada um e o separador Juntos com os dois."],
        ].map(([t, d], i) => (
          <li key={t} className="flex gap-3 rounded-2xl bg-surface p-4">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">{i + 1}</span>
            <span><b>{t}:</b> {d}</span>
          </li>
        ))}
      </ol>
      <div className="rounded-3xl border-2 border-dashed border-border p-8 text-center">
        <p className="mb-4 text-sm text-ink-3">Arraste o ficheiro para aqui</p>
        <div className="flex justify-center"><BotaoImportar grande /></div>
      </div>
    </main>
  );
}
