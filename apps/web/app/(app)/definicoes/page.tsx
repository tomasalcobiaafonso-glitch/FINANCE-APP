import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ActionForm, inputCls, labelCls } from "@/components/action-form";
import { mutualEditAction, revokeSessionAction, inviteAction, createCategoryAction, archiveCategoryAction } from "@/lib/actions";
import { MfaSetup } from "./mfa";
import { api } from "@/lib/data";
import { fmtDate } from "@/lib/utils";

export default async function Definicoes() {
  const [me, sessions, categories] = await Promise.all([api<any>("/me"), api<any[]>("/auth/sessions"), api<any[]>("/categories")]);
  const flat = categories.flatMap((c) => [c, ...c.children.map((s: any) => ({ ...s, name: `${c.name} › ${s.name}` }))]);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Definições</h1>

      <Card className="space-y-3">
        <h2 className="font-medium">Permitir edição mútua</h2>
        <p className="text-sm text-ink-2">Quando ativo, cada um pode editar os dados do outro na versão Web. Na app móvel a edição dos dados do parceiro está sempre bloqueada. Ativar exige sessão com dois fatores.</p>
        <ActionForm action={mutualEditAction} className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="allowMutualEdit" defaultChecked={me.household.allowMutualEdit} className="size-4 accent-brand" data-testid="mutual-edit" /> Edição mútua
          </label>
          <Button size="sm" variant="ghost">Guardar</Button>
        </ActionForm>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Autenticação de dois fatores</h2>
        <MfaSetup enabled={me.me.mfaEnabled} sessionMfa={me.sessionMfa} />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Sessões ativas</h2>
        <ul className="divide-y divide-border text-sm">
          {sessions.map((s) => (
            <li key={s.familyId} className="flex items-center justify-between py-2">
              <span>{s.platform === "MOBILE" ? "📱" : "💻"} {s.deviceName ?? s.userAgent?.slice(0, 40) ?? s.platform} <span className="text-ink-3">· {fmtDate(s.lastUsedAt ?? s.createdAt)}{s.ip ? ` · ${s.ip}` : ""}</span></span>
              <form action={revokeSessionAction}><input type="hidden" name="familyId" value={s.familyId} /><Button size="sm" variant="ghost">Terminar</Button></form>
            </li>
          ))}
        </ul>
      </Card>

      {!me.partner && (
        <Card className="space-y-3">
          <h2 className="font-medium">Convidar parceiro(a)</h2>
          <ActionForm action={inviteAction} className="flex gap-2">
            <input name="email" type="email" required placeholder="email@exemplo.pt" aria-label="Email do parceiro" className={inputCls} />
            <Button>Enviar convite</Button>
          </ActionForm>
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="font-medium">Categorias</h2>
        <ActionForm action={createCategoryAction} className="grid gap-3 md:grid-cols-4">
          <label className={labelCls}>Tipo<select name="kind" className={inputCls}><option value="EXPENSE">Despesa</option><option value="INCOME">Receita</option></select></label>
          <label className={labelCls}>Nome<input name="name" required className={inputCls} /></label>
          <label className={labelCls}>Dentro de (opcional)<select name="parentId" className={inputCls}><option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <div className="flex items-end"><Button>Adicionar</Button></div>
        </ActionForm>
        <ActionForm action={archiveCategoryAction} className="grid gap-3 md:grid-cols-4">
          <label className={`${labelCls} md:col-span-2`}>Arquivar<select name="id" className={inputCls}>{flat.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className={labelCls}>Mover movimentos para<select name="reassignTo" className={inputCls}><option value="">—</option>{flat.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <div className="flex items-end"><Button variant="ghost">Arquivar</Button></div>
        </ActionForm>
      </Card>
    </div>
  );
}
