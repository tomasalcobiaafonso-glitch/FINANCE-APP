import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ActionForm, inputCls } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { registerAction } from "@/lib/actions";

export default function Registar() {
  return (
    <AuthShell title="Criar conta" subtitle="Depois convida o(a) parceiro(a) nas Definições.">
      <ActionForm action={registerAction}>
        <input name="name" required placeholder="O seu nome" autoComplete="given-name" className={inputCls} />
        <input name="email" type="email" required placeholder="Email" autoComplete="email" className={inputCls} />
        <input name="password" type="password" required minLength={10} placeholder="Password (mín. 10 caracteres)" autoComplete="new-password" className={inputCls} />
        <input name="householdName" placeholder="Nome do agregado (opcional)" className={inputCls} />
        <Button className="w-full" size="lg">Criar conta</Button>
      </ActionForm>
      <p className="text-center text-sm text-ink-2">Já tem conta? <Link href="/login" className="font-medium text-brand">Entrar</Link></p>
    </AuthShell>
  );
}
