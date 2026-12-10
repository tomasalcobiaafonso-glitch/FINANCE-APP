import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";

export default function Login() {
  async function login(form: FormData) {
    "use server";
    await signIn("credentials", { email: form.get("email"), password: form.get("password"), code: form.get("code"), redirect: false });
    redirect("/");
  }
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <form action={login} className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-8">
        <div className="grid size-10 place-items-center rounded-xl bg-brand text-white">€</div>
        <h1 className="text-xl font-semibold">Entrar</h1>
        <input name="email" type="email" required autoComplete="email" placeholder="Email" className="h-11 w-full rounded-xl border border-border px-3 text-sm" />
        <input name="password" type="password" required autoComplete="current-password" placeholder="Password" className="h-11 w-full rounded-xl border border-border px-3 text-sm" />
        <input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="Código 2FA (se ativo)" className="h-11 w-full rounded-xl border border-border px-3 text-sm" />
        <Button className="w-full" size="lg">Entrar</Button>
        <a href="/recuperar" className="block text-center text-sm text-ink-2">Esqueci-me da password</a>
      </form>
    </div>
  );
}
