"use client";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toast";
import { contributeGoal, deleteGoal, saveGoal, undoContribution } from "@/lib/quick-actions";
import { cn, fmtEUR } from "@/lib/utils";

export interface GoalCard {
  id: string; name: string; icon: string; color: string; scope: "JOINT" | "PERSONAL"; target: number; current: number; targetDate: string | null; achieved: boolean;
  requiredMonthly: number | null; projectedDate: string | null; onTrack: boolean | null; editable: boolean;
  last: { amount: number; date: string; who: string }[];
}

const ICONS = ["🎯", "✈️", "🏖️", "🏠", "🚗", "💍", "🛟", "🎓", "👶", "🐶", "💻", "🎁", "🎄", "🏋️", "🛋️", "💰"];
const COLORS = ["#0a7d32", "#257de0", "#7c3aed", "#e11d74", "#f47230", "#b26b00", "#0e7490", "#475569"];
const QUICK = [10, 50, 100];
const parse = (s: string) => Number(s.replace(/\s|€/g, "").replace(",", "."));
const monthYear = (iso: string) => new Date(iso).toLocaleDateString("pt-PT", { month: "short", year: "numeric" });

export function Goals({ goals }: { goals: GoalCard[] }) {
  const [editing, setEditing] = useState<GoalCard | "new" | null>(null);
  return (
    <>
      {goals.length === 0 ? (
        <div className="rounded-3xl bg-surface p-8 text-center">
          <p className="text-4xl" aria-hidden>🎯</p>
          <p className="mt-2 font-medium">Ainda sem objetivos</p>
          <p className="mt-1 text-sm text-ink-2">Férias, fundo de emergência, casa… Criem um objetivo e vão juntando aos poucos.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {goals.map((g) => <Goal key={g.id} g={g} onEdit={() => setEditing(g)} />)}
        </div>
      )}
      <button onClick={() => setEditing("new")} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border py-4 font-medium text-ink-2 active:scale-[0.98]">
        <Plus className="size-5" /> Novo objetivo
      </button>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "Novo objetivo" : "Editar objetivo"}>
        {editing && <GoalForm key={editing === "new" ? "new" : editing.id} g={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  );
}

function Goal({ g, onEdit }: { g: GoalCard; onEdit: () => void }) {
  const toast = useToast();
  const [, start] = useTransition();
  const [current, add] = useOptimistic(g.current, (c: number, d: number) => c + d);
  const [custom, setCustom] = useState<"in" | "out" | null>(null);
  const [val, setVal] = useState("");
  const [party, setParty] = useState(false);
  const [bump, setBump] = useState(0);
  const pct = Math.min(100, (current / g.target) * 100);
  const done = current >= g.target;

  useEffect(() => { if (!party) return; const t = setTimeout(() => setParty(false), 1600); return () => clearTimeout(t); }, [party]);

  const contribute = (amount: number) =>
    start(async () => {
      add(amount);
      setBump((b) => b + 1);
      const r = await contributeGoal(g.id, amount);
      if (!r.ok) { toast({ text: r.error, tone: "error" }); return; }
      if (!g.achieved && r.data.achievedAt) { setParty(true); navigator.vibrate?.([30, 50, 30, 50, 60]); }
      const cid = r.data.contributionId;
      toast({
        text: amount > 0 ? `+${fmtEUR(amount)} para ${g.name}` : `Retirados ${fmtEUR(-amount)} de ${g.name}`,
        action: { label: "Anular", run: () => start(async () => { add(-amount); const u = await undoContribution(g.id, cid); if (!u.ok) toast({ text: u.error, tone: "error" }); }) },
      });
    });

  const submitCustom = () => {
    const v = parse(val);
    if (!(v > 0)) return;
    setCustom(null); setVal("");
    contribute(custom === "out" ? -v : v);
  };

  return (
    <article id={g.id} className={cn("relative overflow-hidden rounded-3xl bg-surface p-5", done && "ring-2 ring-positive")} data-testid="goal-card">
      {party && <Confetti />}
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: `${g.color}22` }} aria-hidden>{g.icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{g.name}</h2>
          <p className="text-xs text-ink-3">{g.scope === "JOINT" ? "Dos dois" : "Pessoal"}{g.targetDate && ` · até ${monthYear(g.targetDate)}`}</p>
        </div>
        {g.editable && <button onClick={onEdit} aria-label={`Editar ${g.name}`} className="grid size-9 place-items-center rounded-full text-ink-3 active:bg-surface-2"><Pencil className="size-4" /></button>}
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <p key={bump} className={cn("tabular text-2xl font-semibold", bump && "animate-pop")}>{fmtEUR(current)}</p>
        <p className="tabular text-sm text-ink-2">de {fmtEUR(g.target, true)}</p>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso de ${g.name}`}>
        <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${pct}%`, background: g.color }} />
      </div>
      <p className="mt-2 text-xs text-ink-2">
        {done ? "🎉 Objetivo atingido!" : (
          <>
            {Math.round(pct)}% · faltam {fmtEUR(g.target - current)}
            {g.requiredMonthly != null && g.requiredMonthly > 0 && <> · <b>{fmtEUR(g.requiredMonthly, true)}/mês</b> para chegar a tempo</>}
            {g.requiredMonthly == null && g.projectedDate && <> · ao ritmo atual: {monthYear(g.projectedDate)}</>}
          </>
        )}
      </p>

      {custom ? (
        <form onSubmit={(e) => { e.preventDefault(); submitCustom(); }} className="mt-4 flex gap-2">
          <input autoFocus inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder={custom === "out" ? "Retirar quanto?" : "Juntar quanto?"}
            aria-label={custom === "out" ? "Valor a retirar" : "Valor a juntar"} className="h-11 min-w-0 flex-1 rounded-full bg-surface-2 px-4 outline-none" />
          <button type="button" onClick={() => setCustom(null)} className="rounded-full px-3 text-sm text-ink-2">Cancelar</button>
          <button className={cn("rounded-full px-4 text-sm font-medium text-white", custom === "out" ? "bg-ink" : "bg-brand")}>OK</button>
        </form>
      ) : (
        <div className="mt-4 flex gap-1.5 overflow-x-auto">
          {QUICK.map((v) => (
            <button key={v} onClick={() => contribute(v)} className="shrink-0 rounded-full bg-brand-soft px-3.5 py-2 text-sm font-medium text-brand active:scale-90" aria-label={`Juntar ${v} euros a ${g.name}`}>+{v}</button>
          ))}
          <button onClick={() => setCustom("in")} className="shrink-0 rounded-full bg-brand-soft px-3.5 py-2 text-sm font-medium text-brand active:scale-90">+ outro</button>
          <button onClick={() => setCustom("out")} disabled={current <= 0} aria-label={`Retirar de ${g.name}`} className="ml-auto grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-ink-2 active:scale-90 disabled:opacity-30"><Minus className="size-4" /></button>
        </div>
      )}

      {g.last.length > 0 && (
        <ul className="mt-3 space-y-0.5 border-t border-border pt-3 text-xs text-ink-3">
          {g.last.map((c, i) => (
            <li key={i} className="flex justify-between"><span>{c.who} · {new Date(c.date).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })}</span><span className="tabular">{c.amount > 0 ? "+" : "−"}{fmtEUR(Math.abs(c.amount))}</span></li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Confetti() {
  const bits = Array.from({ length: 24 }, (_, i) => i);
  const colors = ["#f47230", "#257de0", "#00b894", "#e11d74", "#facc15"];
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-full" aria-hidden>
      {bits.map((i) => (
        <span key={i} className="absolute bottom-4 block size-2 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animation: `confetti ${0.9 + (i % 5) * 0.15}s ease-out ${(i % 6) * 0.05}s forwards` }} />
      ))}
    </div>
  );
}

function GoalForm({ g, onDone }: { g: GoalCard | null; onDone: () => void }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState(g?.name ?? "");
  const [target, setTarget] = useState(g ? String(g.target).replace(".", ",") : "");
  const [start0, setStart0] = useState("");
  const [date, setDate] = useState(g?.targetDate ?? "");
  const [icon, setIcon] = useState(g?.icon ?? "🎯");
  const [color, setColor] = useState(g?.color ?? COLORS[0]);
  const [scope, setScope] = useState<"JOINT" | "PERSONAL">(g?.scope ?? "JOINT");
  const [error, setError] = useState<string | null>(null);
  const t = parse(target);
  const monthsLeft = date ? Math.max(1, Math.round((new Date(date).getTime() - Date.now()) / (30.44 * 864e5))) : null;
  const perMonth = monthsLeft && t > 0 ? (t - (g?.current ?? (parse(start0) || 0))) / monthsLeft : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveGoal(g?.id ?? null, { name, targetAmount: t, targetDate: date || null, icon, color, scope, ...(g ? {} : { currentAmount: parse(start0) || 0 }) });
      if (!r.ok) { setError(r.error); return; }
      toast({ text: g ? "Objetivo atualizado" : "Objetivo criado 🎯" });
      onDone();
    });
  };
  const remove = () => {
    if (!g || !confirm(`Apagar o objetivo “${g.name}”? O histórico de contribuições também é apagado.`)) return;
    start(async () => { const r = await deleteGoal(g.id); if (!r.ok) setError(r.error); else { toast({ text: "Objetivo apagado" }); onDone(); } });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label="Ícone">
        {ICONS.map((i) => (
          <button type="button" key={i} role="radio" aria-checked={icon === i} onClick={() => setIcon(i)}
            className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-2xl", icon === i ? "bg-brand-soft ring-2 ring-brand" : "bg-surface-2")}>{i}</button>
        ))}
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome (ex.: Férias nos Açores)" aria-label="Nome" className="h-12 w-full rounded-xl bg-surface-2 px-4 outline-none" />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm text-ink-2">Quanto juntar
          <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="2 000" className="mt-1 h-12 w-full rounded-xl bg-surface-2 px-4 text-ink outline-none" />
        </label>
        <label className="text-sm text-ink-2">Até quando <span className="text-ink-3">(opcional)</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 h-12 w-full rounded-xl bg-surface-2 px-3 text-ink outline-none" />
        </label>
      </div>
      {!g && (
        <label className="block text-sm text-ink-2">Já têm algum valor guardado? <span className="text-ink-3">(opcional)</span>
          <input inputMode="decimal" value={start0} onChange={(e) => setStart0(e.target.value)} placeholder="0" className="mt-1 h-12 w-full rounded-xl bg-surface-2 px-4 text-ink outline-none" />
        </label>
      )}
      {perMonth != null && perMonth > 0 && <p className="rounded-xl bg-brand-soft px-4 py-2 text-sm text-brand">Precisam de juntar cerca de <b>{fmtEUR(perMonth, true)} por mês</b>.</p>}
      <div className="flex items-center gap-2" role="radiogroup" aria-label="Cor">
        {COLORS.map((c) => (
          <button type="button" key={c} role="radio" aria-checked={color === c} aria-label={c} onClick={() => setColor(c)}
            className={cn("size-8 rounded-full", color === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} style={{ background: c }} />
        ))}
      </div>
      <div className="grid grid-cols-2 rounded-xl bg-surface-2 p-1 text-sm">
        {(["JOINT", "PERSONAL"] as const).map((s) => (
          <button type="button" key={s} onClick={() => setScope(s)} className={cn("rounded-lg py-2", scope === s && "bg-surface font-medium shadow-sm")}>{s === "JOINT" ? "Dos dois" : "Só meu"}</button>
        ))}
      </div>
      {error && <p className="text-sm text-negative" role="alert">{error}</p>}
      <div className="flex gap-2">
        {g && <button type="button" onClick={remove} aria-label="Apagar objetivo" className="grid size-12 place-items-center rounded-full bg-surface-2 text-negative"><Trash2 className="size-5" /></button>}
        <button disabled={pending} className="h-12 flex-1 rounded-full bg-brand font-medium text-white active:scale-[0.98] disabled:opacity-50">{pending ? "A guardar…" : g ? "Guardar" : "Criar objetivo"}</button>
      </div>
    </form>
  );
}
