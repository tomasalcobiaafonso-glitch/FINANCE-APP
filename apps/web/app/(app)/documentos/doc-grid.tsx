"use client";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Camera, Download, FileText, Search, Trash2, Upload } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toast";
import { useQuickAdd } from "@/components/quick-add";
import { deleteDocument, uploadDocument } from "@/lib/quick-actions";
import { shrinkImage } from "@/lib/image";
import { cn, fmtEUR } from "@/lib/utils";

export interface Doc {
  id: string; type: string; fileName: string; mimeType: string; sizeBytes: number; merchantName: string | null; docDate: string | null; createdAt: string;
  totalAmount: number | null; note: string | null; owner: string; mine: boolean; tx: { id: string; amount: number; category: string | null }[];
}

const TYPES: Record<string, string> = { RECEIPT: "Talão", INVOICE: "Fatura", WARRANTY: "Garantia", CONTRACT: "Contrato", PHOTO: "Foto", PDF: "PDF" };
const fileUrl = (id: string) => `/documentos/${id}/ver`;
const dateLabel = (d: Doc) => new Date(d.docDate ?? d.createdAt).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" });

export function DocGrid({ docs, q: q0, tipo }: { docs: Doc[]; q: string; tipo: string }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(q0);
  const [items, drop] = useOptimistic(docs, (xs: Doc[], id: string) => xs.filter((d) => d.id !== id));
  const [view, setView] = useState<Doc | null>(null);
  const [upload, setUpload] = useState<File | null>(null);
  const toast = useToast();

  const go = (patch: { q?: string; tipo?: string }) => {
    const p = new URLSearchParams(Object.entries({ q, tipo, ...patch }).filter(([, v]) => v) as [string, string][]);
    start(() => router.replace(`${path}?${p}`, { scroll: false }));
  };
  useEffect(() => {
    if (q === q0) return;
    const t = setTimeout(() => go({ q }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const remove = (d: Doc) => {
    if (!confirm("Apagar esta fatura? O ficheiro é apagado de vez.")) return;
    setView(null);
    start(async () => { drop(d.id); const r = await deleteDocument(d.id); toast(r.ok ? { text: "Fatura apagada" } : { text: r.error, tone: "error" }); });
  };

  return (
    <div className={cn("space-y-3", pending && "[&_[data-grid]]:opacity-60")}>
      <div className="grid grid-cols-2 gap-2">
        <FilePick capture onPick={setUpload} className="bg-brand text-white"><Camera className="size-5" /> Fotografar</FilePick>
        <FilePick onPick={setUpload} className="bg-surface"><Upload className="size-5" /> Ficheiro</FilePick>
      </div>
      <label className="relative block">
        <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Loja, nota…" aria-label="Pesquisar faturas" className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 outline-none focus:border-brand" />
      </label>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {[["", "Todas"], ["RECEIPT", "Talões"], ["INVOICE", "Faturas"], ["WARRANTY", "Garantias"], ["CONTRACT", "Contratos"]].map(([k, l]) => (
          <button key={k} onClick={() => go({ tipo: k })} aria-pressed={tipo === k} className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm", tipo === k ? "border-ink bg-ink text-bg" : "border-border bg-surface text-ink-2")}>{l}</button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl bg-surface px-5 py-10 text-center text-sm text-ink-3">{q0 || tipo ? "Nada encontrado." : "Ainda não há faturas. Fotografe a primeira!"}</div>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-grid>
          {items.map((d) => (
            <li key={d.id}>
              <button onClick={() => setView(d)} className="block w-full overflow-hidden rounded-2xl bg-surface text-left active:scale-[0.98]" data-testid="doc-card">
                <div className="grid aspect-[4/3] place-items-center overflow-hidden bg-surface-2">
                  {d.mimeType.startsWith("image/") && d.mimeType !== "image/heic"
                    ? <img src={fileUrl(d.id)} alt="" loading="lazy" className="size-full object-cover" />
                    : <FileText className="size-10 text-ink-3" />}
                </div>
                <div className="p-2.5">
                  <p className="truncate text-sm font-medium">{d.merchantName ?? TYPES[d.type] ?? "Documento"}</p>
                  <p className="flex justify-between text-xs text-ink-3"><span>{dateLabel(d)}</span>{d.totalAmount != null && <span className="tabular">{fmtEUR(d.totalAmount)}</span>}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={!!view} onClose={() => setView(null)} title={view?.merchantName ?? "Fatura"}>
        {view && <Viewer d={view} onDelete={() => remove(view)} />}
      </Sheet>
      <Sheet open={!!upload} onClose={() => setUpload(null)} title="Guardar fatura">
        {upload && <UploadForm file={upload} onDone={() => setUpload(null)} />}
      </Sheet>
    </div>
  );
}

function FilePick({ capture, onPick, className, children }: { capture?: boolean; onPick: (f: File) => void; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button onClick={() => ref.current?.click()} className={cn("flex h-12 items-center justify-center gap-2 rounded-2xl font-medium active:scale-95", className)}>{children}</button>
      <input ref={ref} type="file" hidden accept={capture ? "image/*" : "image/*,application/pdf"} {...(capture ? { capture: "environment" } : {})}
        data-testid={capture ? "doc-camera-input" : "doc-file-input"} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }} />
    </>
  );
}

function Viewer({ d, onDelete }: { d: Doc; onDelete: () => void }) {
  const { open } = useQuickAdd();
  const isImg = d.mimeType.startsWith("image/") && d.mimeType !== "image/heic";
  return (
    <div className="space-y-4">
      {isImg ? (
        <a href={fileUrl(d.id)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-surface-2">
          <img src={fileUrl(d.id)} alt={`Fatura ${d.merchantName ?? ""}`} className="max-h-[55dvh] w-full object-contain" />
        </a>
      ) : (
        <a href={fileUrl(d.id)} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-surface-2 p-4">
          <FileText className="size-8 text-ink-3" /><span className="min-w-0 flex-1 truncate">{d.fileName}</span><span className="text-sm text-brand">Abrir</span>
        </a>
      )}
      <dl className="grid grid-cols-2 gap-y-2 text-sm">
        <dt className="text-ink-3">Tipo</dt><dd>{TYPES[d.type] ?? d.type}</dd>
        <dt className="text-ink-3">Data</dt><dd>{dateLabel(d)}</dd>
        {d.totalAmount != null && <><dt className="text-ink-3">Total</dt><dd className="tabular">{fmtEUR(d.totalAmount)}</dd></>}
        <dt className="text-ink-3">Guardada por</dt><dd>{d.owner}</dd>
        {d.note && <><dt className="text-ink-3">Nota</dt><dd>{d.note}</dd></>}
        {d.tx.length > 0 && <><dt className="text-ink-3">Movimento</dt><dd>{d.tx.map((t) => `${t.category ?? "—"} · ${fmtEUR(t.amount)}`).join(", ")}</dd></>}
      </dl>
      <div className="flex gap-2">
        {d.mine && <button onClick={onDelete} aria-label="Apagar fatura" className="grid size-12 place-items-center rounded-full bg-surface-2 text-negative"><Trash2 className="size-5" /></button>}
        <a href={`${fileUrl(d.id)}?download`} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-surface-2 font-medium"><Download className="size-4" /> Descarregar</a>
        {d.tx.length === 0 && (
          <button onClick={() => open()} className="h-12 flex-1 rounded-full bg-brand px-3 text-sm font-medium text-white">Registar despesa</button>
        )}
      </div>
    </div>
  );
}

function UploadForm({ file, onDone }: { file: File; onDone: () => void }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [preview] = useState(() => (file.type.startsWith("image/") ? URL.createObjectURL(file) : null));
  const [type, setType] = useState("RECEIPT");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      fd.set("file", file.type.startsWith("image/") ? await shrinkImage(file) : file);
      fd.set("type", type);
      const r = await uploadDocument(fd);
      if (!r.ok) { setError(r.error); return; }
      toast({ text: r.data.duplicate ? "Esta fatura já estava guardada" : "Fatura guardada 📎" });
      onDone();
    });
  };
  const input = "h-11 w-full rounded-xl bg-surface-2 px-3 outline-none";
  return (
    <form onSubmit={submit} className="space-y-3">
      {preview ? <img src={preview} alt="Pré-visualização" className="max-h-56 w-full rounded-2xl bg-surface-2 object-contain" />
        : <p className="flex items-center gap-2 rounded-2xl bg-surface-2 p-3 text-sm"><FileText className="size-5" /> {file.name}</p>}
      <div className="flex gap-1.5 overflow-x-auto">
        {Object.entries(TYPES).slice(0, 4).map(([k, l]) => (
          <button type="button" key={k} onClick={() => setType(k)} aria-pressed={type === k} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm", type === k ? "bg-ink text-bg" : "bg-surface-2")}>{l}</button>
        ))}
      </div>
      <input name="merchantName" placeholder="Loja (opcional)" aria-label="Loja" className={input} />
      <div className="grid grid-cols-2 gap-2">
        <input name="totalAmount" inputMode="decimal" placeholder="Total € (opcional)" aria-label="Total" className={input} />
        <input name="docDate" type="date" aria-label="Data" defaultValue={new Date().toISOString().slice(0, 10)} className={input} />
      </div>
      <input name="note" placeholder="Nota (ex.: garantia da máquina)" aria-label="Nota" className={input} />
      {error && <p className="text-sm text-negative" role="alert">{error}</p>}
      <button disabled={pending} className="h-12 w-full rounded-full bg-brand font-medium text-white disabled:opacity-50">{pending ? "A guardar…" : "Guardar"}</button>
    </form>
  );
}
