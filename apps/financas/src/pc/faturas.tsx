import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, FileText } from "lucide-react";
import { Sheet } from "@/comum/sheet";
import { cn, dataCurta, descarregar, eurC, mesDe, nomeMes } from "@/comum/util";
import { categoriaDe, corPessoa, useEstado } from "./estado";
import { JUNTOS, nomeDe, obterFatura, type FaturaPC } from "./db";
import { movimentosDa } from "./calc";
import { useNav } from "./nav";
import { Vazio } from "./resumo";

const ehImagem = (tipo: string) => tipo.startsWith("image/") && tipo !== "image/heic";

function useUrlFatura(id: string | null) {
  const [f, setF] = useState<{ url: string; f: FaturaPC } | null>(null);
  useEffect(() => {
    setF(null);
    if (!id) return;
    let url: string | null = null, vivo = true;
    void obterFatura(id).then((x) => { if (x && vivo) setF({ url: (url = URL.createObjectURL(x.blob)), f: x }); });
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return f;
}

export function VerFatura({ id, onFechar }: { id: string | null; onFechar: () => void }) {
  const { movimentos, porCodigo, pessoaPorId } = useEstado();
  const x = useUrlFatura(id);
  const m = id ? movimentos.find((mv) => mv.faturas.includes(id)) : undefined;
  const p = m && pessoaPorId.get(m.pessoaId);
  return (
    <Sheet open={!!id} onClose={onFechar} title={x?.f.nomeOriginal ?? "Fatura"} className="lg:max-w-3xl">
      {!x ? (
        <div className="space-y-2 py-8 text-center text-sm text-ink-3">
          {id && !movimentos.some((mv) => mv.faturas.includes(id)) ? null : "A abrir…"}
        </div>
      ) : (
        <div className="space-y-3">
          {m && <p className="text-sm text-ink-2">{p && <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: corPessoa(p) }} />}{p ? nomeDe(p) : ""} · {m.loja ?? categoriaDe(porCodigo, m).nome} · {eurC(m.valorCentimos)} · {dataCurta(m.data)}</p>}
          {ehImagem(x.f.tipo) ? <img src={x.url} alt={x.f.nomeOriginal} className="max-h-[70vh] w-full rounded-xl bg-surface-2 object-contain" />
            : x.f.tipo === "application/pdf" ? <iframe src={x.url} title={x.f.nomeOriginal} className="h-[70vh] w-full rounded-xl bg-surface-2" />
            : <div className="grid h-40 place-items-center rounded-xl bg-surface-2 text-sm text-ink-3">Pré-visualização indisponível (HEIC). Descarregue para abrir.</div>}
          <div className="flex gap-2">
            <a href={x.url} target="_blank" rel="noreferrer" className="flex h-10 items-center gap-2 rounded-xl bg-surface-2 px-4 text-sm font-medium"><ExternalLink className="size-4" /> Abrir noutro separador</a>
            <button onClick={() => descarregar(x.f.blob, x.f.nomeOriginal)} className="flex h-10 items-center gap-2 rounded-xl bg-surface-2 px-4 text-sm font-medium"><Download className="size-4" /> Descarregar</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function Miniatura({ id, nome }: { id: string; nome: string }) {
  const x = useUrlFatura(id);
  return x && ehImagem(x.f.tipo) ? <img src={x.url} alt={nome} loading="lazy" className="aspect-[3/4] w-full rounded-xl bg-surface-2 object-cover" />
    : <div className="grid aspect-[3/4] w-full place-items-center rounded-xl bg-surface-2"><FileText className="size-8 text-ink-3" /></div>;
}

export function Faturas() {
  const { movimentos, faturas, porCodigo, pessoaPorId } = useEstado();
  const { visao } = useNav();
  const [ver, setVer] = useState<string | null>(null);
  const [mes, setMes] = useState("");
  const existentes = useMemo(() => new Set(faturas.map((f) => f.id)), [faturas]);
  const todas = useMemo(() => movimentosDa(visao, movimentos).flatMap((m) => m.faturas.map((id) => ({ id, m, existe: existentes.has(id) }))), [visao, movimentos, existentes]);
  const meses = [...new Set(todas.map((x) => mesDe(x.m.data)))].sort().reverse();
  const lista = todas.filter((x) => !mes || mesDe(x.m.data) === mes);
  const emFalta = todas.filter((x) => !x.existe).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês" className="h-10 rounded-xl border border-border bg-surface px-3 text-sm">
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
        </select>
        <p className="text-sm text-ink-3">{lista.length} fatura{lista.length === 1 ? "" : "s"}</p>
      </div>
      {emFalta > 0 && <p className="rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">Faltam {emFalta} fatura{emFalta > 1 ? "s" : ""} neste PC. No telemóvel, em Exportar, ligue <b>Incluir todas as faturas</b> e importe de novo.</p>}
      {lista.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
          {lista.map(({ id, m, existe }) => {
            const p = pessoaPorId.get(m.pessoaId);
            return (
              <li key={id} data-testid="fatura">
                <button onClick={() => existe && setVer(id)} disabled={!existe} className={cn("block w-full text-left", !existe && "opacity-50")}>
                  {existe ? <Miniatura id={id} nome={m.loja ?? "fatura"} /> : <div className="grid aspect-[3/4] place-items-center rounded-xl border border-dashed border-border text-xs text-ink-3">Em falta</div>}
                  <p className="mt-1.5 truncate text-sm font-medium">{m.loja ?? categoriaDe(porCodigo, m).nome}</p>
                  <p className="flex items-center gap-1.5 text-xs text-ink-3">
                    {visao === JUNTOS && <span className="h-2 w-2 rounded-sm" style={{ background: corPessoa(p) }} />}
                    {eurC(m.valorCentimos)} · {dataCurta(m.data)}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <Vazio>Sem faturas{mes ? " neste mês" : ""}.</Vazio>}
      <VerFatura id={ver} onFechar={() => setVer(null)} />
    </div>
  );
}
