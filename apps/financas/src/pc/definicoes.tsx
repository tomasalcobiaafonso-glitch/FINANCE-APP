import { useRef, useState } from "react";
import { Database, Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { useToast } from "@/comum/toast";
import { cn, dataCurta, descarregar } from "@/comum/util";
import { useEstado } from "./estado";
import * as bd from "./db";
import { Cartao } from "./resumo";

const CORES = [1, 2, 3];

export function Definicoes() {
  const { pessoas, movimentos, faturas, categorias, ajustes, recarregar } = useEstado();
  const toast = useToast();
  const inputBackup = useRef<HTMLInputElement>(null);
  const [mostrarEscondidas, setMostrarEscondidas] = useState(true);
  const [confirmarTudo, setConfirmarTudo] = useState("");
  const [erroBackup, setErroBackup] = useState<string | null>(null);
  const ajustadas = new Set(ajustes.map((a) => a.codigo));

  const mudarCategoria = async (codigo: string, mudar: Partial<bd.AjusteCategoria>) => {
    const atual = ajustes.find((a) => a.codigo === codigo) ?? { codigo };
    await bd.guardarAjuste({ ...atual, ...mudar });
    await recarregar();
  };

  return (
    <div className="max-w-3xl space-y-5">
      <Cartao titulo="Pessoas">
        {pessoas.length ? (
          <ul className="divide-y divide-border">
            {pessoas.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3 text-sm" data-testid="pessoa">
                <input defaultValue={bd.nomeDe(p)} key={bd.nomeDe(p)} maxLength={60} aria-label={`Nome de ${bd.nomeDe(p)}`} className="h-9 w-44 rounded-lg border border-border bg-bg px-2 font-medium"
                  onBlur={async (e) => { const v = e.target.value.trim(); if (v !== bd.nomeDe(p)) { await bd.atualizarPessoa(p.id, { alcunha: v && v !== p.nome ? v : null }); await recarregar(); } }} />
                <div className="flex gap-1" role="radiogroup" aria-label={`Cor de ${bd.nomeDe(p)}`}>
                  {CORES.map((c) => (
                    <button key={c} role="radio" aria-checked={p.cor === c} aria-label={`Cor ${c}`} onClick={async () => { await bd.atualizarPessoa(p.id, { cor: c }); await recarregar(); }}
                      className={cn("size-6 rounded-full ring-offset-2 ring-offset-surface", p.cor === c && "ring-2 ring-ink")} style={{ background: `var(--color-series-${c})` }} />
                  ))}
                </div>
                <span className="text-xs text-ink-3">Telemóvel: {p.nome} · exportado a {dataCurta(p.exportadoEm.slice(0, 10))} · {movimentos.filter((m) => m.pessoaId === p.id).length} movimentos</span>
                <button onClick={async () => {
                  if (!confirm(`Apagar do PC todos os dados de ${bd.nomeDe(p)}? (No telemóvel não muda nada; pode importar de novo.)`)) return;
                  await bd.apagarPessoa(p.id); await recarregar(); toast({ text: `Dados de ${bd.nomeDe(p)} apagados do PC` });
                }} className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-negative hover:bg-negative/10"><Trash2 className="size-3.5" /> Apagar do PC</button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-3">Ainda não importou dados de nenhum telemóvel.</p>}
      </Cartao>

      <Cartao titulo="Categorias" acao={<label className="flex items-center gap-2 text-xs text-ink-2"><input type="checkbox" checked={mostrarEscondidas} onChange={(e) => setMostrarEscondidas(e.target.checked)} /> Mostrar escondidas</label>}>
        <p className="mb-3 text-xs text-ink-3">Mudar o nome ou o ícone aqui só afeta o PC. Esconder tira a categoria das listas (os movimentos continuam a contar).</p>
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {categorias.filter((c) => mostrarEscondidas || !c.escondida).map((c) => (
            <li key={c.codigo} className={cn("flex items-center gap-2 border-b border-border py-1.5", c.escondida && "opacity-50")}>
              <input defaultValue={c.emoji} key={`e${c.emoji}`} maxLength={4} aria-label={`Ícone de ${c.nome}`} className="h-8 w-10 rounded-lg bg-transparent text-center text-lg hover:bg-surface-2 focus:bg-surface-2"
                onBlur={(e) => e.target.value.trim() && e.target.value !== c.emoji && mudarCategoria(c.codigo, { emoji: e.target.value.trim() })} />
              <input defaultValue={c.nome} key={`n${c.nome}`} maxLength={60} aria-label={`Nome de ${c.nome}`} className="h-8 min-w-0 flex-1 rounded-lg bg-transparent px-1.5 text-sm hover:bg-surface-2 focus:bg-surface-2"
                onBlur={(e) => e.target.value.trim() && e.target.value !== c.nome && mudarCategoria(c.codigo, { nome: e.target.value.trim() })} />
              <span className="text-[10px] uppercase text-ink-3">{c.tipo === "receita" ? "receita" : c.grupoNome}</span>
              <button onClick={() => mudarCategoria(c.codigo, { escondida: !c.escondida })} className="w-16 text-xs text-ink-2 hover:text-ink">{c.escondida ? "Mostrar" : "Esconder"}</button>
              {ajustadas.has(c.codigo) && <button onClick={async () => { await bd.guardarAjuste({ codigo: c.codigo }); await recarregar(); }} aria-label={`Repor ${c.nome}`} title="Repor original" className="text-ink-3 hover:text-ink"><RotateCcw className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao titulo="Cópia de segurança do PC">
        <p className="mb-3 text-sm text-ink-3">Os dados do PC ficam só neste browser. Faça uma cópia de vez em quando (p.ex. para o Google Drive) — inclui orçamentos, objetivos, personalizações e faturas.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={async () => { const b = await bd.criarBackup(); descarregar(new Blob([b.zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }), b.nome); }}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand"><Download className="size-4" /> Criar cópia ({faturas.length} faturas)</button>
          <button onClick={() => inputBackup.current?.click()} className="flex h-10 items-center gap-1.5 rounded-xl bg-surface-2 px-4 text-sm font-medium"><Upload className="size-4" /> Restaurar cópia</button>
          <input ref={inputBackup} type="file" accept=".zip" hidden data-testid="restaurar-backup" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            setErroBackup(null);
            if (!confirm("Restaurar substitui TUDO o que está neste PC pelo conteúdo da cópia. Continuar?")) return;
            try { const r = await bd.restaurarBackup(new Uint8Array(await f.arrayBuffer())); await recarregar(); toast({ text: `Cópia restaurada: ${r.pessoas} pessoas, ${r.movimentos} movimentos` }); }
            catch (x) { setErroBackup((x as Error).message); }
          }} />
        </div>
        {erroBackup && <p role="alert" className="mt-3 rounded-xl bg-negative/10 px-3 py-2 text-sm text-negative">{erroBackup}</p>}
      </Cartao>

      <Cartao titulo={<span className="flex items-center gap-2 text-negative"><Database className="size-4" /> Apagar tudo deste PC</span>}>
        <p className="mb-3 text-sm text-ink-3">Apaga pessoas, movimentos, faturas, orçamentos e objetivos deste browser. Os telemóveis não são afetados. Escreva <b>APAGAR</b> para confirmar.</p>
        <div className="flex gap-2">
          <input value={confirmarTudo} onChange={(e) => setConfirmarTudo(e.target.value)} aria-label="Confirmação" className="h-10 w-40 rounded-xl border border-border bg-bg px-3 text-sm" />
          <button disabled={confirmarTudo !== "APAGAR"} onClick={async () => { await bd.apagarTudo(); await recarregar(); setConfirmarTudo(""); toast({ text: "Tudo apagado deste PC" }); }}
            className="h-10 rounded-xl bg-negative px-4 text-sm font-semibold text-white disabled:opacity-40">Apagar tudo</button>
        </div>
      </Cartao>
    </div>
  );
}
