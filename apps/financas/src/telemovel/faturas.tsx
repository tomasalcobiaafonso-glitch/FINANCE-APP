import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, FileText } from "lucide-react";
import { Sheet } from "@/comum/sheet";
import { dataCurta, descarregar, eurC } from "@/comum/util";
import { categoriaDe, useEstado } from "./estado";
import { Miniatura, useRegisto } from "./registo";
import * as bd from "./db";

/** Mostra uma fatura guardada: imagem em grande, PDF com botão para abrir no leitor do Android. */
export function VerFatura({ id, onFechar }: { id: string | null; onFechar: () => void }) {
  const [f, setF] = useState<{ url: string; meta: bd.FaturaLocal } | null>(null);
  useEffect(() => {
    if (!id) return setF(null);
    let url: string | null = null;
    void bd.obterFatura(id).then((meta) => { if (meta) setF({ url: (url = URL.createObjectURL(meta.blob)), meta }); });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id]);
  const imagem = f && f.meta.tipo.startsWith("image/") && f.meta.tipo !== "image/heic";
  return (
    <Sheet open={!!id} onClose={onFechar} title={f?.meta.nomeOriginal ?? "Fatura"}>
      {f ? (
        <div className="space-y-3">
          {imagem ? <img src={f.url} alt={f.meta.nomeOriginal} className="max-h-[60vh] w-full rounded-xl bg-surface-2 object-contain" />
            : <div className="grid h-40 place-items-center rounded-xl bg-surface-2"><FileText className="size-10 text-ink-3" /></div>}
          <p className="text-xs text-ink-3">{(f.meta.tamanho / 1024).toFixed(0)} KB · guardada a {dataCurta(f.meta.criadaEm.slice(0, 10))}{f.meta.exportadaEm ? " · já exportada" : " · ainda não exportada"}</p>
          <div className="grid grid-cols-2 gap-2">
            <a href={f.url} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-xl bg-surface-2 text-sm font-medium"><ExternalLink className="size-4" /> Abrir</a>
            <button onClick={() => descarregar(f.meta.blob, f.meta.nomeOriginal)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-surface-2 text-sm font-medium"><Download className="size-4" /> Descarregar</button>
          </div>
        </div>
      ) : <div className="h-40" />}
    </Sheet>
  );
}

export function EcraFaturas() {
  const { movimentos, faturas, porCodigo } = useEstado();
  const { abrir } = useRegisto();
  const [ver, setVer] = useState<string | null>(null);
  const lista = useMemo(() => movimentos.filter((m) => m.faturas.length).flatMap((m) => m.faturas.filter((id) => faturas.has(id)).map((id) => ({ id, m }))), [movimentos, faturas]);
  const porExportar = [...faturas.values()].filter((f) => !f.exportadaEm).length;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="sobre-fundo text-2xl font-semibold">Faturas</h1>
        <p className="text-sm text-ink-3">{lista.length ? `${lista.length} guardada${lista.length > 1 ? "s" : ""} neste telemóvel${porExportar ? ` · ${porExportar} por exportar` : ""}` : "Ainda não há faturas"}</p>
      </header>
      {lista.length === 0 ? (
        <div className="rounded-2xl bg-surface px-5 py-10 text-center text-sm text-ink-3">Ao registar uma despesa, toque em <b>Fotografar</b> ou <b>Anexar</b> para guardar uma cópia da fatura.</div>
      ) : (
        <ul className="grid grid-cols-3 gap-3">
          {lista.map(({ id, m }) => {
            const cat = categoriaDe(porCodigo, m);
            return (
              <li key={id} className="space-y-1" data-testid="fatura">
                <Miniatura id={id} nome={faturas.get(id)!.nomeOriginal} onAbrir={() => setVer(id)} />
                <button onClick={() => abrir(m)} className="block w-full truncate text-left text-xs">
                  <span className="font-medium">{m.loja ?? cat.nome}</span>
                  <span className="block text-ink-3">{eurC(m.valorCentimos)} · {dataCurta(m.data)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <VerFatura id={ver} onFechar={() => setVer(null)} />
    </div>
  );
}
