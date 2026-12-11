import { useState } from "react";
import { Emoji } from "@/comum/emoji";
import { goalProgress } from "@fc/domain";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Sheet } from "@/comum/sheet";
import { useToast } from "@/comum/toast";
import { agoraISO, cn, dataCurta, diaLocal, eurC, lerValor, novoId, valorParaTexto } from "@/comum/util";
import { corPessoa, useEstado } from "./estado";
import { apagarObjetivo, guardarObjetivo, JUNTOS, nomeDe, type Objetivo } from "./db";
import { useNav } from "./nav";
import { Vazio } from "./resumo";

const EMOJIS = ["🎯", "🏖️", "🏠", "🚗", "💍", "🛟", "🎓", "👶", "✈️", "🎁", "💻", "🐶"];
const atualDe = (o: Objetivo) => o.contribuicoes.reduce((s, c) => s + c.valorCentimos, 0);

export function Objetivos() {
  const { objetivos, pessoas, pessoaPorId } = useEstado();
  const { visao } = useNav();
  const [editar, setEditar] = useState<Objetivo | "novo" | null>(null);
  const visiveis = objetivos.filter((o) => visao === JUNTOS || o.dono === visao || o.dono === JUNTOS)
    .sort((a, b) => Number(!!a.concluidoEm) - Number(!!b.concluidoEm) || a.criadoEm.localeCompare(b.criadoEm));
  const donoNome = (d: string) => (d === JUNTOS ? "Os dois" : pessoaPorId.get(d) ? nomeDe(pessoaPorId.get(d)!) : "?");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-3">{visao === JUNTOS ? "Objetivos da casa e de cada um." : `Objetivos de ${donoNome(visao)} e os da casa.`}</p>
        <button onClick={() => setEditar("novo")} className="flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand"><Plus className="size-4" /> Novo objetivo</button>
      </div>
      {visiveis.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {visiveis.map((o) => <CartaoObjetivo key={o.id} o={o} donoNome={donoNome(o.dono)} onEditar={() => setEditar(o)} />)}
        </div>
      ) : <div className="rounded-2xl bg-surface"><Vazio>Ainda não há objetivos. Que tal um fundo de emergência ou as próximas férias?</Vazio></div>}
      <Sheet open={!!editar} onClose={() => setEditar(null)} title={editar === "novo" ? "Novo objetivo" : "Editar objetivo"}>
        {editar && <FormObjetivo key={editar === "novo" ? "novo" : editar.id} o={editar === "novo" ? null : editar} donoInicial={visao} pessoas={pessoas.map((p) => ({ id: p.id, nome: nomeDe(p) }))} onFim={() => setEditar(null)} />}
      </Sheet>
    </div>
  );
}

function CartaoObjetivo({ o, donoNome, onEditar }: { o: Objetivo; donoNome: string; onEditar: () => void }) {
  const { pessoas, pessoaPorId, recarregar } = useEstado();
  const { visao } = useNav();
  const toast = useToast();
  const atual = atualDe(o);
  // Média mensal das contribuições desde a primeira (para prever a data)
  const primeira = o.contribuicoes.map((c) => c.data).sort()[0];
  const mesesDesde = primeira ? Math.max(1, (Date.now() - Date.parse(primeira)) / (30.44 * 864e5)) : 0;
  const g = goalProgress(o.alvoCentimos, atual, { targetDate: o.prazo ? new Date(`${o.prazo}T12:00:00`) : null, avgMonthlyContribution: mesesDesde ? Math.round(atual / mesesDesde) : 0 });
  const [valor, setValor] = useState("");
  const [quem, setQuem] = useState<string>(visao !== JUNTOS ? visao : o.dono !== JUNTOS ? o.dono : pessoas[0]?.id ?? "");
  const v = lerValor(valor);

  const contribuir = async (sinal: 1 | -1) => {
    if (!Number.isFinite(v) || v <= 0) return;
    const c = { id: novoId(), pessoaId: quem || null, valorCentimos: sinal * v, data: diaLocal(), nota: sinal < 0 ? "Levantamento" : "" };
    const novo = { ...o, contribuicoes: [...o.contribuicoes, c] };
    const fim = atualDe(novo) >= o.alvoCentimos;
    await guardarObjetivo({ ...novo, concluidoEm: fim ? o.concluidoEm ?? agoraISO() : null });
    await recarregar();
    setValor("");
    toast({ text: fim && !o.concluidoEm ? `🎉 Objetivo "${o.nome}" alcançado!` : sinal > 0 ? `${eurC(v)} juntos a "${o.nome}"` : `${eurC(v)} retirados de "${o.nome}"` });
  };
  const apagarContribuicao = async (id: string) => {
    const novo = { ...o, contribuicoes: o.contribuicoes.filter((c) => c.id !== id) };
    await guardarObjetivo({ ...novo, concluidoEm: atualDe(novo) >= o.alvoCentimos ? o.concluidoEm : null });
    await recarregar();
  };
  const porPessoa = pessoas.map((p) => ({ p, v: o.contribuicoes.filter((c) => c.pessoaId === p.id).reduce((s, c) => s + c.valorCentimos, 0) })).filter((x) => x.v);
  const comum = o.contribuicoes.filter((c) => !c.pessoaId || !pessoaPorId.has(c.pessoaId)).reduce((s, c) => s + c.valorCentimos, 0);
  const segmentos = [...porPessoa.map(({ p, v }) => ({ id: p.id, nome: nomeDe(p), cor: corPessoa(p), v })), ...(comum > 0 ? [{ id: "comum", nome: "Comum", cor: "var(--color-ink-3)", v: comum }] : [])];

  return (
    <article className={cn("rounded-2xl bg-surface p-5", o.concluidoEm && "opacity-80")} data-testid="objetivo">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold"><Emoji e={o.emoji} /> {o.nome}</h3>
          <p className="text-xs text-ink-3">{donoNome}{o.prazo ? ` · até ${dataCurta(o.prazo)}` : ""}{o.concluidoEm ? " · ✓ alcançado" : ""}</p>
        </div>
        <button onClick={onEditar} aria-label={`Editar ${o.nome}`} className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink"><Pencil className="size-4" /></button>
      </header>
      <p className="mt-3 text-sm"><b className="tabular text-xl" data-testid="objetivo-atual">{eurC(atual)}</b> <span className="text-ink-3">de {eurC(o.alvoCentimos)} · {g.pct.toLocaleString("pt-PT")}%</span></p>
      {/* Progresso empilhado por pessoa (cor de cada um) */}
      <div className="mt-2 flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={g.pct} aria-label="Progresso">
        {segmentos.length > 1
          ? segmentos.map((x) => <div key={x.id} style={{ width: `${Math.max(0, (x.v / Math.max(o.alvoCentimos, atual)) * 100)}%`, background: x.cor }} />)
          : <div className="bg-brand" style={{ width: `${g.pct}%` }} />}
      </div>
      {segmentos.length > 1 && <ul className="mt-1.5 flex gap-4 text-xs text-ink-2">{segmentos.map((x) => <li key={x.id} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: x.cor }} />{x.nome} <span className="tabular">{eurC(x.v, true)}</span></li>)}</ul>}
      {!o.concluidoEm && (
        <p className="mt-2 text-xs text-ink-2">
          {g.requiredMonthly !== null ? <>Para chegar a tempo: <b className="tabular">{eurC(g.requiredMonthly)}</b> por mês.</> : "Sem prazo."}
          {g.projectedDate && g.remaining > 0 && <> Ao ritmo atual, chega em {g.projectedDate.toLocaleDateString("pt-PT", { month: "long", year: "numeric" })}{g.onTrack === false ? " — depois do prazo" : ""}.</>}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" inputMode="decimal" aria-label={`Valor para ${o.nome}`}
          onKeyDown={(e) => e.key === "Enter" && contribuir(1)} className="tabular h-9 w-28 rounded-lg border border-border bg-bg px-2 text-right text-sm" />
        {pessoas.length > 1 && (
          <select value={quem} onChange={(e) => setQuem(e.target.value)} aria-label="Quem" className="h-9 rounded-lg border border-border bg-bg px-2 text-sm">
            {pessoas.map((p) => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}
          </select>
        )}
        <button onClick={() => contribuir(1)} disabled={!(v > 0)} className="h-9 rounded-lg bg-brand px-3 text-sm font-semibold text-on-brand disabled:opacity-40">Juntar</button>
        <button onClick={() => contribuir(-1)} disabled={!(v > 0) || v > atual} className="h-9 rounded-lg px-3 text-sm text-ink-2 hover:bg-surface-2 disabled:opacity-40">Retirar</button>
      </div>

      {o.contribuicoes.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs text-ink-3">Histórico ({o.contribuicoes.length})</summary>
          <ul className="mt-2 max-h-48 divide-y divide-border overflow-y-auto">
            {[...o.contribuicoes].reverse().map((c) => {
              const p = c.pessoaId ? pessoaPorId.get(c.pessoaId) : undefined;
              return (
                <li key={c.id} className="group flex items-center gap-2 py-1.5">
                  <span className="h-2 w-2 rounded-sm" style={{ background: p ? corPessoa(p) : "var(--color-ink-3)" }} />
                  <span className="text-ink-2">{dataCurta(c.data)} · {p ? nomeDe(p) : "—"}{c.nota ? ` · ${c.nota}` : ""}</span>
                  <span className={cn("tabular ml-auto", c.valorCentimos < 0 && "text-negative")}>{c.valorCentimos < 0 ? "−" : "+"}{eurC(Math.abs(c.valorCentimos))}</span>
                  <button onClick={() => apagarContribuicao(c.id)} aria-label="Apagar entrada" className="invisible rounded p-0.5 text-ink-3 hover:text-negative group-hover:visible"><Trash2 className="size-3.5" /></button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </article>
  );
}

function FormObjetivo({ o, donoInicial, pessoas, onFim }: { o: Objetivo | null; donoInicial: string; pessoas: { id: string; nome: string }[]; onFim: () => void }) {
  const { recarregar } = useEstado();
  const toast = useToast();
  const [nome, setNome] = useState(o?.nome ?? "");
  const [emoji, setEmoji] = useState(o?.emoji ?? "🎯");
  const [alvo, setAlvo] = useState(o ? valorParaTexto(o.alvoCentimos) : "");
  const [prazo, setPrazo] = useState(o?.prazo ?? "");
  const [dono, setDono] = useState(o?.dono ?? donoInicial);
  const [inicial, setInicial] = useState("");
  const a = lerValor(alvo), ini = inicial.trim() ? lerValor(inicial) : 0;
  const valido = nome.trim() && Number.isFinite(a) && a > 0 && Number.isFinite(ini) && ini >= 0;

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido) return;
    const contribuicoes = o?.contribuicoes ?? (ini > 0 ? [{ id: novoId(), pessoaId: dono === JUNTOS ? null : dono, valorCentimos: ini, data: diaLocal(), nota: "Valor inicial" }] : []);
    const total = contribuicoes.reduce((s, c) => s + c.valorCentimos, 0);
    await guardarObjetivo({ ...(o ?? {}), nome: nome.trim(), emoji, alvoCentimos: a, prazo: prazo || null, dono, contribuicoes, concluidoEm: total >= a ? o?.concluidoEm ?? agoraISO() : null });
    await recarregar();
    toast({ text: o ? "Objetivo atualizado" : "Objetivo criado" });
    onFim();
  };
  const apagar = async () => {
    if (!o || !confirm(`Apagar o objetivo "${o.nome}" e o seu histórico?`)) return;
    await apagarObjetivo(o.id); await recarregar(); onFim();
  };
  const campo = "h-11 w-full rounded-xl border border-border bg-bg px-3";
  return (
    <form onSubmit={guardar} className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ícone">
        {EMOJIS.map((e) => <button type="button" key={e} role="radio" aria-checked={emoji === e} onClick={() => setEmoji(e)} className={cn("grid size-10 place-items-center rounded-xl text-xl", emoji === e ? "bg-brand-soft ring-2 ring-brand" : "bg-surface-2")}><Emoji e={e} /></button>)}
      </div>
      <label className="block space-y-1"><span className="font-medium">Nome</span><input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} autoFocus className={campo} placeholder="Férias em agosto" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1"><span className="font-medium">Quanto (€)</span><input value={alvo} onChange={(e) => setAlvo(e.target.value)} inputMode="decimal" className={cn(campo, "tabular")} placeholder="2000" aria-label="Valor alvo" /></label>
        <label className="block space-y-1"><span className="font-medium">Até quando <span className="font-normal text-ink-3">(opcional)</span></span><input type="date" value={prazo} min={diaLocal()} onChange={(e) => setPrazo(e.target.value)} className={campo} aria-label="Prazo" /></label>
      </div>
      <label className="block space-y-1"><span className="font-medium">De quem</span>
        <select value={dono} onChange={(e) => setDono(e.target.value)} className={campo} aria-label="Dono">
          <option value={JUNTOS}>Os dois (da casa)</option>
          {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </label>
      {!o && <label className="block space-y-1"><span className="font-medium">Já têm algum valor guardado? <span className="font-normal text-ink-3">(opcional)</span></span><input value={inicial} onChange={(e) => setInicial(e.target.value)} inputMode="decimal" className={cn(campo, "tabular")} placeholder="0,00" aria-label="Valor inicial" /></label>}
      <div className="flex gap-2 pt-2">
        {o && <button type="button" onClick={apagar} aria-label="Apagar objetivo" className="grid size-11 place-items-center rounded-xl bg-surface-2 text-negative"><Trash2 className="size-4" /></button>}
        <button type="button" onClick={onFim} className="h-11 flex-1 rounded-xl bg-surface-2 font-medium">Cancelar</button>
        <button disabled={!valido} className="h-11 flex-1 rounded-xl bg-brand font-semibold text-on-brand disabled:opacity-40">Guardar</button>
      </div>
    </form>
  );
}
