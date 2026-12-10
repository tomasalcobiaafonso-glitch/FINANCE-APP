"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { inputCls } from "@/components/action-form";
import { enrollMfaAction, activateMfaAction } from "@/lib/actions";

/** Mantém-se montado mesmo depois de o servidor re-renderizar a página com "2FA ativa", para os códigos de recuperação (mostrados uma vez) não se perderem. */
export function MfaSetup({ enabled, sessionMfa }: { enabled: boolean; sessionMfa: boolean }) {
  const [enroll, doEnroll, enrolling] = useActionState(enrollMfaAction, undefined);
  const [act, doActivate, activating] = useActionState(activateMfaAction, undefined);
  if (act?.data?.recoveryCodes)
    return (
      <div className="space-y-2 text-sm">
        <p className="text-positive">{act.ok}</p>
        <p>Guarde estes códigos de recuperação num local seguro — cada um só funciona uma vez:</p>
        <pre data-testid="recovery-codes" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-3 font-mono">{act.data.recoveryCodes.join("\n")}</pre>
      </div>
    );
  if (enabled)
    return <p className="text-sm text-ink-2">Ativa ✓ {sessionMfa ? "— esta sessão foi verificada com 2FA." : "— termine sessão e volte a entrar com o código para desbloquear ações protegidas."}</p>;
  if (!enroll?.data)
    return (
      <form action={doEnroll} className="space-y-2">
        <p className="text-sm text-ink-2">Proteja a conta com uma app de autenticação (Google Authenticator, 1Password…).</p>
        {enroll?.error && <p role="alert" className="text-sm text-negative">{enroll.error}</p>}
        <Button disabled={enrolling}>Configurar 2FA</Button>
      </form>
    );
  return (
    <form action={doActivate} className="flex flex-wrap items-start gap-6">
      <div className="size-40 rounded-xl border border-border bg-white p-2" dangerouslySetInnerHTML={{ __html: enroll.data.qr }} />
      <div className="space-y-2 text-sm">
        <p>Leia o QR code ou introduza a chave:</p>
        <code data-testid="mfa-secret" className="block rounded bg-surface-2 px-2 py-1 font-mono text-xs">{enroll.data.secret}</code>
        <input name="code" required inputMode="numeric" autoComplete="one-time-code" placeholder="Código de 6 dígitos" aria-label="Código 2FA" className={inputCls} />
        {act?.error && <p role="alert" className="text-negative">{act.error}</p>}
        <Button disabled={activating}>Ativar</Button>
      </div>
    </form>
  );
}
