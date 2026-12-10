"use client";
import { useActionState } from "react";
import { loginAction } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { inputCls, submitWithoutReset } from "@/components/action-form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const mfa = state?.mfa;
  return (
    <form action={action} onSubmit={submitWithoutReset(action)} className="space-y-3">
      {next && <input type="hidden" name="next" value={next} />}
      {/* Email e password mantêm-se no formulário (escondidos) no passo do código */}
      <input name="email" type="email" required autoComplete="email" placeholder="Email" className={mfa ? "hidden" : inputCls} />
      <input name="password" type="password" required autoComplete="current-password" placeholder="Password" className={mfa ? "hidden" : inputCls} />
      {mfa && (
        <>
          <p className="text-sm text-ink-2">Introduza o código da app de autenticação (ou um código de recuperação).</p>
          <input name="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className={inputCls} aria-label="Código de verificação" />
        </>
      )}
      {state?.error && <p role="alert" className="text-sm text-negative">{state.error}</p>}
      <Button className="w-full" size="lg" disabled={pending}>{pending ? "A entrar…" : mfa ? "Verificar" : "Entrar"}</Button>
    </form>
  );
}
