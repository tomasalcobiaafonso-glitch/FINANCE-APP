import { useEffect, useMemo, useState } from "react";
import { LogoLoja } from "@/comum/logo";
import { Emoji } from "@/comum/emoji";
import { Download, Paperclip, Search, X } from "lucide-react";
import { normalizeMerchant } from "@fc/domain";
import { cn, dataCurta, descarregar, eurC, mesDe, nomeMes, pesquisavel } from "@/comum/util";
import { categoriaDe, corPessoa, useEstado } from "./estado";
import { JUNTOS, nomeDe } from "./db";
import { movimentosDa } from "./calc";
import { useNav } from "./nav";
import { VerFatura } from "./faturas";

const POR_PAGINA = 200;

export function Movimentos() {
  const { movimentos, pessoas, pessoaPorId, porCodigo, categorias } = useEstado();
  const { visao, filtro } = useNav();
  const [procura, setProcura] = useState(filtro.loja ?? "");
  const [mes, setMes] = useState<string>(filtro.mes ?? "");
  const [tipo, setTipo] = useState<"" | "despesa" | "receita">("");
  const [categoria, setCategoria] = useState(filtro.categoria ?? "");
  const [dia, setDia] = useState(filtro.dia ?? "");
  const [pessoa, setPessoa] = useState("");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [fatura, setFatura] = useState<string | null>(null);
  useEffect(() => { setProcura(filtro.loja ?? ""); setMes(filtro.mes ?? ""); setCategoria(filtro.categoria ?? ""); setDia(filtro.dia ?? ""); }, [filtro]);

  const base = useMemo(() => movimentosDa(visao, movimentos), [visao, movimentos]);
  const meses = useMemo(() => [...new Set(base.map((m) => mesDe(m.data)))].sort().reverse(), [base]);
  const lista = useMemo(() => {
    const q = pesquisavel(procura.trim());
    const qLoja = filtro.loja && procura === filtro.loja ? normalizeMerchant(filtro.loja) : null;
    return base.filter((m) =>
      (!mes || mesDe(m.data) === mes) && (!dia || m.data === dia) && (!tipo || m.tipo === tipo) && (!categoria || m.categoria.codigo === categoria) && (!pessoa || m.pessoaId === pessoa) &&
      (!q || (qLoja ? m.loja !== null && normalizeMerchant(m.loja) === qLoja : pesquisavel(`${m.loja ?? ""} ${m.nota} ${categoriaDe(porCodigo, m).nome}`).includes(q))));
  }, [base, mes, dia, tipo, categoria, pessoa, procura, filtro.loja, porCodigo]);
  useEffect(() => setLimite(POR_PAGINA), [lista]);

  const despesas = lista.reduce((s, m) => s + (m.tipo === "despesa" ? m.valorCentimos : 0), 0);
  const receitas = lista.reduce((s, m) => s + (m.tipo === "receita" ? m.valorCentimos : 0), 0);
  const filtrado = !!(procura || mes || dia || tipo || categoria || pessoa);
  const csv = () => {
    // Igual ao movimentos.csv do telemóvel (Excel PT: ";" e vírgula decimal), com a coluna da pessoa
    const q = (x: string) => (/[";\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    const linhas = [["data", "pessoa", "tipo", "valor", "loja", "categoria", "nota", "faturas"].join(";")];
    for (const m of [...lista].reverse()) {
      const p = pessoaPorId.get(m.pessoaId);
      linhas.push([m.data, q(p ? nomeDe(p) : ""), m.tipo, (m.valorCentimos / 100).toFixed(2).replace(".", ","), q(m.loja ?? ""), q(categoriaDe(porCodigo, m).nome), q(m.nota), String(m.faturas.length)].join(";"));
    }
    const nome = visao === JUNTOS ? "juntos" : nomeDe(pessoaPorId.get(visao)!).toLowerCase();
    descarregar(new Blob(["\ufeff" + linhas.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }), `movimentos-${nome}${dia ? `-${dia}` : mes ? `-${mes}` : ""}.csv`);
  };
  const sel = "h-10 rounded-xl border border-border bg-surface px-3 text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input value={procura} onChange={(e) => setProcura(e.target.value)} placeholder="Procurar loja, nota, categoria…" aria-label="Procurar" className={cn(sel, "w-full pl-9")} />
        </label>
        <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês" className={sel}>
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
        </select>
        {dia && <button onClick={() => setDia("")} data-testid="filtro-dia" className="flex h-10 items-center gap-1.5 rounded-xl bg-brand-soft px-3 text-sm font-medium text-brand">{dataCurta(dia)} <X className="size-3.5" /></button>}
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} aria-label="Tipo" className={sel}>
          <option value="">Despesas e receitas</option><option value="despesa">Só despesas</option><option value="receita">Só receitas</option>
        </select>
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria" className={sel}>
          <option value="">Todas as categorias</option>
          {categorias.filter((c) => !c.escondida || c.codigo === categoria).map((c) => <option key={c.codigo} value={c.codigo}>{c.emoji} {c.nome}</option>)}
        </select>
        {visao === JUNTOS && (
          <select value={pessoa} onChange={(e) => setPessoa(e.target.value)} aria-label="Pessoa" className={sel}>
            <option value="">Os dois</option>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}
          </select>
        )}
        {filtrado && <button onClick={() => { setProcura(""); setMes(""); setDia(""); setTipo(""); setCategoria(""); setPessoa(""); }} className="flex h-10 items-center gap-1 rounded-xl px-3 text-sm text-ink-2 hover:bg-surface"><X className="size-4" /> Limpar</button>}
        <button onClick={csv} disabled={!lista.length} className="ml-auto flex h-10 items-center gap-1.5 rounded-xl bg-surface px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-40"><Download className="size-4" /> CSV (Excel)</button>
      </div>

      <p className="text-sm text-ink-2" data-testid="totais-movimentos">
        <b className="tabular">{lista.length}</b> movimentos · despesas <b className="tabular">{eurC(despesas)}</b>{receitas > 0 && <> · receitas <b className="tabular text-positive">{eurC(receitas)}</b></>}
      </p>

      <div className="overflow-x-auto rounded-2xl bg-surface">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-ink-3">
            <tr>
              <th className="px-4 py-3 font-medium">Data</th>
              {visao === JUNTOS && <th className="px-2 py-3 font-medium">Pessoa</th>}
              <th className="px-2 py-3 font-medium">Loja / descrição</th>
              <th className="px-2 py-3 font-medium">Categoria</th>
              <th className="px-2 py-3 font-medium">Nota</th>
              <th className="px-2 py-3 font-medium"><span className="sr-only">Fatura</span></th>
              <th className="px-4 py-3 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lista.slice(0, limite).map((m) => {
              const c = categoriaDe(porCodigo, m);
              const p = pessoaPorId.get(m.pessoaId);
              return (
                <tr key={m.id} className="hover:bg-surface-2/60" data-testid="linha-movimento">
                  <td className="whitespace-nowrap px-4 py-2.5 text-ink-2">{dataCurta(m.data)}</td>
                  {visao === JUNTOS && <td className="whitespace-nowrap px-2 py-2.5"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: corPessoa(p) }} />{p ? nomeDe(p) : "?"}</span></td>}
                  <td className="max-w-56 px-2 py-2.5 font-medium">{m.loja ? <span className="flex items-center gap-2"><LogoLoja loja={m.loja} tamanho="sm" /><span className="truncate">{m.loja}</span></span> : <span className="text-ink-3">—</span>}</td>
                  <td className="whitespace-nowrap px-2 py-2.5"><button onClick={() => setCategoria(m.categoria.codigo)} className="hover:underline"><Emoji e={c.emoji} /> {c.nome}</button></td>
                  <td className="max-w-64 truncate px-2 py-2.5 text-ink-2" title={m.nota}>{m.nota}</td>
                  <td className="px-2 py-2.5">
                    {m.faturas.map((id) => <button key={id} onClick={() => setFatura(id)} aria-label="Ver fatura" className="rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"><Paperclip className="size-4" /></button>)}
                  </td>
                  <td className={cn("tabular whitespace-nowrap px-4 py-2.5 text-right font-medium", m.tipo === "receita" && "text-positive")}>{m.tipo === "receita" ? "+" : "−"}{eurC(m.valorCentimos)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!lista.length && <p className="py-10 text-center text-sm text-ink-3">{base.length ? "Nenhum movimento com estes filtros." : "Ainda não há movimentos."}</p>}
        {lista.length > limite && <button onClick={() => setLimite((l) => l + POR_PAGINA)} className="w-full border-t border-border py-3 text-sm font-medium text-brand hover:bg-surface-2">Mostrar mais ({lista.length - limite})</button>}
      </div>
      <VerFatura id={fatura} onFechar={() => setFatura(null)} />
    </div>
  );
}
