"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtEUR } from "@/lib/utils";

const axis = { stroke: "var(--color-ink-3)", fontSize: 12, tickLine: false, axisLine: false } as const;
const k = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString("pt-PT", { maximumFractionDigits: 0 })}k` : String(v));

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-medium capitalize text-ink">{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="tabular ml-auto font-medium text-ink">{fmtEUR(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Receitas vs despesas por mês — barras agrupadas, 2 séries, legenda + tooltip. */
export function IncomeExpenseChart({ data }: { data: { month: string; income: number; expenses: number }[] }) {
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-ink-2" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-series-1" />Receitas</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-series-2" />Despesas</span>
      </div>
      <div className="h-64">
        <ResponsiveContainer>
          <BarChart data={data} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis dataKey="month" {...axis} />
            <YAxis {...axis} tickFormatter={k} width={36} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--color-surface-2)" }} />
            <Bar dataKey="income" name="Receitas" fill="var(--color-series-1)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Despesas" fill="var(--color-series-2)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Evolução do património líquido — uma série, sem legenda, crosshair + tooltip. */
export function NetWorthChart({ data }: { data: { month: string; netWorth: number }[] }) {
  return (
    <div className="h-40">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: 0, right: 0, top: 8 }}>
          <defs>
            <linearGradient id="nw" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-series-1)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--color-series-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="month" {...axis} />
          <YAxis hide domain={["dataMin - 5000", "dataMax + 2000"]} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--color-ink-3)", strokeDasharray: "3 3" }} />
          <Area type="monotone" dataKey="netWorth" name="Património líquido" stroke="var(--color-series-1)" strokeWidth={2} fill="url(#nw)" activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--color-surface)" }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
