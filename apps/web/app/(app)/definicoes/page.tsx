import { LogOut } from "lucide-react";
import { PageHeader } from "@/components/nav";
import { Button } from "@/components/ui/button";
import { ActionForm, inputCls, labelCls } from "@/components/action-form";
import { mutualEditAction, revokeSessionAction, inviteAction, createCategoryAction, archiveCategoryAction, logoutAction } from "@/lib/actions";
import { MfaSetup } from "./mfa";
import { PushSettings } from "./push";
import { Alerts } from "./alerts";
import { api } from "@/lib/data";
import { fmtDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const Section = ({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) => (
  <section id={id} className="scroll-mt-4 space-y-3 rounded-2xl bg-surface p-5">
    <h2 className="font-semibold">{title}</h2>
    {children}
  </section>
);

export default async function Definicoes() {
  const [me, sessions, categories, notifications] = await Promise.all([api<any>("/me"), api<any[]>("/auth/sessions"), api<any[]>("/categories"), api<any[]>("/notifications")]);
  const flat = categories.flatMap((c) => [c, ...c.children.map((s: any) => ({ ...s, name: `${c.name} › ${s.name}` }))]);
  return (
    <>
      <PageHeader title="Definições" subtitle={`${me.me.name}${me.partner ? ` & ${me.partner.name}` : ""}`} />
      <div className="space-y-4">
        <Section title="Alertas" id="alertas">
          <Alerts items={notifications.slice(0, 15).map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.createdAt, read: !!n.readAt }))} />
        </Section>

        <Section title="Notificações no telemóvel">
          <PushSettings />
        </Section>

        {!me.partner && (
          <Section title="Convidar a outra pessoa">
            <ActionForm action={inviteAction} className="flex gap-2">
              <input name="email" type="email" required placeholder="email@exemplo.pt" aria-label="Email" className={inputCls} />
              <Button>Convidar</Button>
            </ActionForm>
          </Section>
        )}

        <Section title="Editar os movimentos um do outro">
          <p className="text-sm text-ink-2">Desligado, cada um só altera os seus (vê os dois). Ligar exige sessão com dois fatores.</p>
          <ActionForm action={mutualEditAction} className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="allowMutualEdit" defaultChecked={me.household.allowMutualEdit} className="size-5 accent-brand" data-testid="mutual-edit" /> Permitir
            </label>
            <Button size="sm" variant="ghost">Guardar</Button>
          </ActionForm>
        </Section>

        <Section title="Categorias">
          <details>
            <summary className="cursor-pointer text-sm text-brand">Criar ou arquivar categorias</summary>
            <div className="mt-3 space-y-4">
              <ActionForm action={createCategoryAction} className="grid gap-3 sm:grid-cols-2">
                <label className={labelCls}>Tipo<select name="kind" className={inputCls}><option value="EXPENSE">Despesa</option><option value="INCOME">Receita</option></select></label>
                <label className={labelCls}>Nome<input name="name" required className={inputCls} /></label>
                <label className={labelCls}>Dentro de (opcional)<select name="parentId" className={inputCls}><option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <div className="flex items-end"><Button>Adicionar</Button></div>
              </ActionForm>
              <ActionForm action={archiveCategoryAction} className="grid gap-3 sm:grid-cols-2">
                <label className={labelCls}>Arquivar<select name="id" className={inputCls}>{flat.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label className={labelCls}>Mover movimentos para<select name="reassignTo" className={inputCls}><option value="">—</option>{flat.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <div className="flex items-end"><Button variant="ghost">Arquivar</Button></div>
              </ActionForm>
            </div>
          </details>
        </Section>

        <Section title="Segurança">
          <MfaSetup enabled={me.me.mfaEnabled} sessionMfa={me.sessionMfa} />
          <h3 className="pt-2 text-sm font-medium text-ink-2">Sessões ativas</h3>
          <ul className="divide-y divide-border text-sm">
            {sessions.map((s) => (
              <li key={s.familyId} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{/Android|Mobile/i.test(s.userAgent ?? "") ? "📱" : "💻"} {s.deviceName ?? s.userAgent?.slice(0, 40) ?? s.platform} <span className="text-ink-3">· {fmtDate(s.lastUsedAt ?? s.createdAt)}</span></span>
                <form action={revokeSessionAction}><input type="hidden" name="familyId" value={s.familyId} /><Button size="sm" variant="ghost">Terminar</Button></form>
              </li>
            ))}
          </ul>
        </Section>

        <form action={logoutAction}>
          <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-surface py-3.5 font-medium text-negative"><LogOut className="size-4" /> Terminar sessão</button>
        </form>
      </div>
    </>
  );
}
