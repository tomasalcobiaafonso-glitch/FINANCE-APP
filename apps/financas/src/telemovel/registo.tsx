import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Camera, ChevronDown, FileText, Paperclip, Plus, Search, Trash2, X } from "lucide-react";
import { normalizeMerchant, suggestCategory } from "@fc/domain";
import { codigoPessoal, type Categoria, type Movimento } from "@fc/formato";
import { Sheet } from "@/comum/sheet";
import { useToast } from "@/comum/toast";
import { shrinkImage } from "@/comum/imagem";
import { cn, diaLocal, eurC, lerValor, ontem, valorParaTexto } from "@/comum/util";
import { useEstado } from "./estado";
import * as bd from "./db";

const Ctx = createContext<{ abrir: (m?: Movimento) => void }>({ abrir: () => {} });
export const useRegisto = () => useContext(Ctx);

/** Categorias sugeridas enquanto ainda não há histórico. */
const INICIAIS = ["supermercado", "restaurantes", "combustivel", "casa", "farmacia", "lazer", "roupa", "delivery", "luz", "transportes-publicos", "salario", "outros-receita"];
const EMOJIS_NOVA = ["🏷️", "🏋️", "🐶", "🎁", "👶", "💇", "🚬", "🍺", "☕", "🎮", "🧴", "🚲"];

export function RegistoProvider({ children }: { children: React.ReactNode }) {
  const [s, set] = useState<{ aberto: boolean; m?: Movimento; chave: number }>({ aberto: false, chave: 0 });
  const abrir = useCallback((m?: Movimento) => set((x) => ({ aberto: true, m, chave: x.chave + 1 })), []);
  const fechar = useCallback(() => set((x) => ({ ...x, aberto: false })), []);

  // Atalho do ícone da app ("Nova despesa")
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get("novo") === "1") { abrir(); history.replaceState(null, "", location.pathname); }
  }, [abrir]);

  return (
    <Ctx.Provider value={{ abrir }}>
      {children}
      <Sheet open={s.aberto} onClose={fechar} title={s.m ? "Editar movimento" : "Novo movimento"}>
        <Formulario key={s.chave} m={s.m} onFim={fechar} />
      </Sheet>
    </Ctx.Provider>
  );
}

function Formulario({ m, onFim }: { m?: Movimento; onFim: () => void }) {
  const { categorias, porCodigo, lojas, faturas: faturasGuardadas, recarregar } = useEstado();
  const toast = useToast();
  const [pendente, start] = useTransition();
  const [tipo, setTipo] = useState<"despesa" | "receita">(m?.tipo ?? "despesa");
  const [valor, setValor] = useState(m ? valorParaTexto(m.valorCentimos) : "");
  const [loja, setLoja] = useState(m?.loja ?? "");
  const [codigo, setCodigo] = useState<string | null>(m?.categoria.codigo ?? null);
  const [sugerida, setSugerida] = useState(false);
  const [data, setData] = useState(m?.data ?? diaLocal());
  const [nota, setNota] = useState(m?.nota ?? "");
  const [verNota, setVerNota] = useState(!!m?.nota);
  const [todas, setTodas] = useState(false);
  const [procura, setProcura] = useState("");
  const [nova, setNova] = useState<{ nome: string; emoji: string } | null>(null);
  const [existentes, setExistentes] = useState<string[]>(m?.faturas ?? []);
  const [novas, setNovas] = useState<{ ficheiro: File; url: string | null }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const valorRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!m) valorRef.current?.focus(); }, [m]);
  useEffect(() => () => novas.forEach((n) => n.url && URL.revokeObjectURL(n.url)), [novas]);

  const doTipo = useMemo(() => categorias.filter((c) => c.tipo === tipo), [categorias, tipo]);
  const historico = useMemo(() => Object.fromEntries(lojas.filter((l) => l.codigo).map((l) => [normalizeMerchant(l.nome), l.codigo!])), [lojas]);

  // Botões rápidos: as categorias mais usadas, completadas com sugestões comuns
  const rapidas = useMemo(() => {
    const usos = new Map<string, number>();
    for (const l of lojas) if (l.codigo) usos.set(l.codigo, (usos.get(l.codigo) ?? 0) + l.usos);
    const lista: Categoria[] = [];
    const juntar = (c?: Categoria) => { if (c && c.tipo === tipo && !lista.some((x) => x.codigo === c.codigo)) lista.push(c); };
    [...usos.entries()].sort((a, b) => b[1] - a[1]).forEach(([k]) => juntar(porCodigo.get(k)));
    INICIAIS.forEach((k) => juntar(porCodigo.get(k)));
    doTipo.forEach(juntar);
    const top = lista.slice(0, 8);
    const escolhida = codigo ? porCodigo.get(codigo) : undefined;
    if (escolhida && escolhida.tipo === tipo && !top.some((c) => c.codigo === escolhida.codigo)) top[top.length - 1] = escolhida;
    return top;
  }, [lojas, porCodigo, doTipo, tipo, codigo]);

  const sugestoesLoja = useMemo(() => {
    const q = loja.trim().toLowerCase();
    if (!q) return [];
    return lojas.filter((l) => l.nome.toLowerCase().includes(q) && l.nome.toLowerCase() !== q).slice(0, 5);
  }, [loja, lojas]);

  const escreverLoja = (nome: string) => {
    setLoja(nome);
    if (codigo && !sugerida) return; // escolha manual manda
    const c = porCodigo.get(suggestCategory(nome, historico) ?? "");
    if (c && c.tipo === tipo) { setCodigo(c.codigo); setSugerida(true); }
  };

  const juntarFicheiros = async (lista: FileList | null) => {
    if (!lista) return;
    for (const f of [...lista]) {
      const pequeno = await shrinkImage(f);
      setNovas((xs) => [...xs, { ficheiro: pequeno, url: pequeno.type.startsWith("image/") && pequeno.type !== "image/heic" ? URL.createObjectURL(pequeno) : null }]);
    }
  };

  const criarCategoria = async () => {
    if (!nova?.nome.trim()) return;
    const c = { codigo: codigoPessoal(nova.nome), nome: nova.nome.trim(), tipo, emoji: nova.emoji };
    if (!porCodigo.has(c.codigo)) await bd.guardarCategoria(c);
    await recarregar();
    setCodigo(c.codigo); setSugerida(false); setNova(null); setTodas(false); setProcura("");
  };

  const guardar = (outra: boolean) => {
    setErro(null);
    const centimos = lerValor(valor);
    if (!(centimos > 0)) { setErro("Indique o valor (ex.: 12,40)."); valorRef.current?.focus(); return; }
    const cat = codigo ? porCodigo.get(codigo) : undefined;
    if (!cat) { setErro("Escolha uma categoria."); return; }
    start(async () => {
      try {
        const ids = [...existentes];
        for (const n of novas) ids.push((await bd.guardarFatura(n.ficheiro)).id);
        const novo = await bd.guardarMovimento({ id: m?.id, tipo, valorCentimos: centimos, data, loja, categoria: { codigo: cat.codigo, nome: cat.nome }, nota, faturas: ids });
        await recarregar();
        toast({
          text: `${tipo === "receita" ? "Receita" : "Despesa"} de ${eurC(centimos)} ${m ? "atualizada" : "guardada"}`,
          action: m ? undefined : { label: "Anular", run: async () => { await bd.apagarMovimento(novo.id); await recarregar(); toast({ text: "Anulado" }); } },
        });
        if (outra) {
          setValor(""); setLoja(""); setNota(""); setNovas([]); setExistentes([]); setCodigo(null); setSugerida(false);
          valorRef.current?.focus();
        } else onFim();
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não foi possível guardar.");
      }
    });
  };

  const apagar = () => start(async () => {
    const desfazer = await bd.apagarMovimento(m!.id);
    await recarregar();
    onFim();
    if (desfazer) toast({ text: "Movimento apagado", action: { label: "Anular", run: async () => { await bd.repor(desfazer); await recarregar(); } } });
  });

  const filtradas = procura ? doTipo.filter((c) => `${c.nome} ${c.grupoNome}`.toLowerCase().includes(procura.toLowerCase())) : doTipo;

  return (
    <form className="space-y-4 pb-2" onSubmit={(e) => { e.preventDefault(); guardar(false); }}>
      <fieldset disabled={pendente} className="space-y-4">
        <div className="grid grid-cols-2 rounded-2xl bg-surface-2 p-1 text-sm font-medium" role="radiogroup" aria-label="Tipo">
          {(["despesa", "receita"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => { setTipo(t); setCodigo(null); }}
              className={cn("rounded-xl py-2 transition", tipo === t ? cn("bg-surface shadow-sm", t === "receita" ? "text-positive" : "text-ink") : "text-ink-2")}>
              {t === "despesa" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>

        <label className="flex items-baseline justify-center gap-2 py-2">
          <span className="sr-only">Valor em euros</span>
          <input ref={valorRef} value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.\s]/g, ""))} inputMode="decimal" autoComplete="off" placeholder="0,00" aria-label="Valor"
            className={cn("tabular w-full bg-transparent text-center text-5xl font-semibold tracking-tight outline-none placeholder:text-ink-3", tipo === "receita" && "text-positive")} />
          <span className="text-3xl font-semibold text-ink-3">€</span>
        </label>

        <div>
          <input value={loja} onChange={(e) => escreverLoja(e.target.value)} placeholder={tipo === "despesa" ? "Onde? (ex.: Continente)" : "De onde? (ex.: Salário)"}
            aria-label="Loja" autoComplete="off" className="h-12 w-full rounded-2xl border border-border bg-surface px-4 outline-none focus:border-brand" />
          {sugestoesLoja.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {sugestoesLoja.map((l) => (
                <button key={l.nome} type="button" onClick={() => escreverLoja(l.nome)} className="rounded-full bg-brand-soft px-3 py-1.5 text-sm text-brand">
                  {l.nome}{l.codigo && porCodigo.get(l.codigo) ? ` ${porCodigo.get(l.codigo)!.emoji}` : ""}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">Categoria{sugerida && codigo ? <span className="ml-2 text-xs font-normal text-brand">sugerida</span> : null}</span>
            <button type="button" onClick={() => { setTodas((v) => !v); setNova(null); }} className="flex items-center gap-1 text-ink-2">
              {todas ? "Menos" : "Todas"} <ChevronDown className={cn("size-4 transition", todas && "rotate-180")} />
            </button>
          </div>
          {!todas ? (
            <div className="grid grid-cols-4 gap-2">
              {rapidas.map((c) => <BotaoCategoria key={c.codigo} c={c} ativa={codigo === c.codigo} onClick={() => { setCodigo(c.codigo); setSugerida(false); }} />)}
            </div>
          ) : nova ? (
            <div className="space-y-3 rounded-2xl bg-surface-2 p-3">
              <input autoFocus value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} placeholder="Nome da categoria" aria-label="Nome da nova categoria" className="h-11 w-full rounded-xl bg-surface px-3 outline-none" />
              <div className="flex flex-wrap gap-1.5">
                {EMOJIS_NOVA.map((e) => (
                  <button key={e} type="button" onClick={() => setNova({ ...nova, emoji: e })} aria-pressed={nova.emoji === e} className={cn("grid size-10 place-items-center rounded-xl text-xl", nova.emoji === e ? "bg-brand-soft ring-2 ring-brand" : "bg-surface")}>{e}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setNova(null)} className="h-10 flex-1 rounded-full bg-surface text-sm">Cancelar</button>
                <button type="button" onClick={criarCategoria} disabled={!nova.nome.trim()} className="h-10 flex-1 rounded-full bg-brand text-sm font-medium text-white disabled:opacity-40">Criar</button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="relative block">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <input value={procura} onChange={(e) => setProcura(e.target.value)} placeholder="Procurar categoria" aria-label="Procurar categoria" className="h-10 w-full rounded-xl bg-surface-2 pl-9 pr-3 text-sm outline-none" />
              </label>
              <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto">
                {filtradas.map((c) => <BotaoCategoria key={c.codigo} c={c} ativa={codigo === c.codigo} onClick={() => { setCodigo(c.codigo); setSugerida(false); setTodas(false); setProcura(""); }} />)}
                <button type="button" onClick={() => setNova({ nome: procura, emoji: "🏷️" })} className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-border px-1 py-2 text-[11px] text-ink-2">
                  <Plus className="size-5" /> Nova
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {([["Hoje", diaLocal()], ["Ontem", ontem()]] as const).map(([l, d]) => (
            <button key={l} type="button" onClick={() => setData(d)} className={cn("h-10 rounded-full px-4 text-sm", data === d ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")}>{l}</button>
          ))}
          <input type="date" value={data} max={diaLocal()} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data"
            className={cn("h-10 min-w-0 flex-1 rounded-full px-4 text-sm outline-none", data !== diaLocal() && data !== ontem() ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")} />
        </div>

        {/* Faturas */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-sm text-ink-2 active:bg-surface-2">
              <Camera className="size-4" /> Fotografar fatura
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void juntarFicheiros(e.target.files); e.target.value = ""; }} data-testid="camara" />
            </label>
            <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 text-sm text-ink-2 active:bg-surface-2" aria-label="Anexar ficheiro">
              <Paperclip className="size-4" />
              <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={(e) => { void juntarFicheiros(e.target.files); e.target.value = ""; }} data-testid="anexo" />
            </label>
          </div>
          {(existentes.length > 0 || novas.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {existentes.map((id) => (
                <Miniatura key={id} id={id} nome={faturasGuardadas.get(id)?.nomeOriginal ?? "fatura"} onRemover={() => setExistentes((xs) => xs.filter((x) => x !== id))} />
              ))}
              {novas.map((n, i) => (
                <div key={i} className="relative">
                  {n.url ? <img src={n.url} alt="Fatura" className="size-16 rounded-xl object-cover" /> : <div className="grid size-16 place-items-center rounded-xl bg-surface-2"><FileText className="size-6 text-ink-3" /></div>}
                  <button type="button" onClick={() => setNovas((xs) => xs.filter((_, j) => j !== i))} aria-label="Remover fatura" className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-bg"><X className="size-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {verNota ? (
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota" rows={2} aria-label="Nota" className="w-full rounded-2xl border border-border bg-surface px-4 py-3 outline-none focus:border-brand" />
        ) : (
          <button type="button" onClick={() => setVerNota(true)} className="text-sm text-ink-2">+ Adicionar nota</button>
        )}
      </fieldset>

      {erro && <p role="alert" className="rounded-xl bg-negative/10 px-3 py-2 text-sm text-negative">{erro}</p>}

      <div className="flex gap-2">
        {m ? (
          <button type="button" onClick={apagar} disabled={pendente} aria-label="Apagar movimento" className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-negative"><Trash2 className="size-5" /></button>
        ) : (
          <button type="button" onClick={() => guardar(true)} disabled={pendente} className="h-14 rounded-2xl bg-surface-2 px-4 text-sm font-medium">Guardar e outra</button>
        )}
        <button type="submit" disabled={pendente} className="h-14 flex-1 rounded-2xl bg-brand text-base font-semibold text-white shadow-sm transition active:scale-[.98] disabled:opacity-60">
          {pendente ? "A guardar…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}

function BotaoCategoria({ c, ativa, onClick }: { c: Categoria; ativa: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativa} title={c.grupoNome ? `${c.grupoNome} › ${c.nome}` : c.nome}
      className={cn("flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] leading-tight transition active:scale-95", ativa ? "bg-brand text-white shadow-sm" : "bg-surface-2 text-ink-2")}>
      <span className="text-2xl" aria-hidden>{c.emoji}</span>
      <span className="line-clamp-2 text-center">{c.nome}</span>
    </button>
  );
}

/** Miniatura de uma fatura já guardada no telemóvel. */
export function Miniatura({ id, nome, onRemover, onAbrir }: { id: string; nome: string; onRemover?: () => void; onAbrir?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [pdf, setPdf] = useState(false);
  useEffect(() => {
    let u: string | null = null;
    void bd.obterFatura(id).then((f) => {
      if (!f) return;
      if (f.tipo.startsWith("image/") && f.tipo !== "image/heic") setUrl((u = URL.createObjectURL(f.blob)));
      else setPdf(true);
    });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return (
    <div className="relative">
      <button type="button" onClick={onAbrir} className="block" aria-label={`Abrir ${nome}`}>
        {url ? <img src={url} alt={nome} className="size-16 rounded-xl object-cover" /> : <div className="grid size-16 place-items-center rounded-xl bg-surface-2">{pdf ? <FileText className="size-6 text-ink-3" /> : null}</div>}
      </button>
      {onRemover && <button type="button" onClick={onRemover} aria-label="Remover fatura" className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-bg"><X className="size-3.5" /></button>}
    </div>
  );
}
