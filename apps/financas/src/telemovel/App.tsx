import { useEffect, useMemo, useState } from "react";
import { Emoji } from "@/comum/emoji";
import { ChevronLeft, ChevronRight, Home, Palette, Plus, Receipt, Search, Send, Settings, TriangleAlert, X } from "lucide-react";
import { Sheet } from "@/comum/sheet";
import { PainelPersonalizacao } from "@/comum/personalizar";
import { mudarPreferencias, usePreferencias } from "@/comum/preferencias";
import { useToast } from "@/comum/toast";
import { cn, diaLocal, eurC, mesDe, mudarMes, nomeMes, pesquisavel } from "@/comum/util";
import { categoriaDe, useEstado } from "./estado";
import { useRegisto } from "./registo";
import { ListaMovimentos } from "./lista";
import { EcraFaturas } from "./faturas";
import { diasDesde, EcraExportar, Restaurar } from "./exportar";
import * as bd from "./db";
import { FixasPorTratar, GerirFixas, Indicadores, Pintinho } from "./extras";
import { lancarPayday } from "@/comum/festa";

type Ecra = "inicio" | "faturas" | "exportar" | "definicoes";
const ECRAS: Ecra[] = ["inicio", "faturas", "exportar", "definicoes"];

export function App() {
  const { pronto, pessoa } = useEstado();
  const { abrir } = useRegisto();
  const [ecra, setEcra] = useState<Ecra>(() => {
    const e = new URLSearchParams(location.search).get("ecra") as Ecra | null;
    return e && ECRAS.includes(e) ? e : "inicio";
  });
  useEffect(() => { if (location.search.includes("ecra=")) history.replaceState(null, "", location.pathname); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [ecra]);
  useAtualizacao();

  if (!pronto) return null;
  if (!pessoa) return <BoasVindas />;

  const Item = ({ id, icone: I, nome }: { id: Ecra; icone: typeof Home; nome: string }) => (
    <button onClick={() => setEcra(id)} aria-current={ecra === id ? "page" : undefined}
      className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium", ecra === id ? "text-brand" : "text-ink-3")}>
      <I className="size-6" strokeWidth={ecra === id ? 2.2 : 1.8} /> {nome}
    </button>
  );
  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      {ecra === "inicio" && <Inicio irExportar={() => setEcra("exportar")} />}
      {ecra === "faturas" && <EcraFaturas />}
      {ecra === "exportar" && <EcraExportar />}
      {ecra === "definicoes" && <Definicoes />}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center">
          <Item id="inicio" icone={Home} nome="Início" />
          <Item id="faturas" icone={Receipt} nome="Faturas" />
          <div className="flex flex-1 justify-center">
            <button onClick={() => abrir()} aria-label="Novo movimento" data-testid="fab"
              className="-mt-6 grid size-14 place-items-center rounded-full bg-brand text-on-brand shadow-lg shadow-brand/30 active:scale-95">
              <Plus className="size-7" />
            </button>
          </div>
          <Item id="exportar" icone={Send} nome="Exportar" />
          <Item id="definicoes" icone={Settings} nome="Mais" />
        </div>
      </nav>
    </div>
  );
}

/** Quando há uma versão nova da app (service worker à espera), oferece atualizar. */
function useAtualizacao() {
  const toast = useToast();
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator) || !isSecureContext) return;
    // Só recarrega quando uma versão NOVA substitui a anterior (na 1.ª visita não havia nenhuma)
    const tinhaVersao = !!navigator.serviceWorker.controller;
    let recarregou = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (tinhaVersao && !recarregou) { recarregou = true; location.reload(); } });
    void navigator.serviceWorker.register("./sw.js").then((reg) => {
      const oferecer = (sw: ServiceWorker | null) => sw && navigator.serviceWorker.controller &&
        toast({ text: "Há uma versão nova da app", action: { label: "Atualizar", run: () => sw.postMessage("atualizar") } });
      if (reg.waiting) oferecer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => sw.state === "installed" && oferecer(sw));
      });
    }).catch(() => {});
  }, [toast]);
}

function BoasVindas() {
  const { recarregar } = useEstado();
  const [nome, setNome] = useState("");
  const [restaurar, setRestaurar] = useState(false);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <p className="text-4xl">👋</p>
        <h1 className="mt-3 text-2xl font-semibold">Bem-vindo(a) às Finanças</h1>
        <p className="mt-1 text-sm text-ink-2">Tudo fica guardado só neste telemóvel. Quando quiser, exporta um ficheiro para o PC.</p>
      </div>
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (nome.trim()) { await bd.definirNome(nome.trim()); await recarregar(); } }}>
        <label className="block text-sm font-medium" htmlFor="nome">Como se chama?</label>
        <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} autoFocus autoComplete="given-name"
          className="h-12 w-full rounded-xl border border-border bg-surface px-4" placeholder="O seu nome" />
        <p className="text-xs text-ink-3">Aparece no PC para distinguir os vossos dados.</p>
        <button disabled={!nome.trim()} className="h-12 w-full rounded-xl bg-brand font-semibold text-on-brand disabled:opacity-50">Começar</button>
      </form>
      {restaurar ? <Restaurar compacto /> : <button onClick={() => setRestaurar(true)} className="text-sm text-ink-2 underline underline-offset-2">Já usava a app? Restaurar de um ficheiro</button>}
    </main>
  );
}

type Filtro = "todos" | "despesa" | "receita";

function Inicio({ irExportar }: { irExportar: () => void }) {
  const { pessoa, movimentos, porCodigo, ultimaExportacao } = useEstado();
  const [mes, setMes] = useState(() => mesDe(diaLocal()));
  const [procura, setProcura] = useState("");
  const [aProcurar, setAProcurar] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [categoria, setCategoria] = useState<string | null>(null);
  const mesAtual = mesDe(diaLocal());

  const doMes = useMemo(() => movimentos.filter((m) => mesDe(m.data) === mes), [movimentos, mes]);
  const gasto = doMes.filter((m) => m.tipo === "despesa").reduce((s, m) => s + m.valorCentimos, 0);
  const recebido = doMes.filter((m) => m.tipo === "receita").reduce((s, m) => s + m.valorCentimos, 0);
  const gastoAnterior = useMemo(() => {
    const ant = mudarMes(mes, -1);
    // Comparação justa: só até ao mesmo dia do mês, se for o mês corrente
    const ate = mes === mesAtual ? diaLocal().slice(8) : "31";
    return movimentos.filter((m) => m.tipo === "despesa" && mesDe(m.data) === ant && m.data.slice(8) <= ate).reduce((s, m) => s + m.valorCentimos, 0);
  }, [movimentos, mes, mesAtual]);

  const porCategoria = useMemo(() => {
    const t = new Map<string, number>();
    for (const m of doMes) if (m.tipo === "despesa") t.set(m.categoria.codigo, (t.get(m.categoria.codigo) ?? 0) + m.valorCentimos);
    return [...t.entries()].sort((a, b) => b[1] - a[1]);
  }, [doMes]);

  const visiveis = useMemo(() => {
    const q = pesquisavel(procura.trim());
    // Ao pesquisar, procura em todos os meses
    return (q ? movimentos : doMes).filter((m) =>
      (filtro === "todos" || m.tipo === filtro) && (!categoria || m.categoria.codigo === categoria) &&
      (!q || pesquisavel(`${m.loja ?? ""} ${m.nota} ${categoriaDe(porCodigo, m).nome}`).includes(q)));
  }, [movimentos, doMes, procura, filtro, categoria, porCodigo]);

  const dias = diasDesde(ultimaExportacao?.em);
  const lembrar = movimentos.length > 0 && dias >= 7;
  const delta = gastoAnterior ? Math.round(((gasto - gastoAnterior) / gastoAnterior) * 100) : null;
  const maior = porCategoria[0]?.[1] ?? 0;

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <p className="sobre-fundo text-sm text-ink-3">Olá, {pessoa!.nome}</p>
        <button onClick={() => setAProcurar((x) => !x)} aria-label="Pesquisar" className="grid size-10 place-items-center rounded-full bg-surface">
          {aProcurar ? <X className="size-5" /> : <Search className="size-5" />}
        </button>
      </header>

      {aProcurar && (
        <input autoFocus value={procura} onChange={(e) => setProcura(e.target.value)} placeholder="Procurar loja, nota ou categoria" aria-label="Procurar"
          className="h-12 w-full rounded-xl border border-border bg-surface px-4" />
      )}

      {lembrar && (
        <button onClick={irExportar} className="flex w-full items-center gap-3 rounded-2xl bg-warning/10 px-4 py-3 text-left text-sm text-warning">
          <TriangleAlert className="size-5 shrink-0" />
          <span><b>{ultimaExportacao ? `Já não exporta há ${dias} dias.` : "Ainda não exportou."}</b> <span className="text-ink-2">Toque para enviar os dados para o PC.</span></span>
        </button>
      )}

      {!procura && <FixasPorTratar />}
      {!procura && <Pintinho />}

      {!procura && (
        <section className="rounded-2xl bg-surface p-4">
          <div className="flex items-center justify-between">
            <button onClick={() => setMes(mudarMes(mes, -1))} aria-label="Mês anterior" className="grid size-9 place-items-center rounded-full active:bg-surface-2"><ChevronLeft className="size-5" /></button>
            <h2 className="font-medium" data-testid="mes">{nomeMes(mes)}</h2>
            <button onClick={() => setMes(mudarMes(mes, 1))} disabled={mes >= mesAtual} aria-label="Mês seguinte" className="grid size-9 place-items-center rounded-full active:bg-surface-2 disabled:opacity-30"><ChevronRight className="size-5" /></button>
          </div>
          <div className="mt-3 text-center">
            <p className="text-xs text-ink-3">Gastou</p>
            <p className="tabular text-4xl font-semibold tracking-tight" data-testid="gasto-mes">{eurC(gasto)}</p>
            {delta !== null && <p className="mt-1 text-xs text-ink-3">{delta === 0 ? "Igual" : `${Math.abs(delta)}% ${delta > 0 ? "mais" : "menos"}`} que no mês anterior{mes === mesAtual ? " até hoje" : ""}</p>}
            {recebido > 0 && <p className="mt-2 text-sm text-ink-2">Recebeu <span className="tabular font-medium text-positive">{eurC(recebido)}</span> · Saldo <span className="tabular font-medium">{eurC(recebido - gasto)}</span></p>}
          </div>
          {porCategoria.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-border pt-4" aria-label="Gastos por categoria">
              {porCategoria.slice(0, 5).map(([codigo, total]) => {
                const c = porCodigo.get(codigo);
                const ativo = categoria === codigo;
                return (
                  <li key={codigo}>
                    <button onClick={() => setCategoria(ativo ? null : codigo)} aria-pressed={ativo} className={cn("w-full rounded-lg px-1 py-0.5 text-left text-sm", ativo && "bg-brand-soft")}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate"><Emoji e={c?.emoji ?? "📦"} /> {c?.nome ?? codigo}</span>
                        <span className="tabular shrink-0 text-ink-2">{eurC(total)}</span>
                      </span>
                      <span className="mt-1 block h-1.5 rounded-full bg-surface-2">
                        <span className="block h-full rounded-full bg-series-1" style={{ width: `${Math.max(2, (total / maior) * 100)}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {!procura && mes === mesAtual && <Indicadores />}

      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filtrar">
        {(["todos", "despesa", "receita"] as Filtro[]).map((f) => (
          <button key={f} onClick={() => setFiltro(f)} aria-pressed={filtro === f}
            className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-medium", filtro === f ? "bg-ink text-bg" : "bg-surface text-ink-2")}>
            {f === "todos" ? "Todos" : f === "despesa" ? "Despesas" : "Receitas"}
          </button>
        ))}
        {categoria && (
          <button onClick={() => setCategoria(null)} className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand-soft px-3 text-sm font-medium text-brand">
            {porCodigo.get(categoria)?.nome ?? categoria} <X className="size-4" />
          </button>
        )}
      </div>

      <ListaMovimentos movimentos={visiveis} vazio={procura ? "Nada encontrado." : movimentos.length ? "Sem movimentos neste mês." : <>Ainda sem movimentos.<br />Toque em <b>+</b> para registar a primeira despesa.</>} />
    </div>
  );
}

function Definicoes() {
  const { pessoa, categorias, movimentos, faturas, recarregar } = useEstado();
  const toast = useToast();
  const [nome, setNome] = useState(pessoa!.nome);
  const [espaco, setEspaco] = useState<{ usado: number; persistente: boolean } | null>(null);
  const pessoais = categorias.filter((c) => c.codigo.startsWith("pessoal-"));
  const [personalizar, setPersonalizar] = useState(false);
  const pref = usePreferencias();
  useEffect(() => {
    void Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]).then(([e, p]) => setEspaco({ usado: e?.usage ?? 0, persistente: !!p }));
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="sobre-fundo text-2xl font-semibold">Mais</h1>
      <button onClick={() => setPersonalizar(true)} className="flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left">
        <span className="grid size-10 place-items-center rounded-xl bg-brand text-on-brand"><Palette className="size-5" /></span>
        <span className="flex-1"><b className="block text-sm font-semibold">Personalizar</b><span className="text-xs text-ink-3">Tema, cores, imagem de fundo, emojis, animações</span></span>
        <ChevronRight className="size-5 text-ink-3" />
      </button>
      <Sheet open={personalizar} onClose={() => setPersonalizar(false)} title="Personalizar">
        <PainelPersonalizacao extra={
          <label className="flex items-center justify-between text-sm"><span><b className="font-semibold">Pintinho dos dias seguidos</b> <Emoji e="🐥" /></span>
            <input type="checkbox" checked={pref.mascote} onChange={(e) => mudarPreferencias({ mascote: e.target.checked })} className="size-5 accent-brand" /></label>
        } fim={
          <button type="button" onClick={() => { setPersonalizar(false); setTimeout(() => lancarPayday(195000), 250); }} className="h-11 w-full rounded-xl bg-[linear-gradient(90deg,#f5b301,#22c55e)] text-sm font-bold text-[#1a1a1a]">
            Experimentar a festa do Payday 🤑
          </button>
        } />
      </Sheet>
      <GerirFixas />
      <form className="space-y-2 rounded-2xl bg-surface p-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!nome.trim() || nome.trim() === pessoa!.nome) return;
        await bd.definirNome(nome.trim()); await recarregar(); toast({ text: "Nome alterado" });
      }}>
        <label htmlFor="n" className="text-sm font-medium">O seu nome</label>
        <div className="flex gap-2">
          <input id="n" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-bg px-3" />
          <button disabled={!nome.trim() || nome.trim() === pessoa!.nome} className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand disabled:opacity-40">Guardar</button>
        </div>
      </form>

      <section className="rounded-2xl bg-surface p-4">
        <h2 className="text-sm font-medium">As suas categorias</h2>
        {pessoais.length === 0 ? <p className="mt-1 text-sm text-ink-3">Pode criar categorias suas ao registar um movimento (botão <b>Nova</b>).</p> : (
          <ul className="mt-2 divide-y divide-border">
            {pessoais.map((c) => (
              <li key={c.codigo} className="flex items-center gap-2 py-2">
                <span className="text-xl"><Emoji e={c.emoji} /></span>
                <input defaultValue={c.nome} maxLength={60} aria-label={`Nome da categoria ${c.nome}`} className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 focus:bg-surface-2"
                  onBlur={async (e) => {
                    const v = e.target.value.trim();
                    if (!v || v === c.nome) { e.target.value = c.nome; return; }
                    await bd.guardarCategoria({ codigo: c.codigo, nome: v, tipo: c.tipo, emoji: c.emoji }); await recarregar(); toast({ text: "Categoria alterada" });
                  }} />
                <span className="text-xs text-ink-3">{c.tipo === "despesa" ? "despesa" : "receita"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-1 rounded-2xl bg-surface p-4 text-sm">
        <h2 className="font-medium">Dados neste telemóvel</h2>
        <p className="text-ink-2">{movimentos.length} movimentos · {faturas.size} faturas{espaco ? ` · ${(espaco.usado / 1048576).toFixed(1)} MB` : ""}</p>
        {espaco && !espaco.persistente && <p className="text-xs text-ink-3">Dica: instale a app no ecrã principal para o Android proteger melhor os dados.</p>}
        <p className="pt-2 text-xs text-ink-3">Os dados nunca saem do telemóvel, a não ser pelo botão Exportar. Se limpar os dados do Chrome, perde-os — por isso exporte com regularidade.</p>
      </section>
      <p className="text-center text-xs text-ink-3">Versão {bd.APP_VERSAO}</p>
    </div>
  );
}
