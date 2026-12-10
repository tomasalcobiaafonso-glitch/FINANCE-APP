"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Paperclip, X, ChevronDown, Search, Trash2 } from "lucide-react";
import { suggestCategory } from "@fc/domain";
import { Sheet } from "./sheet";
import { useToast } from "./toast";
import { addTransaction, deleteTransaction, updateTransaction, uploadDocument } from "@/lib/quick-actions";
import { shrinkImage } from "@/lib/image";
import type { Cat } from "@/lib/categories";
import { cn, fmtEUR } from "@/lib/utils";

export interface EditableTx {
  id: string; type: "EXPENSE" | "INCOME"; amount: number; categoryId: string | null; date: string; merchantName?: string | null; notes?: string | null; editable: boolean;
}
interface Merchant { name: string; categoryId: string | null; uses: number }

const Ctx = createContext<{ open: (tx?: EditableTx) => void }>({ open: () => {} });
export const useQuickAdd = () => useContext(Ctx);

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const parseAmount = (s: string) => Number(s.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));

/** Categorias sugeridas por omissão quando ainda não há histórico. */
const STARTERS = ["supermercado", "restaurantes", "combustivel", "casa", "farmacia", "lazer", "roupa", "delivery", "luz", "transportes-publicos", "salario", "outros-receita"];

export function QuickAddProvider({ categories, merchants, children }: { categories: Cat[]; merchants: Merchant[]; children: React.ReactNode }) {
  const [state, setState] = useState<{ open: boolean; tx?: EditableTx; key: number }>({ open: false, key: 0 });
  const open = useCallback((tx?: EditableTx) => setState((s) => ({ open: true, tx, key: s.key + 1 })), []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const router = useRouter();

  // Atalho do ícone da app (manifest "shortcuts") e tecla N no computador
  useEffect(() => {
    if (new URLSearchParams(location.search).get("novo") === "1") { open(); router.replace(location.pathname); }
  }, [open, router]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) { e.preventDefault(); open(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <Sheet open={state.open} onClose={close} title={state.tx ? (state.tx.editable ? "Editar movimento" : "Movimento") : "Novo movimento"}>
        <QuickAddForm key={state.key} tx={state.tx} categories={categories} merchants={merchants} onDone={close} />
      </Sheet>
    </Ctx.Provider>
  );
}

function QuickAddForm({ tx, categories, merchants, onDone }: { tx?: EditableTx; categories: Cat[]; merchants: Merchant[]; onDone: () => void }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const readOnly = !!tx && !tx.editable;
  const [type, setType] = useState<"EXPENSE" | "INCOME">(tx?.type ?? "EXPENSE");
  const [amount, setAmount] = useState(tx ? tx.amount.toFixed(2).replace(".", ",") : "");
  const [merchant, setMerchant] = useState(tx?.merchantName ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(tx?.categoryId ?? null);
  const [autoCat, setAutoCat] = useState(false);
  const [date, setDate] = useState(tx?.date?.slice(0, 10) ?? today());
  const [notes, setNotes] = useState(tx?.notes ?? "");
  const [showNotes, setShowNotes] = useState(!!tx?.notes);
  const [all, setAll] = useState(false);
  const [catQuery, setCatQuery] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!tx) amountRef.current?.focus(); }, [tx]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const ofType = useMemo(() => categories.filter((c) => c.kind === type), [categories, type]);
  const bySlug = useMemo(() => Object.fromEntries(categories.map((c) => [c.slug, c])), [categories]);
  const byId = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  // Categorias rápidas: as mais usadas pelo casal (via comerciantes), completadas com sugestões comuns
  const quick = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of merchants) if (m.categoryId) counts.set(m.categoryId, (counts.get(m.categoryId) ?? 0) + m.uses);
    const used = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => byId[id]).filter((c) => c?.kind === type);
    const starters = STARTERS.map((s) => bySlug[s]).filter((c) => c?.kind === type);
    const list: Cat[] = [];
    for (const c of [...used, ...starters, ...ofType]) if (c && !list.some((x) => x.id === c.id)) list.push(c);
    const chosen = categoryId ? byId[categoryId] : null;
    const top = list.slice(0, 8);
    if (chosen && !top.some((c) => c.id === chosen.id)) top[top.length - 1] = chosen;
    return top;
  }, [merchants, byId, bySlug, ofType, type, categoryId]);

  const merchantHits = useMemo(() => {
    const q = merchant.trim().toLowerCase();
    if (!q || readOnly) return [];
    return merchants.filter((m) => m.name.toLowerCase().includes(q) && m.name.toLowerCase() !== q).slice(0, 5);
  }, [merchant, merchants, readOnly]);

  // Escrever o comerciante escolhe a categoria (histórico do casal → dicionário de comerciantes PT)
  const pickMerchant = (name: string) => {
    setMerchant(name);
    if (categoryId && !autoCat) return;
    const known = merchants.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
    const cat = known?.categoryId ? byId[known.categoryId] : bySlug[suggestCategory(name) ?? ""];
    if (cat && cat.kind === type) { setCategoryId(cat.id); setAutoCat(true); }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const small = await shrinkImage(f);
    setFile(small);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(small.type.startsWith("image/") ? URL.createObjectURL(small) : null);
  };

  const save = (again: boolean) => {
    setError(null);
    const value = parseAmount(amount);
    if (!(value > 0)) { setError("Indique o valor."); amountRef.current?.focus(); return; }
    if (!categoryId) { setError("Escolha uma categoria."); return; }
    start(async () => {
      let documentIds: string[] | undefined;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("type", file.type === "application/pdf" ? "INVOICE" : "RECEIPT");
        if (merchant) fd.append("merchantName", merchant);
        fd.append("totalAmount", String(value));
        fd.append("docDate", date);
        const up = await uploadDocument(fd);
        if (!up.ok) { setError(up.error); return; }
        documentIds = [up.data.document.id];
      }
      const body = { type, amount: value, categoryId, date, merchantName: merchant, notes, documentIds };
      const r = tx ? await updateTransaction(tx.id, body) : await addTransaction(body);
      if (!r.ok) { setError(r.error); return; }
      const label = `${type === "INCOME" ? "Receita" : "Despesa"} de ${fmtEUR(value)} ${tx ? "atualizada" : "guardada"}`;
      const id = r.data.id;
      toast({
        text: label,
        action: tx ? undefined : { label: "Anular", run: () => deleteTransaction(id).then((d) => toast(d.ok ? { text: "Anulado" } : { text: d.error, tone: "error" })) },
      });
      if (again) {
        setAmount(""); setMerchant(""); setNotes(""); setFile(null); setPreview(null); setAutoCat(false); setCategoryId(null);
        amountRef.current?.focus();
      } else onDone();
    });
  };

  const remove = () => start(async () => {
    const r = await deleteTransaction(tx!.id);
    if (!r.ok) { setError(r.error); return; }
    toast({ text: "Movimento apagado" });
    onDone();
  });

  const filtered = catQuery ? ofType.filter((c) => `${c.name} ${c.parentName ?? ""}`.toLowerCase().includes(catQuery.toLowerCase())) : ofType;

  return (
    <form className="space-y-4 pb-2" onSubmit={(e) => { e.preventDefault(); save(false); }}>
      <fieldset disabled={readOnly || pending} className="space-y-4">
        {/* Tipo */}
        <div className="grid grid-cols-2 rounded-2xl bg-surface-2 p-1 text-sm font-medium" role="radiogroup" aria-label="Tipo">
          {(["EXPENSE", "INCOME"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} disabled={!!tx}
              onClick={() => { setType(t); setCategoryId(null); }}
              className={cn("rounded-xl py-2 transition", type === t ? (t === "EXPENSE" ? "bg-surface text-ink shadow-sm" : "bg-surface text-positive shadow-sm") : "text-ink-2")}>
              {t === "EXPENSE" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>

        {/* Valor */}
        <label className="flex items-baseline justify-center gap-2 py-2">
          <span className="sr-only">Valor em euros</span>
          <input ref={amountRef} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.\s]/g, ""))}
            inputMode="decimal" autoComplete="off" placeholder="0,00" aria-label="Valor"
            className={cn("tabular w-full bg-transparent text-center text-5xl font-semibold tracking-tight outline-none placeholder:text-ink-3", type === "INCOME" && "text-positive")} />
          <span className="text-3xl font-semibold text-ink-3">€</span>
        </label>

        {/* Comerciante */}
        <div className="relative">
          <input value={merchant} onChange={(e) => pickMerchant(e.target.value)} placeholder={type === "EXPENSE" ? "Onde? (ex.: Continente)" : "De onde? (ex.: Salário)"}
            aria-label="Comerciante" autoComplete="off" className="h-12 w-full rounded-2xl border border-border bg-surface px-4 outline-none focus:border-brand" />
          {merchantHits.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {merchantHits.map((m) => (
                <button key={m.name} type="button" onClick={() => pickMerchant(m.name)} className="rounded-full bg-brand-soft px-3 py-1.5 text-sm text-brand">
                  {m.name}{m.categoryId && byId[m.categoryId] ? ` ${byId[m.categoryId].emoji}` : ""}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Categoria */}
        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">Categoria{autoCat && categoryId ? <span className="ml-2 text-xs font-normal text-brand">sugerida</span> : null}</span>
            <button type="button" onClick={() => setAll((v) => !v)} className="flex items-center gap-1 text-ink-2">
              {all ? "Menos" : "Todas"} <ChevronDown className={cn("size-4 transition", all && "rotate-180")} />
            </button>
          </div>
          {!all ? (
            <div className="grid grid-cols-4 gap-2">
              {quick.map((c) => (
                <CatButton key={c.id} c={c} active={categoryId === c.id} onClick={() => { setCategoryId(c.id); setAutoCat(false); }} />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="relative block">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <input value={catQuery} onChange={(e) => setCatQuery(e.target.value)} placeholder="Procurar categoria" aria-label="Procurar categoria" className="h-10 w-full rounded-xl bg-surface-2 pl-9 pr-3 text-sm outline-none" />
              </label>
              <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto">
                {filtered.map((c) => <CatButton key={c.id} c={c} active={categoryId === c.id} onClick={() => { setCategoryId(c.id); setAutoCat(false); setAll(false); setCatQuery(""); }} />)}
              </div>
            </div>
          )}
        </div>

        {/* Data */}
        <div className="flex items-center gap-2">
          {[["Hoje", today()], ["Ontem", yesterday()]].map(([l, d]) => (
            <button key={l} type="button" onClick={() => setDate(d)} className={cn("h-10 rounded-full px-4 text-sm", date === d ? "bg-ink text-white" : "bg-surface-2 text-ink-2")}>{l}</button>
          ))}
          <input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Data"
            className={cn("h-10 flex-1 rounded-full px-4 text-sm outline-none", date !== today() && date !== yesterday() ? "bg-ink text-white" : "bg-surface-2 text-ink-2")} />
        </div>

        {/* Fatura */}
        {!tx && (
          <div className="flex items-center gap-2">
            <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-sm text-ink-2 hover:bg-surface-2">
              <Camera className="size-4" /> Fotografar fatura
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} data-testid="camera-input" />
            </label>
            <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 text-sm text-ink-2 hover:bg-surface-2" aria-label="Anexar ficheiro">
              <Paperclip className="size-4" />
              <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} data-testid="file-input" />
            </label>
          </div>
        )}
        {file && (
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-2">
            {preview ? <img src={preview} alt="Fatura" className="size-14 rounded-xl object-cover" /> : <div className="grid size-14 place-items-center rounded-xl bg-surface text-xs">PDF</div>}
            <div className="min-w-0 flex-1 text-sm"><p className="truncate">{file.name}</p><p className="text-ink-3">{Math.round(file.size / 1024)} KB</p></div>
            <button type="button" onClick={() => { setFile(null); setPreview(null); }} aria-label="Remover fatura" className="grid size-9 place-items-center rounded-full hover:bg-surface"><X className="size-4" /></button>
          </div>
        )}

        {/* Nota */}
        {showNotes || readOnly ? (
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nota" rows={2} aria-label="Nota" className="w-full rounded-2xl border border-border bg-surface px-4 py-3 outline-none focus:border-brand" />
        ) : (
          <button type="button" onClick={() => setShowNotes(true)} className="text-sm text-ink-2">+ Adicionar nota</button>
        )}
      </fieldset>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-negative">{error}</p>}
      {readOnly && <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">Registado pela outra pessoa — só leitura.</p>}

      {!readOnly && (
        <div className="flex gap-2">
          {tx ? (
            <button type="button" onClick={remove} disabled={pending} aria-label="Apagar movimento" className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-negative"><Trash2 className="size-5" /></button>
          ) : (
            <button type="button" onClick={() => save(true)} disabled={pending} className="h-14 rounded-2xl bg-surface-2 px-4 text-sm font-medium">Guardar e outra</button>
          )}
          <button type="submit" disabled={pending} className="h-14 flex-1 rounded-2xl bg-brand text-base font-semibold text-white shadow-sm transition active:scale-[.98] disabled:opacity-60">
            {pending ? "A guardar…" : "Guardar"}
          </button>
        </div>
      )}
    </form>
  );
}

function CatButton({ c, active, onClick }: { c: Cat; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={c.parentName ? `${c.parentName} › ${c.name}` : c.name}
      className={cn("flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] leading-tight transition active:scale-95", active ? "bg-brand text-white shadow-sm" : "bg-surface-2 text-ink-2")}>
      <span className="text-2xl" aria-hidden>{c.emoji}</span>
      <span className="line-clamp-2 text-center">{c.name}</span>
    </button>
  );
}
