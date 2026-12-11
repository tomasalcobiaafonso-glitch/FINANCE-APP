import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { FileArchive, TriangleAlert, Upload } from "lucide-react";
import { ErroFormato, lerExportacao } from "@fc/formato";
import { Sheet } from "@/comum/sheet";
import { useToast } from "@/comum/toast";
import { dataCurta } from "@/comum/util";
import { useEstado } from "./estado";
import * as bd from "./db";

/** Um ficheiro (ou ficheiros soltos de uma pasta) à espera de ser lido. */
interface Entrada { nome: string; ler: () => Promise<Uint8Array | Map<string, Uint8Array>> }

const Ctx = createContext<{ escolherFicheiro: () => void; escolherPasta: () => void }>({ escolherFicheiro: () => {}, escolherPasta: () => {} });
export const useImportar = () => useContext(Ctx);

const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer());

/**
 * Agrupa ficheiros soltos (com caminho relativo) em entradas: cada .zip é uma; cada pasta com um
 * manifesto.json é outra (a pasta descomprimida). O resto é ignorado e nem chega a ser lido.
 */
function agrupar(ficheiros: { caminho: string; file: File }[]): Entrada[] {
  const out: Entrada[] = [];
  const pastas = ficheiros.filter((f) => /(^|\/)manifesto\.json$/.test(f.caminho)).map((f) => f.caminho.slice(0, -"manifesto.json".length));
  for (const f of ficheiros) {
    if (f.caminho.toLowerCase().endsWith(".zip") && !pastas.some((p) => p && f.caminho.startsWith(p))) out.push({ nome: f.file.name, ler: () => bytes(f.file) });
  }
  for (const p of pastas) {
    const dentro = ficheiros.filter((f) => f.caminho.startsWith(p) && !f.caminho.slice(p.length).includes("../"));
    out.push({
      nome: p.replace(/\/$/, "").split("/").pop() || "pasta",
      ler: async () => new Map(await Promise.all(dentro.map(async (f) => [f.caminho.slice(p.length), await bytes(f.file)] as [string, Uint8Array]))),
    });
  }
  return out;
}

/** Lê o que foi largado na janela, incluindo pastas inteiras. */
async function lerLargados(dt: DataTransfer) {
  const ficheiros: { caminho: string; file: File }[] = [];
  const visitar = async (e: FileSystemEntry, caminho: string): Promise<void> => {
    if (e.isFile) {
      ficheiros.push({ caminho: caminho + e.name, file: await new Promise<File>((ok, ko) => (e as FileSystemFileEntry).file(ok, ko)) });
    } else if (e.isDirectory) {
      const leitor = (e as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const lote = await new Promise<FileSystemEntry[]>((ok, ko) => leitor.readEntries(ok, ko));
        if (!lote.length) break;
        for (const x of lote) await visitar(x, `${caminho}${e.name}/`);
      }
    }
  };
  const entradas = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (entradas.length) for (const e of entradas) await visitar(e, "");
  else for (const f of dt.files) ficheiros.push({ caminho: f.name, file: f });
  return ficheiros;
}

export function ImportarProvider({ children, onImportado }: { children: React.ReactNode; onImportado: (pessoaId: string) => void }) {
  const { recarregar } = useEstado();
  const toast = useToast();
  const inputFicheiro = useRef<HTMLInputElement>(null);
  const inputPasta = useRef<HTMLInputElement>(null);
  const [fila, setFila] = useState<Entrada[]>([]);
  const [analise, setAnalise] = useState<{ nome: string; a: bd.Analise } | null>(null);
  const [erro, setErro] = useState<{ nome: string; msg: string; detalhes: string[] } | null>(null);
  const [aLer, setALer] = useState(false);
  const [arrastar, setArrastar] = useState(false);

  const juntar = useCallback((es: Entrada[]) => {
    if (!es.length) { setErro({ nome: "", msg: "Não encontrei nenhum ficheiro .zip exportado pelo telemóvel, nem uma pasta com manifesto.json.", detalhes: [] }); return; }
    setFila((f) => [...f, ...es]);
  }, []);

  // Processa a fila, um ficheiro de cada vez
  useEffect(() => {
    if (analise || erro || aLer || !fila.length) return;
    const [e] = fila;
    setALer(true);
    void (async () => {
      try {
        const exp = await lerExportacao(await e!.ler());
        setAnalise({ nome: e!.nome, a: await bd.analisar(exp) });
      } catch (x) {
        setErro({ nome: e!.nome, msg: (x as Error).message || "Não foi possível ler o ficheiro.", detalhes: x instanceof ErroFormato ? x.detalhes : [] });
      } finally {
        setFila((f) => f.slice(1));
        setALer(false);
      }
    })();
  }, [fila, analise, erro, aLer]);

  // Largar ficheiros em qualquer sítio da janela
  useEffect(() => {
    let profundidade = 0;
    const temFicheiros = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const entrar = (e: DragEvent) => { if (!temFicheiros(e)) return; e.preventDefault(); profundidade++; setArrastar(true); };
    const sair = (e: DragEvent) => { if (!temFicheiros(e)) return; if (--profundidade <= 0) { profundidade = 0; setArrastar(false); } };
    const sobre = (e: DragEvent) => { if (temFicheiros(e)) e.preventDefault(); };
    const largar = async (e: DragEvent) => {
      if (!temFicheiros(e)) return;
      e.preventDefault(); profundidade = 0; setArrastar(false);
      juntar(agrupar(await lerLargados(e.dataTransfer!)));
    };
    window.addEventListener("dragenter", entrar); window.addEventListener("dragleave", sair);
    window.addEventListener("dragover", sobre); window.addEventListener("drop", largar);
    return () => { window.removeEventListener("dragenter", entrar); window.removeEventListener("dragleave", sair); window.removeEventListener("dragover", sobre); window.removeEventListener("drop", largar); };
  }, [juntar]);

  const confirmar = async () => {
    if (!analise) return;
    const p = await bd.aplicar(analise.a.exportacao, analise.nome);
    await recarregar();
    setAnalise(null);
    toast({ text: `Dados de ${bd.nomeDe(p)} atualizados` });
    onImportado(p.id);
  };

  const r = analise?.a.resumo;
  return (
    <Ctx.Provider value={{ escolherFicheiro: () => inputFicheiro.current?.click(), escolherPasta: () => inputPasta.current?.click() }}>
      {children}
      <input ref={inputFicheiro} type="file" accept=".zip,application/zip" multiple hidden data-testid="importar-ficheiro"
        onChange={(e) => { juntar(agrupar([...(e.target.files ?? [])].map((file) => ({ caminho: file.name, file })))); e.target.value = ""; }} />
      <input ref={inputPasta} type="file" hidden data-testid="importar-pasta" {...{ webkitdirectory: "" }}
        onChange={(e) => { juntar(agrupar([...(e.target.files ?? [])].map((file) => ({ caminho: file.webkitRelativePath || file.name, file })))); e.target.value = ""; }} />

      {arrastar && (
        <div className="pointer-events-none fixed inset-0 z-[70] grid place-items-center bg-brand/10 p-8 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-brand bg-surface px-16 py-12 text-center shadow-xl">
            <Upload className="size-10 text-brand" />
            <p className="text-lg font-semibold">Largue aqui o ficheiro do telemóvel</p>
            <p className="text-sm text-ink-3">O .zip tal como veio no email, ou a pasta descomprimida</p>
          </div>
        </div>
      )}
      {aLer && <div role="status" className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-bg">A verificar o ficheiro…</div>}

      <Sheet open={!!analise} onClose={() => setAnalise(null)} title={analise?.a.pessoaNova ? "Nova pessoa" : `Atualizar dados de ${analise?.a.nome ?? ""}`}>
        {analise && r && (
          <div className="space-y-4 text-sm" data-testid="confirmar-importacao">
            <p className="flex items-center gap-2 text-ink-3"><FileArchive className="size-4" /> {analise.nome} · exportado a {dataCurta(analise.a.exportacao.manifesto.exportadoEm.slice(0, 10))}</p>
            {analise.a.pessoaNova && <p>É a primeira vez que importa dados de <b>{analise.a.nome}</b>. Vai ser criado um separador para {analise.a.nome} e o separador <b>Juntos</b> passa a incluí-los.</p>}
            <dl className="grid grid-cols-4 gap-2 text-center">
              {([["Novos", r.novos], ["Alterados", r.alterados], ["Apagados", r.apagados], ["Faturas novas", analise.a.faturasNovas]] as const).map(([n, v]) => (
                <div key={n} className="rounded-xl bg-surface-2 py-3"><dd className="tabular text-xl font-semibold">{v}</dd><dt className="text-xs text-ink-3">{n}</dt></div>
              ))}
            </dl>
            <p className="text-ink-3">{r.total} movimentos no ficheiro{r.iguais ? ` (${r.iguais} sem alterações)` : ""}.</p>
            {analise.a.maisAntigo && <Aviso>Este ficheiro é <b>mais antigo</b> do que o último que importou de {analise.a.nome}. Se continuar, os movimentos mais recentes desaparecem do PC.</Aviso>}
            {r.apagados > 0 && !analise.a.maisAntigo && <Aviso>{r.apagados} movimento{r.apagados > 1 ? "s foram apagados" : " foi apagado"} no telemóvel e vai{r.apagados > 1 ? "ão" : ""} sair do PC.</Aviso>}
            {analise.a.faturasEmFalta > 0 && <Aviso>Faltam {analise.a.faturasEmFalta} fatura{analise.a.faturasEmFalta > 1 ? "s" : ""} (não vieram no ficheiro e não estão neste PC). No telemóvel, em Exportar, ligue <b>Incluir todas as faturas</b> e exporte de novo.</Aviso>}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button onClick={() => setAnalise(null)} className="h-11 rounded-xl bg-surface-2 font-medium">Cancelar</button>
              <button onClick={confirmar} className="h-11 rounded-xl bg-brand font-semibold text-on-brand">{analise.a.pessoaNova ? "Adicionar" : "Atualizar"}</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!erro} onClose={() => setErro(null)} title="Não foi possível importar">
        {erro && (
          <div className="space-y-3 text-sm" role="alert">
            {erro.nome && <p className="flex items-center gap-2 text-ink-3"><FileArchive className="size-4" /> {erro.nome}</p>}
            <p className="text-negative">{erro.msg}</p>
            {erro.detalhes.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-ink-3">{erro.detalhes.slice(0, 8).map((d) => <li key={d}>{d}</li>)}</ul>}
            <p className="text-ink-3">Nada foi alterado no PC. Experimente exportar de novo no telemóvel.</p>
            <button onClick={() => setErro(null)} className="h-11 w-full rounded-xl bg-surface-2 font-medium">Fechar</button>
          </div>
        )}
      </Sheet>
    </Ctx.Provider>
  );
}

const Aviso = ({ children }: { children: React.ReactNode }) => (
  <p className="flex gap-2 rounded-xl bg-warning/10 px-3 py-2 text-warning"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span>{children}</span></p>
);
