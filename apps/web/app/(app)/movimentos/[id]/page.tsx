import Link from "next/link";
import { Lock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TransactionForm } from "@/components/transaction-form";
import { deleteTransactionAction } from "@/lib/actions";
import { api } from "@/lib/data";
import { fmtEUR } from "@/lib/utils";

export default async function Movimento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [tx, categories, accounts, me] = await Promise.all([api<any>(`/transactions/${id}`), api<any[]>("/categories"), api<any[]>("/accounts"), api<any>("/me")]);
  const names: Record<string, string> = { [me.me.id]: me.me.name, ...(me.partner ? { [me.partner.id]: me.partner.name } : {}) };
  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{tx.merchant?.name ?? tx.description ?? "Movimento"}</h1>
        <Link href="/movimentos" className="text-sm text-ink-2">← Movimentos</Link>
      </div>
      {!tx.editable && (
        <p className="flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <Lock className="size-4" /> Registado por {names[tx.ownerId]}. Só leitura — ative a “edição mútua” nas Definições para poder editar.
        </p>
      )}
      <Card><TransactionForm tx={tx} categories={categories} accounts={accounts} readOnly={!tx.editable} /></Card>
      {tx.isShared && (
        <Card>
          <h2 className="mb-3 font-medium">Divisão</h2>
          <ul className="space-y-1 text-sm">{tx.splits.map((s: any) => <li key={s.userId} className="flex justify-between"><span>{names[s.userId]} · {Number(s.percentage)}%</span><span className="tabular">{fmtEUR(Number(s.amount))}</span></li>)}</ul>
        </Card>
      )}
      {tx.documents.length > 0 && (
        <Card>
          <h2 className="mb-3 font-medium">Documentos</h2>
          <ul className="space-y-1 text-sm">{tx.documents.map((d: any) => <li key={d.document.id}><a className="text-brand" href={`/documentos/${d.document.id}/ver`} target="_blank">{d.document.fileName}</a></li>)}</ul>
        </Card>
      )}
      {tx.editable && (
        <form action={deleteTransactionAction}>
          <input type="hidden" name="id" value={tx.id} />
          <Button variant="ghost" className="text-negative">Apagar movimento</Button>
        </form>
      )}
    </div>
  );
}
