import { ActionForm, inputCls, labelCls } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { saveTransactionAction } from "@/lib/actions";

const METHODS = [["", "—"], ["DEBIT_CARD", "Cartão de débito"], ["CREDIT_CARD", "Cartão de crédito"], ["MB_WAY", "MB WAY"], ["MULTIBANCO", "Multibanco"], ["TRANSFER", "Transferência"], ["DIRECT_DEBIT", "Débito direto"], ["CASH", "Numerário"]];

export function TransactionForm({ tx, categories, accounts, readOnly }: { tx?: any; categories: any[]; accounts: any[]; readOnly?: boolean }) {
  const mineSplit = tx?.splits?.find((s: any) => s.userId === tx?.ownerId);
  const groups = (kind: string) => categories.filter((c) => c.kind === kind);
  return (
    <ActionForm action={saveTransactionAction} className="grid gap-4 md:grid-cols-2">
      <fieldset disabled={readOnly} className="contents">
        {tx && <input type="hidden" name="id" value={tx.id} />}
        {tx?.isShared && <input type="hidden" name="wasShared" value="1" />}
        <label className={labelCls}>Tipo
          <select name="type" defaultValue={tx?.type ?? "EXPENSE"} disabled={!!tx} className={inputCls}>
            <option value="EXPENSE">Despesa</option><option value="INCOME">Receita</option>
          </select>
        </label>
        <label className={labelCls}>Valor (€)
          <input name="amount" required inputMode="decimal" defaultValue={tx ? Number(tx.amount).toFixed(2).replace(".", ",") : ""} placeholder="0,00" className={inputCls} />
        </label>
        <label className={labelCls}>Data
          <input name="date" type="date" required defaultValue={(tx?.date ?? new Date().toISOString()).slice(0, 10)} className={inputCls} />
        </label>
        <label className={labelCls}>Categoria
          <select name="categoryId" required defaultValue={tx?.categoryId ?? ""} className={inputCls}>
            <option value="" disabled>Escolher…</option>
            {[["EXPENSE", "Despesas"], ["INCOME", "Receitas"]].map(([k, l]) => (
              <optgroup key={k} label={l}>
                {groups(k).flatMap((c) => (c.children.length ? c.children.map((s: any) => <option key={s.id} value={s.id}>{c.name} › {s.name}</option>) : [<option key={c.id} value={c.id}>{c.name}</option>]))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className={labelCls}>Comerciante / origem
          <input name="merchantName" defaultValue={tx?.merchant?.name ?? ""} className={inputCls} />
        </label>
        <label className={labelCls}>Conta
          <select name="accountId" defaultValue={tx?.accountId ?? ""} className={inputCls}>
            <option value="">—</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className={labelCls}>Método de pagamento
          <select name="paymentMethod" defaultValue={tx?.paymentMethod ?? ""} className={inputCls}>
            {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <div className="flex items-end gap-3">
          <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name="shared" defaultChecked={tx?.isShared} className="size-4 accent-brand" /> Despesa partilhada</label>
          <label className={labelCls}>A minha parte (%)
            <input name="pctMe" type="number" min={0} max={100} defaultValue={mineSplit ? Number(mineSplit.percentage) : 50} className={`${inputCls} w-24`} />
          </label>
        </div>
        <label className={`${labelCls} md:col-span-2`}>Notas
          <textarea name="notes" defaultValue={tx?.notes ?? ""} rows={2} className={`${inputCls} h-auto py-2`} />
        </label>
        {!readOnly && <div className="md:col-span-2"><Button size="lg">{tx ? "Guardar alterações" : "Guardar movimento"}</Button></div>}
      </fieldset>
    </ActionForm>
  );
}
