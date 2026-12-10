import { AuthShell } from "@/components/auth-shell";
import { ActionForm, inputCls } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { forgotAction } from "@/lib/actions";

export default function Recuperar() {
  return (
    <AuthShell title="Recuperar password" subtitle="Enviamos um link válido durante 30 minutos.">
      <ActionForm action={forgotAction}>
        <input name="email" type="email" required placeholder="Email" autoComplete="email" className={inputCls} />
        <Button className="w-full" size="lg">Enviar link</Button>
      </ActionForm>
    </AuthShell>
  );
}
