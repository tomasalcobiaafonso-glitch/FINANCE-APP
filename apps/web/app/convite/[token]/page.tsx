import { AuthShell } from "@/components/auth-shell";
import { ActionForm, inputCls } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { acceptInviteAction } from "@/lib/actions";

export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthShell title="Aceitar convite" subtitle="Crie a sua conta para gerirem juntos as vossas finanças.">
      <ActionForm action={acceptInviteAction}>
        <input type="hidden" name="token" value={token} />
        <input name="name" required placeholder="O seu nome" className={inputCls} />
        <input name="email" type="email" required placeholder="Email (o mesmo do convite)" autoComplete="email" className={inputCls} />
        <input name="password" type="password" required minLength={10} placeholder="Password (mín. 10 caracteres)" autoComplete="new-password" className={inputCls} />
        <Button className="w-full" size="lg">Criar conta</Button>
      </ActionForm>
    </AuthShell>
  );
}
