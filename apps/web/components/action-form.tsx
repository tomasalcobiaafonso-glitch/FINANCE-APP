"use client";
import { startTransition, useActionState } from "react";
import type { FormState } from "@/lib/actions";
import { cn } from "@/lib/utils";

/** Formulário com server action: mostra erro/sucesso devolvidos pela ação. Funciona sem JS (progressive enhancement). */
export function ActionForm({
  action, children, className, render,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  children?: React.ReactNode;
  className?: string;
  render?: (state: FormState, pending: boolean) => React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} onSubmit={submitWithoutReset(formAction)} className={cn("space-y-3", className)}>
      {render ? render(state, pending) : children}
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-negative">{state.error}</p>}
      {state?.ok && state.ok !== "ok" && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-positive">{state.ok}</p>}
    </form>
  );
}

export const inputCls = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none focus:border-brand";
export const labelCls = "block space-y-1 text-sm text-ink-2";

/**
 * O React 19 limpa formulários não controlados depois de uma action — mesmo quando ela devolve um erro de validação,
 * o que faria o utilizador perder o que escreveu. Com JS ativo submetemos via transition (sem reset);
 * sem JS o atributo `action` continua a funcionar.
 */
export function submitWithoutReset(formAction: (f: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(fd));
  };
}
