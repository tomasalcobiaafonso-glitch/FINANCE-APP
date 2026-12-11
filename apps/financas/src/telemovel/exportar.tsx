import { useRef, useState } from "react";
import { Check, Download, FileUp, Mail, Send, TriangleAlert } from "lucide-react";
import { ErroFormato, lerExportacao, type Exportacao } from "@fc/formato";
import { Sheet } from "@/comum/sheet";
import { useToast } from "@/comum/toast";
import { cn, dataCurta, descarregar } from "@/comum/util";
import { useEstado } from "./estado";
import * as bd from "./db";

export const diasDesde = (iso?: string) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 864e5) : Infinity);

export function EcraExportar() {
  const { movimentos, faturas, ultimaExportacao, recarregar } = useEstado();
  const toast = useToast();
  const [todas, setTodas] = useState(false);
  const [aExportar, setAExportar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const porExportar = [...faturas.values()].filter((f) => !f.exportadaEm).length;
  const dias = diasDesde(ultimaExportacao?.em);

  const exportar = async (forcarDescarga = false) => {
    setErro(null);
    setAExportar(true);
    try {
      const r = await bd.exportar(todas);
      const ficheiro = new File([r.zip as Uint8Array<ArrayBuffer>], r.nomeFicheiro, { type: "application/zip" });
      let ok = false;
      if (!forcarDescarga && navigator.canShare?.({ files: [ficheiro] })) {
        try {
          await navigator.share({ files: [ficheiro], title: r.nomeFicheiro, text: "Dados das Finanças para o PC" });
          ok = true;
        } catch (e) {
          if ((e as Error).name === "AbortError") return; // cancelou a partilha: nada foi enviado
          throw e;
        }
      } else {
        descarregar(ficheiro, r.nomeFicheiro);
        ok = true;
      }
      if (ok) {
        await bd.marcarExportado(r);
        await recarregar();
        toast({ text: forcarDescarga || !navigator.canShare ? "Ficheiro guardado nas Transferências" : "Ficheiro enviado" });
      }
    } catch (e) {
      setErro((e as Error).message || "Não foi possível exportar.");
    } finally {
      setAExportar(false);
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="sobre-fundo text-2xl font-semibold">Exportar para o PC</h1>
        <p className="text-sm text-ink-3">Gera um ficheiro .zip com todos os movimentos e as faturas.</p>
      </header>

      <section className="rounded-2xl bg-surface p-4" data-testid="ultima-exportacao">
        {ultimaExportacao ? (
          <div className={cn("flex items-start gap-3", dias >= 7 && "text-warning")}>
            {dias >= 7 ? <TriangleAlert className="mt-0.5 size-5 shrink-0" /> : <Check className="mt-0.5 size-5 shrink-0 text-positive" />}
            <div className="text-sm">
              <p className="font-medium text-ink">Última exportação: {dias === 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`}</p>
              <p className="text-ink-3">{dataCurta(ultimaExportacao.em.slice(0, 10))} · {ultimaExportacao.movimentos} movimento{ultimaExportacao.movimentos === 1 ? "" : "s"} · {ultimaExportacao.faturasIncluidas} fatura{ultimaExportacao.faturasIncluidas === 1 ? "" : "s"}</p>
            </div>
          </div>
        ) : <p className="text-sm text-ink-2">Ainda não exportou nenhuma vez.</p>}
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
          <div><dt className="text-ink-3">Movimentos</dt><dd className="tabular text-lg font-semibold">{movimentos.length}</dd></div>
          <div><dt className="text-ink-3">Faturas novas</dt><dd className="tabular text-lg font-semibold">{todas ? faturas.size : porExportar}</dd></div>
        </dl>
      </section>

      <label className="flex items-start gap-3 rounded-2xl bg-surface p-4">
        <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} className="mt-1 size-5 accent-brand" />
        <span className="text-sm">
          <span className="font-medium">Incluir todas as faturas</span>
          <span className="block text-ink-3">Normalmente só seguem as faturas novas (o ficheiro fica pequeno). Ligue isto se mudou de PC ou se o PC disser que faltam faturas.</span>
        </span>
      </label>

      {erro && <p role="alert" className="rounded-xl bg-negative/10 px-4 py-3 text-sm text-negative">{erro}</p>}

      <div className="space-y-2">
        <button onClick={() => exportar()} disabled={aExportar || !movimentos.length}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-base font-semibold text-on-brand disabled:opacity-50">
          <Send className="size-5" /> {aExportar ? "A preparar…" : "Exportar e enviar"}
        </button>
        <button onClick={() => exportar(true)} disabled={aExportar || !movimentos.length}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-medium text-ink-2 disabled:opacity-50">
          <Download className="size-4" /> Guardar no telemóvel em vez de enviar
        </button>
      </div>

      <section className="rounded-2xl bg-surface p-4 text-sm">
        <h2 className="mb-2 flex items-center gap-2 font-medium"><Mail className="size-4" /> Como passar para o PC</h2>
        <ol className="list-decimal space-y-1 pl-5 text-ink-2">
          <li>Toque em <b>Exportar e enviar</b> e escolha o <b>Gmail</b>.</li>
          <li>Envie o email para si próprio(a).</li>
          <li>No PC, abra o email e arraste o .zip para a app das Finanças (não precisa de o abrir).</li>
        </ol>
      </section>

      <Restaurar />
    </div>
  );
}

/** Repor os dados a partir de um ficheiro exportado (telemóvel novo ou dados apagados). */
export function Restaurar({ compacto = false }: { compacto?: boolean }) {
  const { pessoa, movimentos, recarregar } = useEstado();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [lido, setLido] = useState<Exportacao | null>(null);
  const [erro, setErro] = useState<{ msg: string; detalhes: string[] } | null>(null);

  const escolher = async (f?: File) => {
    if (!f) return;
    setErro(null);
    try {
      setLido(await lerExportacao(new Uint8Array(await f.arrayBuffer())));
    } catch (e) {
      setErro({ msg: (e as Error).message, detalhes: e instanceof ErroFormato ? e.detalhes : [] });
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  const confirmar = async () => {
    if (!lido) return;
    const r = await bd.restaurar(lido);
    setLido(null);
    await recarregar();
    toast({ text: `Restaurados ${r.movimentos} movimentos e ${r.faturas} faturas${r.emFalta ? ` (${r.emFalta} faturas não vinham no ficheiro)` : ""}` });
  };

  return (
    <section className={cn(!compacto && "rounded-2xl bg-surface p-4 text-sm")}>
      {!compacto && <>
        <h2 className="mb-1 flex items-center gap-2 font-medium"><FileUp className="size-4" /> Restaurar de um ficheiro</h2>
        <p className="mb-3 text-ink-3">Telemóvel novo? Escolha o último .zip que exportou para recuperar tudo.</p>
      </>}
      <button onClick={() => input.current?.click()} className={cn("flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium", compacto ? "text-ink-2" : "bg-surface-2")}>
        <FileUp className="size-4" /> Restaurar de um ficheiro .zip
      </button>
      <input ref={input} type="file" accept=".zip,application/zip" className="hidden" data-testid="restaurar" onChange={(e) => escolher(e.target.files?.[0])} />
      {erro && (
        <div role="alert" className="mt-3 rounded-xl bg-negative/10 px-4 py-3 text-sm text-negative">
          <p>{erro.msg}</p>
          {erro.detalhes.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{erro.detalhes.slice(0, 5).map((d) => <li key={d}>{d}</li>)}</ul>}
        </div>
      )}
      <Sheet open={!!lido} onClose={() => setLido(null)} title="Restaurar dados?">
        {lido && (
          <div className="space-y-4 text-sm">
            <p>Ficheiro de <b>{lido.dados.pessoa.nome}</b>, exportado a {dataCurta(lido.manifesto.exportadoEm.slice(0, 10))}: {lido.dados.movimentos.length} movimentos e {lido.faturas.size} faturas.</p>
            {lido.faturas.size < lido.manifesto.faturas.length && <p className="text-warning">Este ficheiro só traz {lido.faturas.size} de {lido.manifesto.faturas.length} faturas. As restantes ficam em falta.</p>}
            {pessoa && movimentos.length > 0 && <p className="rounded-xl bg-warning/10 px-3 py-2 text-warning">Isto substitui os {movimentos.length} movimentos que estão agora neste telemóvel{pessoa.id !== lido.dados.pessoa.id ? ` (de ${pessoa.nome})` : ""}.</p>}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setLido(null)} className="h-12 rounded-xl bg-surface-2 font-medium">Cancelar</button>
              <button onClick={confirmar} className="h-12 rounded-xl bg-brand font-semibold text-on-brand">Restaurar</button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
