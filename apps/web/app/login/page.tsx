import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "./form";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const { next, reset } = await searchParams;
  return (
    <AuthShell title="Entrar" subtitle={reset ? "Password alterada. Entre com a nova password." : undefined}>
      <LoginForm next={next} />
      <div className="flex justify-between text-sm">
        <Link href="/recuperar" className="text-ink-2 hover:text-ink">Esqueci-me da password</Link>
        <Link href="/registar" className="font-medium text-brand">Criar conta</Link>
      </div>
    </AuthShell>
  );
}
