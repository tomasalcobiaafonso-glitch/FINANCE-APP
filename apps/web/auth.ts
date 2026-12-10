import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { SESSION_MAX_AGE } from "@/lib/session-cookie";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";

class MfaRequired extends CredentialsSignin { code = "mfa_required"; }
class InvalidCredentials extends CredentialsSignin { code = "invalid_credentials"; }
class RateLimited extends CredentialsSignin { code = "rate_limited"; }

async function post(path: string, body: unknown) {
  return fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
}

/**
 * Auth.js na Web: o provider de credenciais delega na API (argon2 + MFA TOTP).
 * Os tokens da API ficam só no JWT encriptado (JWE, httpOnly) — NUNCA no objeto de sessão
 * exposto ao browser. O servidor lê-os com lib/api.ts e o middleware renova-os.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, code: {} },
      async authorize(c) {
        if (process.env.DEMO === "1") return { id: "demo", name: "Tomás", email: String(c.email), tokens: { accessToken: "demo", refreshToken: "demo", accessExpires: Date.now() + 864e5 } } as any;
        const r = await post("/auth/login", { email: c.email, password: c.password, clientId: "web", deviceName: "Browser" });
        if (r.status === 429) throw new RateLimited();
        if (!r.ok) throw new InvalidCredentials();
        let data = await r.json();
        if (data.mfaRequired) {
          if (!c.code || c.code === "undefined") throw new MfaRequired();
          const m = await post("/auth/mfa/verify", { mfaToken: data.mfaToken, code: String(c.code).trim() });
          if (!m.ok) throw new InvalidCredentials();
          data = await m.json();
        }
        const me = await fetch(`${API}/me`, { headers: { authorization: `Bearer ${data.accessToken}` }, cache: "no-store" }).then((x) => x.json());
        return {
          id: me.me.id, name: me.me.name, email: String(c.email),
          tokens: { accessToken: data.accessToken, refreshToken: data.refreshToken, accessExpires: Date.now() + data.expiresIn * 1000 },
        } as any;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.api = (user as any).tokens;
      return token;
    },
    session({ session, token }) {
      // Apenas dados não sensíveis chegam ao browser
      session.user = { ...session.user, id: token.sub! } as any;
      return session;
    },
  },
});
