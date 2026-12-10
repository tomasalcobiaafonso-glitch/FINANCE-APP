import { Landmark, CreditCard, Wallet, Archive } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, inputCls, labelCls } from "@/components/action-form";
import { createAccountAction, archiveAccountAction } from "@/lib/actions";
import { api } from "@/lib/data";
import { fmtEUR } from "@/lib/utils";

const ICON = { BANK: Landmark, CARD: CreditCard, CASH: Wallet } as Record<string, typeof Landmark>;
const TYPE = { BANK: "Conta bancária", CARD: "Cartão", CASH: "Dinheiro" } as Record<string, string>;

export default async function Contas() {
  const [accounts, me] = await Promise.all([api<any[]>("/accounts"), api<any>("/me")]);
  const names: Record<string, string> = { [me.me.id]: me.me.name, ...(me.partner ? { [me.partner.id]: me.partner.name } : {}) };
  const active = accounts.filter((a) => !a.isArchived);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Contas</h1>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {active.length === 0 && <p className="text-sm text-ink-3">Sem contas registadas.</p>}
        {active.map((a) => {
          const Icon = ICON[a.type] ?? Landmark;
          const mine = a.ownerId === me.me.id;
          return (
            <Card key={a.id} className="space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid size-10 place-items-center rounded-xl bg-surface-2"><Icon className="size-5 text-ink-2" /></div>
                  <div><p className="font-medium">{a.name}</p><p className="text-xs text-ink-3">{a.institution ?? TYPE[a.type]}{a.ibanLast4 ? ` · ••${a.ibanLast4}` : ""}</p></div>
                </div>
                <Badge>{names[a.ownerId]}</Badge>
              </div>
              <p className="tabular text-xl font-semibold">{fmtEUR(Number(a.currentBalance))}</p>
              {a.type === "CARD" && a.creditLimit && <p className="text-xs text-ink-2">Limite {fmtEUR(Number(a.creditLimit))}{a.paymentDay ? ` · pagamento dia ${a.paymentDay}` : ""}</p>}
              {mine && (
                <form action={archiveAccountAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <Button variant="ghost" size="sm"><Archive className="size-4" /> Arquivar</Button>
                </form>
              )}
            </Card>
          );
        })}
      </div>
      <Card className="max-w-3xl">
        <h2 className="mb-4 font-medium">Nova conta</h2>
        <ActionForm action={createAccountAction} className="grid gap-4 md:grid-cols-2">
          <label className={labelCls}>Tipo<select name="type" className={inputCls}><option value="BANK">Conta bancária</option><option value="CARD">Cartão de crédito</option><option value="CASH">Dinheiro</option></select></label>
          <label className={labelCls}>Nome<input name="name" required placeholder="Conta à ordem" className={inputCls} /></label>
          <label className={labelCls}>Banco<input name="institution" placeholder="CGD, Millennium, Revolut…" className={inputCls} /></label>
          <label className={labelCls}>IBAN (guardado encriptado)<input name="iban" placeholder="PT50 …" className={inputCls} /></label>
          <label className={labelCls}>Saldo inicial (€)<input name="initialBalance" inputMode="decimal" defaultValue="0" className={inputCls} /></label>
          <label className={labelCls}>Limite do cartão (€)<input name="creditLimit" inputMode="decimal" className={inputCls} /></label>
          <label className={labelCls}>Dia de pagamento do cartão<input name="paymentDay" type="number" min={1} max={31} className={inputCls} /></label>
          <label className={labelCls}>Tipo de dinheiro<select name="cashKind" className={inputCls}><option value="WALLET">Carteira</option><option value="SAFE">Cofre</option><option value="PHYSICAL_FUND">Fundo físico</option></select></label>
          <div className="md:col-span-2"><Button>Criar conta</Button></div>
        </ActionForm>
      </Card>
    </div>
  );
}
