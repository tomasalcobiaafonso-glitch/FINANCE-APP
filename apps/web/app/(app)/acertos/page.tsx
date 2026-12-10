import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getDashboard } from "@/lib/data";
import { fmtEUR } from "@/lib/utils";

export default async function Acertos() {
  const d = await getDashboard("joint");
  const s = d.settlement as any;
  const names: Record<string, string> = { [d.me.me.id]: d.me.me.name, [d.me.partner.id]: d.me.partner.name };
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Acertos entre o casal</h1>
      <Card className="bg-brand-soft">
        <p className="text-sm text-ink-2">Saldo atual</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight">{s.message[0]}</p>
        <div className="mt-4 flex gap-2">
          <Button>Registar acerto</Button>
          <Button variant="secondary">Ver despesas partilhadas</Button>
        </div>
        <p className="mt-3 text-xs text-ink-3">A aplicação não transfere dinheiro: regista apenas que o acerto foi feito (MB WAY, transferência, numerário…).</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {Object.keys(s.paid).map((u) => (
          <Card key={u}>
            <CardTitle>{names[u] ?? u}</CardTitle>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <div><dt className="text-ink-3">Pagou</dt><dd className="tabular text-lg font-semibold">{fmtEUR(s.paid[u])}</dd></div>
              <div><dt className="text-ink-3">Beneficiou</dt><dd className="tabular text-lg font-semibold">{fmtEUR(s.share[u])}</dd></div>
              <div><dt className="text-ink-3">Saldo</dt><dd className={`tabular text-lg font-semibold ${s.paid[u] - s.share[u] >= 0 ? "text-positive" : "text-negative"}`}>{fmtEUR(s.paid[u] - s.share[u])}</dd></div>
            </dl>
          </Card>
        ))}
      </div>
    </div>
  );
}
