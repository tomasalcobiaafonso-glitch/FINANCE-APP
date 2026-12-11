import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Emoji } from "@/comum/emoji";
import { Camera, ChevronDown, FileText, Paperclip, Plus, QrCode, Repeat, Search, Trash2, X } from "lucide-react";
import { normalizeMerchant, suggestCategory } from "@fc/domain";
import { codigoPessoal, type Categoria, type Movimento, type Recorrente } from "@fc/formato";
import { Sheet } from "@/comum/sheet";
import { useToast } from "@/comum/toast";
import { shrinkImage } from "@/comum/imagem";
import { cn, dataCurta, diaLocal, eurC, lerValor, mesDe, ontem, valorParaTexto } from "@/comum/util";
import { lancarPayday } from "@/comum/festa";
import { lerQrDeFicheiro, type FaturaQr } from "@/comum/qr-fatura";
import { LeitorQr } from "./leitor-qr";
import { diaNoMes, ehSalario } from "./rotinas";
import { useEstado } from "./estado";
import * as bd from "./db";

/**
 * O mesmo formulário serve para:
 *  - registar/editar um movimento (com "Repetir todos os meses");
 *  - registar o mês de uma fixa a partir do lembrete, podendo mudar o valor (`deFixa`);
 *  - criar ou editar a própria fixa (`fixa`; `novaFixa`).
 */
export interface OpcoesRegisto { deFixa?: Recorrente; fixa?: Recorrente; novaFixa?: boolean }
const Ctx = createContext<{ abrir: (m?: Movimento, o?: OpcoesRegisto) => void }>({ abrir: () => {} });
export const useRegisto = () => useContext(Ctx);

/** Categorias sugeridas enquanto ainda não há histórico. */
const INICIAIS = ["supermercado", "restaurantes", "combustivel", "casa", "farmacia", "lazer", "roupa", "delivery", "luz", "transportes-publicos", "salario", "outros-receita"];
const EMOJIS_NOVA = ["🏷️", "🏋️", "🐶", "🎁", "👶", "💇", "🚬", "🍺", "☕", "🎮", "🧴", "🚲"];

export function RegistoProvider({ children }: { children: React.ReactNode }) {
  const [s, set] = useState<{ aberto: boolean; m?: Movimento; o?: OpcoesRegisto; chave: number }>({ aberto: false, chave: 0 });
  const abrir = useCallback((m?: Movimento, o?: OpcoesRegisto) => set((x) => ({ aberto: true, m, o, chave: x.chave + 1 })), []);
  const fechar = useCallback(() => set((x) => ({ ...x, aberto: false })), []);

  // Atalho do ícone da app ("Nova despesa")
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get("novo") === "1") { abrir(); history.replaceState(null, "", location.pathname); }
  }, [abrir]);

  return (
    <Ctx.Provider value={{ abrir }}>
      {children}
      <Sheet open={s.aberto} onClose={fechar} title={s.o?.fixa ? "Editar fixa" : s.o?.novaFixa ? "Nova despesa ou receita fixa" : s.m ? "Editar movimento" : s.o?.deFixa ? `Registar ${s.o.deFixa.loja ?? s.o.deFixa.categoria.nome}` : "Novo movimento"}>
        <Formulario key={s.chave} m={s.m} o={s.o ?? {}} onFim={fechar} />
      </Sheet>
    </Ctx.Provider>
  );
}

function Formulario({ m, o, onFim }: { m?: Movimento; o: OpcoesRegisto; onFim: () => void }) {
  const { categorias, porCodigo, lojas, faturas: faturasGuardadas, nifs, recarregar } = useEstado();
  const toast = useToast();
  const [pendente, start] = useTransition();
  const modoFixa = !!(o.fixa || o.novaFixa); // a editar a própria fixa (não regista movimento)
  const base = m ?? o.fixa ?? o.deFixa; // valores de partida
  const hoje = diaLocal();
  const [tipo, setTipo] = useState<"despesa" | "receita">(base?.tipo ?? "despesa");
  const [valor, setValor] = useState(base ? valorParaTexto(base.valorCentimos) : "");
  const [loja, setLoja] = useState(base?.loja ?? "");
  const [codigo, setCodigo] = useState<string | null>(base?.categoria.codigo ?? null);
  const [sugerida, setSugerida] = useState(false);
  const [data, setData] = useState(m?.data ?? (o.deFixa ? [diaNoMes(o.deFixa, mesDe(hoje)), hoje].sort()[0] : hoje));
  const [nota, setNota] = useState(base?.nota ?? "");
  // Fixas
  const [repetir, setRepetir] = useState(false);
  const [dia, setDia] = useState(String(o.fixa?.dia ?? Number(hoje.slice(8))));
  const [ativa, setAtiva] = useState(o.fixa?.ativo ?? true);
  const [jaEsteMes, setJaEsteMes] = useState(false);
  const [mudarFixa, setMudarFixa] = useState(false);
  // QR da fatura
  const [aLerQr, setALerQr] = useState(false);
  const [qr, setQr] = useState<FaturaQr | null>(null);
  const [verNota, setVerNota] = useState(!!base?.nota);
  const [todas, setTodas] = useState(false);
  const [procura, setProcura] = useState("");
  const [nova, setNova] = useState<{ nome: string; emoji: string } | null>(null);
  const [existentes, setExistentes] = useState<string[]>(m?.faturas ?? []);
  const [novas, setNovas] = useState<{ ficheiro: File; url: string | null }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const valorRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!m && !o.deFixa && !o.fixa) valorRef.current?.focus(); }, [m, o]);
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

  /** Preenche com o QR da fatura. Da câmara substitui; de uma fotografia só completa o que estiver vazio. */
  const usarQr = (f: FaturaQr, soVazios: boolean) => {
    setQr(f);
    if (!soVazios || !lerValor(valor)) setValor(valorParaTexto(f.totalCentimos));
    if (f.data && f.data <= hoje && (!soVazios || data === hoje)) setData(f.data);
    const conhecida = nifs[f.nif];
    if (conhecida && (!soVazios || !loja.trim())) escreverLoja(conhecida);
    if (f.tipoDocumento === "NC" && !m) setTipo("receita"); // nota de crédito = dinheiro que volta
    toast({ text: `Fatura lida: ${eurC(f.totalCentimos)}${f.data ? ` · ${dataCurta(f.data)}` : ""}${conhecida ? ` · ${conhecida}` : ""}` });
  };

  const juntarFicheiros = async (lista: FileList | null) => {
    if (!lista) return;
    for (const f of [...lista]) {
      const pequeno = await shrinkImage(f);
      setNovas((xs) => [...xs, { ficheiro: pequeno, url: pequeno.type.startsWith("image/") && pequeno.type !== "image/heic" ? URL.createObjectURL(pequeno) : null }]);
      // Se a fotografia tiver o QR da fatura, aproveita-o (lido da imagem original, com mais detalhe)
      if (!qr) { const lido = await lerQrDeFicheiro(f); if (lido) usarQr(lido, true); }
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
    const diaN = Number(dia);
    if ((modoFixa || repetir) && !(diaN >= 1 && diaN <= 31)) { setErro("O dia do mês vai de 1 a 31."); return; }
    const categoria = { codigo: cat.codigo, nome: cat.nome };
    if (modoFixa) {
      start(async () => {
        const mesAtual = mesDe(hoje);
        const ultimoMes = o.fixa ? o.fixa.ultimoMes : jaEsteMes ? mesAtual : null;
        await bd.guardarRecorrente({ id: o.fixa?.id, tipo, valorCentimos: centimos, loja, categoria, nota, dia: diaN, ativo: ativa, ultimoMes });
        await recarregar();
        toast({ text: o.fixa ? "Fixa atualizada" : `Fixa criada: todos os meses ao dia ${diaN}` });
        onFim();
      });
      return;
    }
    start(async () => {
      try {
        if (qr && loja.trim()) await bd.aprenderNif(qr.nif, loja);
        const ids = [...existentes];
        for (const n of novas) ids.push((await bd.guardarFatura(n.ficheiro)).id);
        const novo = await bd.guardarMovimento({ id: m?.id, tipo, valorCentimos: centimos, data, loja, categoria, nota, faturas: ids });
        if (o.deFixa) {
          await bd.tratarMes(o.deFixa.id, mesDe(hoje));
          if (mudarFixa) await bd.guardarRecorrente({ ...o.deFixa, ultimoMes: mesDe(hoje), valorCentimos: centimos, loja, categoria, nota });
        }
        if (repetir && !m) await bd.guardarRecorrente({ tipo, valorCentimos: centimos, loja, categoria, nota, dia: diaN, ativo: true, ultimoMes: mesDe(data) });
        await recarregar();
        if (!m && ehSalario({ tipo, categoria })) lancarPayday(centimos);
        toast({
          text: `${tipo === "receita" ? "Receita" : "Despesa"} de ${eurC(centimos)} ${m ? "atualizada" : "guardada"}`,
          action: m ? undefined : { label: "Anular", run: async () => { await bd.apagarMovimento(novo.id); await recarregar(); toast({ text: "Anulado" }); } },
        });
        if (outra) {
          setValor(""); setLoja(""); setNota(""); setNovas([]); setExistentes([]); setCodigo(null); setSugerida(false); setQr(null); setRepetir(false);
          valorRef.current?.focus();
        } else onFim();
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não foi possível guardar.");
      }
    });
  };

  const apagar = () => start(async () => {
    if (o.fixa) {
      await bd.apagarRecorrente(o.fixa.id); await recarregar(); onFim();
      toast({ text: "Fixa apagada", action: { label: "Anular", run: async () => { await bd.guardarRecorrente(o.fixa!); await recarregar(); } } });
      return;
    }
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
          {qr && !nifs[qr.nif] && <p className="mt-1.5 px-1 text-xs text-ink-3">O QR traz o NIF {qr.nif}, não o nome. Escreva a loja uma vez e da próxima a app já a sabe.</p>}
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
                  <button key={e} type="button" onClick={() => setNova({ ...nova, emoji: e })} aria-pressed={nova.emoji === e} className={cn("grid size-10 place-items-center rounded-xl text-xl", nova.emoji === e ? "bg-brand-soft ring-2 ring-brand" : "bg-surface")}><Emoji e={e} /></button>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setNova(null)} className="h-10 flex-1 rounded-full bg-surface text-sm">Cancelar</button>
                <button type="button" onClick={criarCategoria} disabled={!nova.nome.trim()} className="h-10 flex-1 rounded-full bg-brand text-sm font-medium text-on-brand disabled:opacity-40">Criar</button>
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

        {modoFixa ? (
          <div className="space-y-3 rounded-2xl bg-surface-2 p-3 text-sm">
            <label className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><Repeat className="size-4 text-brand" /> Todos os meses ao dia</span>
              <input type="number" inputMode="numeric" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Dia do mês" className="tabular h-10 w-20 rounded-xl bg-surface px-3 text-center" /></label>
            {Number(dia) > 28 && <p className="text-xs text-ink-3">Nos meses mais curtos fica para o último dia.</p>}
            {o.fixa ? (
              <label className="flex items-center justify-between"><span>Ativa (lembrar todos os meses)</span><input type="checkbox" checked={ativa} onChange={(e) => setAtiva(e.target.checked)} className="size-5 accent-brand" /></label>
            ) : Number(dia) <= Number(hoje.slice(8)) && (
              <label className="flex items-center justify-between"><span>Já a registei este mês</span><input type="checkbox" checked={jaEsteMes} onChange={(e) => setJaEsteMes(e.target.checked)} className="size-5 accent-brand" /></label>
            )}
          </div>
        ) : <>
        <div className="flex items-center gap-2">
          {([["Hoje", diaLocal()], ["Ontem", ontem()]] as const).map(([l, d]) => (
            <button key={l} type="button" onClick={() => setData(d)} className={cn("h-10 rounded-full px-4 text-sm", data === d ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")}>{l}</button>
          ))}
          <input type="date" value={data} max={diaLocal()} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data"
            className={cn("h-10 min-w-0 flex-1 rounded-full px-4 text-sm outline-none", data !== diaLocal() && data !== ontem() ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")} />
        </div>

        {!m && !o.deFixa && (
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3 py-2.5 text-sm">
            <span className="flex items-center gap-2"><Repeat className="size-4 text-brand" /> Repetir todos os meses{repetir ? " ao dia" : ""}</span>
            <span className="flex items-center gap-2">
              {repetir && <input type="number" inputMode="numeric" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Dia do mês" className="tabular h-9 w-16 rounded-lg bg-surface px-2 text-center" />}
              <input type="checkbox" checked={repetir} onChange={(e) => { setRepetir(e.target.checked); setDia(String(Number(data.slice(8)))); }} aria-label="Repetir todos os meses" className="size-5 accent-brand" />
            </span>
          </label>
        )}
        {o.deFixa && lerValor(valor) !== o.deFixa.valorCentimos && lerValor(valor) > 0 && (
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3 py-2.5 text-sm">
            <span>Usar {eurC(lerValor(valor))} também nos próximos meses</span>
            <input type="checkbox" checked={mudarFixa} onChange={(e) => setMudarFixa(e.target.checked)} className="size-5 accent-brand" />
          </label>
        )}

        {/* Faturas */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setALerQr(true)} aria-label="Ler QR da fatura" data-testid="ler-qr"
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-3 text-sm text-ink-2 active:bg-surface-2">
              <QrCode className="size-4" /> QR
            </button>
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

        </>}

        {verNota ? (
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota" rows={2} aria-label="Nota" className="w-full rounded-2xl border border-border bg-surface px-4 py-3 outline-none focus:border-brand" />
        ) : (
          <button type="button" onClick={() => setVerNota(true)} className="text-sm text-ink-2">+ Adicionar nota</button>
        )}
      </fieldset>

      {aLerQr && <LeitorQr onFechar={() => setALerQr(false)} onLido={(f) => { setALerQr(false); usarQr(f, false); }} />}

      {erro && <p role="alert" className="rounded-xl bg-negative/10 px-3 py-2 text-sm text-negative">{erro}</p>}

      <div className="flex gap-2">
        {m || o.fixa ? (
          <button type="button" onClick={apagar} disabled={pendente} aria-label={o.fixa ? "Apagar fixa" : "Apagar movimento"} className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-negative"><Trash2 className="size-5" /></button>
        ) : modoFixa || o.deFixa ? null : (
          <button type="button" onClick={() => guardar(true)} disabled={pendente} className="h-14 rounded-2xl bg-surface-2 px-4 text-sm font-medium">Guardar e outra</button>
        )}
        <button type="submit" disabled={pendente} className="h-14 flex-1 rounded-2xl bg-brand text-base font-semibold text-on-brand shadow-sm transition active:scale-[.98] disabled:opacity-60">
          {pendente ? "A guardar…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}

function BotaoCategoria({ c, ativa, onClick }: { c: Categoria; ativa: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativa} title={c.grupoNome ? `${c.grupoNome} › ${c.nome}` : c.nome}
      className={cn("flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] leading-tight transition active:scale-95", ativa ? "bg-brand text-on-brand shadow-sm" : "bg-surface-2 text-ink-2")}>
      <span className="text-2xl" aria-hidden><Emoji e={c.emoji} tamanho={1} /></span>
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
