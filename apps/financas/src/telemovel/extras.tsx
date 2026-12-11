import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Plus, Repeat } from "lucide-react";
import type { Recorrente } from "@fc/formato";
import { Emoji } from "@/comum/emoji";
import { lancarFesta, lancarPayday } from "@/comum/festa";
import { LogoLoja } from "@/comum/logo";
import { usePreferencias } from "@/comum/preferencias";
import { useToast } from "@/comum/toast";
import { cn, dataCurta, diaLocal, eurC, mesDe } from "@/comum/util";
import { useEstado } from "./estado";
import { useRegisto } from "./registo";
import { diaNoMes, diasSeguidos, ehSalario, fixasPorTratar, fraseDoPintinho, indicadores, MARCOS, proximaData } from "./rotinas";
import * as bd from "./db";

const somar = (dia: string, n: number) => { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const LETRA_DIA = ["D", "S", "T", "Q", "Q", "S", "S"];

// ------------------------------------------------------------------ 🐥 dias seguidos

const PIUS = ["Piu piu! 💛", "Piu! Bom trabalho!", "Piu piu piu! 🎉", "Estou orgulhoso! 🐥", "Mais um dia! 💪", "Piu? Piu! ✨"];

export function Pintinho() {
  const { movimentos, diasSemGastos, recarregar } = useEstado();
  const { mascote } = usePreferencias();
  const toast = useToast();
  const hoje = diaLocal();
  const s = useMemo(() => diasSeguidos(movimentos, diasSemGastos, hoje), [movimentos, diasSemGastos, hoje]);
  const [salto, setSalto] = useState(0);
  const [balao, setBalao] = useState<string | null>(null);
  const antes = useRef(s);

  // Celebra quando o dia de hoje passa a contar
  useEffect(() => {
    const a = antes.current;
    antes.current = s;
    if (a.registouHoje || !s.registouHoje) return;
    setSalto((x) => x + 1);
    setBalao(`+1! ${s.atual} ${s.atual === 1 ? "dia" : "dias"} 🐥`);
    if (MARCOS.includes(s.atual)) lancarFesta("🐥", `${s.atual} dias seguidos!`, s.atual >= 30 ? "És uma máquina! O pintinho está a dar pulos de alegria." : "O pintinho está muito contente. Continue assim!");
  }, [s]);
  useEffect(() => { if (!balao) return; const t = setTimeout(() => setBalao(null), 1800); return () => clearTimeout(t); }, [balao]);

  if (!mascote) return null;
  const frase = fraseDoPintinho(s.atual, s.registouHoje);
  const semGastosHoje = diasSemGastos.includes(hoje);
  const contados = new Set([...diasSemGastos, ...movimentos.map((m) => m.data)]);
  const semana = Array.from({ length: 7 }, (_, i) => somar(hoje, i - 6));

  return (
    <section className="relative flex items-center gap-3 rounded-2xl bg-surface p-3 pr-4" data-testid="pintinho" aria-label="Dias seguidos">
      <button type="button" onClick={() => { setSalto((x) => x + 1); setBalao(PIUS[Math.floor(Math.random() * PIUS.length)]); navigator.vibrate?.(15); }}
        aria-label="Tocar no pintinho" className="relative grid size-16 shrink-0 place-items-center rounded-2xl bg-[color-mix(in_srgb,#f5b301_18%,var(--color-surface))]">
        <span key={salto} className={cn("inline-block", salto > 0 && "pintinho-salta")}><Emoji e={frase.emoji} tamanho={2.4} /></span>
        {s.atual > 0 && <span className="tabular absolute -bottom-1 -right-1 grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-xs font-bold text-on-brand" data-testid="dias-seguidos">{s.atual}</span>}
        {balao && <span className="balao absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-xs font-medium text-bg shadow">{balao}</span>}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug">{frase.texto}</p>
        <div className="mt-1.5 flex items-center gap-1" aria-label="Últimos 7 dias">
          {semana.map((d) => (
            <span key={d} title={dataCurta(d)} className={cn("grid size-5 place-items-center rounded-full text-[9px] font-bold", contados.has(d) ? "bg-[#f5b301] text-[#3b2a00]" : "bg-surface-2 text-ink-3", d === hoje && "ring-2 ring-brand ring-offset-1 ring-offset-[var(--color-surface)]")}>
              {LETRA_DIA[new Date(`${d}T12:00:00Z`).getUTCDay()]}
            </span>
          ))}
          {s.recorde > s.atual && <span className="ml-1 text-[11px] text-ink-3">recorde {s.recorde}</span>}
        </div>
        {!s.registouHoje && (
          <button type="button" onClick={async () => { await bd.marcarSemGastos(hoje, true); await recarregar(); }} className="mt-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
            Hoje não gastei nada 🙌
          </button>
        )}
        {semGastosHoje && (
          <button type="button" onClick={async () => { await bd.marcarSemGastos(hoje, false); await recarregar(); toast({ text: "Desmarcado" }); }} className="mt-1 text-[11px] text-ink-3 underline">
            Hoje sem gastos ✓ (desfazer)
          </button>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ 🔁 fixas por registar

export function FixasPorTratar() {
  const { recorrentes, recarregar, porCodigo } = useEstado();
  const { abrir } = useRegisto();
  const toast = useToast();
  const hoje = diaLocal();
  const pendentes = fixasPorTratar(recorrentes, hoje);
  if (!pendentes.length) return null;
  const mes = mesDe(hoje);

  const registar = async (r: Recorrente) => {
    const dia = diaNoMes(r, mes);
    const m = await bd.guardarMovimento({ tipo: r.tipo, valorCentimos: r.valorCentimos, data: dia <= hoje ? dia : hoje, loja: r.loja, categoria: r.categoria, nota: r.nota, faturas: [] });
    await bd.tratarMes(r.id, mes);
    await recarregar();
    if (ehSalario(r)) lancarPayday(r.valorCentimos);
    toast({ text: `${r.loja ?? r.categoria.nome}: ${eurC(r.valorCentimos)} registado`, action: { label: "Anular", run: async () => { await bd.apagarMovimento(m.id); await bd.guardarRecorrente(r); await recarregar(); } } });
  };
  const saltar = async (r: Recorrente) => {
    await bd.tratarMes(r.id, mes); await recarregar();
    toast({ text: "Fica para o mês que vem", action: { label: "Anular", run: async () => { await bd.guardarRecorrente(r); await recarregar(); } } });
  };

  return (
    <section className="space-y-2" aria-label="Fixas por registar">
      {pendentes.map((r) => (
        <div key={r.id} className="rounded-2xl bg-surface p-3" data-testid="fixa-pendente">
          <div className="flex items-center gap-3">
            <LogoLoja loja={r.loja} emoji={porCodigo.get(r.categoria.codigo)?.emoji ?? "🔁"} />
            <p className="min-w-0 flex-1 text-sm leading-snug">
              <b className="font-semibold">{r.loja ?? r.categoria.nome}</b> <span className={cn("tabular font-semibold", r.tipo === "receita" && "text-positive")}>{eurC(r.valorCentimos)}</span>
              <span className="block text-xs text-ink-3"><Repeat className="inline size-3" /> {r.tipo === "receita" ? "Receita" : "Despesa"} fixa de dia {r.dia} — registar?</span>
            </p>
          </div>
          <div className="mt-2.5 flex gap-2">
            <button onClick={() => registar(r)} className="h-10 flex-1 rounded-xl bg-brand text-sm font-semibold text-on-brand active:scale-[.98]">Registar</button>
            <button onClick={() => abrir(undefined, { deFixa: r })} className="h-10 rounded-xl bg-surface-2 px-3 text-sm font-medium">Outro valor</button>
            <button onClick={() => saltar(r)} className="h-10 rounded-xl px-2 text-sm text-ink-2">Este mês não</button>
          </div>
        </div>
      ))}
    </section>
  );
}

// ------------------------------------------------------------------ indicadores essenciais

export function Indicadores() {
  const { movimentos, recorrentes } = useEstado();
  const toast = useToast();
  const hoje = diaLocal();
  const k = useMemo(() => indicadores(movimentos, recorrentes, hoje), [movimentos, recorrentes, hoje]);
  if (!k.gasto && !k.recebido) return null;
  const vsMedia = k.media3 ? Math.round(((k.previsao - k.media3) / k.media3) * 100) : null;

  const cartoes: { id: string; emoji: string; titulo: string; valor: string; sub?: React.ReactNode; ajuda: string }[] = [
    { id: "dia", emoji: "📆", titulo: "Por dia", valor: eurC(k.mediaDiaria, true), sub: `em ${k.diasDecorridos} ${k.diasDecorridos === 1 ? "dia" : "dias"}`, ajuda: "Média gasta por dia este mês, até hoje." },
    {
      id: "previsao", emoji: "🔮", titulo: "Previsão do mês", valor: eurC(k.previsao, true),
      sub: vsMedia === null ? "ao ritmo atual" : <span className={vsMedia > 5 ? "text-negative" : vsMedia < -5 ? "text-positive" : undefined}>{vsMedia > 0 ? "+" : ""}{vsMedia}% vs média 3 meses</span>,
      ajuda: "Se continuar a gastar a este ritmo, mais as despesas fixas que ainda faltam este mês.",
    },
    ...(k.diasAteOrdenado !== null ? [{ id: "ordenado", emoji: "💼", titulo: "Ordenado", valor: k.diasAteOrdenado === 0 ? "hoje!" : `${k.diasAteOrdenado} ${k.diasAteOrdenado === 1 ? "dia" : "dias"}`, sub: k.diasAteOrdenado === 0 ? "🤑" : "até ao próximo", ajuda: "Dias até ao próximo ordenado (da fixa Salário, ou do dia em que costuma cair)." }] : []),
    { id: "compras", emoji: "🛍️", titulo: "Compras", valor: String(k.compras), sub: k.compras ? `média ${eurC(k.ticketMedio, true)}` : undefined, ajuda: "Quantas despesas registou este mês e quanto custa cada uma, em média." },
    ...(k.taxaPoupanca !== null ? [{ id: "poupanca", emoji: "🐷", titulo: "Poupança", valor: `${k.taxaPoupanca}%`, sub: "do que recebeu", ajuda: "Parte do que recebeu este mês que ainda não foi gasta." }] : []),
    ...(k.compras ? [{ id: "faturas", emoji: "🧾", titulo: "Com fatura", valor: `${k.comFatura}%`, sub: "das despesas", ajuda: "Despesas deste mês com a fatura guardada." }] : []),
  ];

  return (
    <section aria-label="Indicadores do mês" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {cartoes.map((c) => (
        <button key={c.id} onClick={() => toast({ text: c.ajuda })} data-testid={`kpi-${c.id}`}
          className="w-[8.5rem] shrink-0 snap-start rounded-2xl bg-surface p-3 text-left active:scale-[.98]">
          <span className="flex items-center gap-1 text-xs text-ink-3"><Emoji e={c.emoji} tamanho={1} /> {c.titulo}</span>
          <span className="tabular mt-1 block text-lg font-semibold leading-tight">{c.valor}</span>
          {c.sub && <span className="mt-0.5 block truncate text-[11px] text-ink-3">{c.sub}</span>}
        </button>
      ))}
    </section>
  );
}

// ------------------------------------------------------------------ gestão das fixas (em "Mais")

export function GerirFixas() {
  const { recorrentes, porCodigo } = useEstado();
  const { abrir } = useRegisto();
  const hoje = diaLocal();
  const total = (t: "despesa" | "receita") => recorrentes.filter((r) => r.ativo && r.tipo === t).reduce((s, r) => s + r.valorCentimos, 0);
  return (
    <section className="rounded-2xl bg-surface p-4" aria-label="Despesas e receitas fixas">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-medium"><Repeat className="size-4 text-brand" /> Despesas e receitas fixas</h2>
        <button onClick={() => abrir(undefined, { novaFixa: true })} className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand"><Plus className="size-3.5" /> Nova</button>
      </div>
      {recorrentes.length === 0 ? (
        <p className="mt-1 text-sm text-ink-3">Renda, ordenado, ginásio, Netflix… A app lembra no dia e regista com um toque. Também pode ligar <b>Repetir todos os meses</b> ao registar.</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-ink-3">Por mês: <span className="tabular">{eurC(total("despesa"))}</span> em despesas{total("receita") ? <> · <span className="tabular text-positive">{eurC(total("receita"))}</span> em receitas</> : null}</p>
          <ul className="mt-2 divide-y divide-border">
            {recorrentes.map((r) => (
              <li key={r.id}>
                <button onClick={() => abrir(undefined, { fixa: r })} className={cn("flex w-full items-center gap-3 py-2.5 text-left", !r.ativo && "opacity-50")} data-testid="fixa">
                  <LogoLoja loja={r.loja} emoji={porCodigo.get(r.categoria.codigo)?.emoji ?? "🔁"} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.loja ?? r.categoria.nome}</span>
                    <span className="block text-xs text-ink-3">{r.ativo ? `dia ${r.dia} · ${proximaData(r, hoje) <= hoje ? "hoje" : `próximo ${dataCurta(proximaData(r, hoje))}`}` : "desligada"}</span>
                  </span>
                  <span className={cn("tabular text-sm font-semibold", r.tipo === "receita" && "text-positive")}>{eurC(r.valorCentimos)}</span>
                  <ChevronRight className="size-4 text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
