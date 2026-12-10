import { AuthShell } from "@/components/auth-shell";
import { ActionForm, inputCls } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { resetAction } from "@/lib/actions";

export default async function NovaPassword({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthShell title="Nova password" subtitle="Todas as sessões abertas serão terminadas.">
      <ActionForm action={resetAction}>
        <input type="hidden" name="token" value={token} />
        <input name="password" type="password" required minLength={10} placeholder="Nova password" autoComplete="new-password" className={inputCls} />
        <input name="confirm" type="password" required minLength={10} placeholder="Repetir password" autoComplete="new-password" className={inputCls} />
        <Button className="w-full" size="lg">Guardar</Button>
      </ActionForm>
    </AuthShell>
  );
}
