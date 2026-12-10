import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";

/**
 * Auth.js na Web: o provider de credenciais delega na API (argon2 + MFA TOTP).
 * O access token da API fica dentro do JWT encriptado (JWE) do Auth.js — nunca exposto ao JS do browser.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, code: {} },
      async authorize(c) {
        if (process.env.DEMO === "1") return { id: "demo", name: "Tomás", email: String(c.email), accessToken: "demo" } as any;
        const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password, clientId: "web" }) });
        if (!r.ok) return null;
        let data = await r.json();
        if (data.mfaRequired) {
          if (!c.code) throw new Error("MFA_REQUIRED");
          const m = await fetch(`${API}/auth/mfa/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mfaToken: data.mfaToken, code: c.code }) });
          if (!m.ok) return null;
          data = await m.json();
        }
        return { id: "me", email: String(c.email), accessToken: data.accessToken } as any;
      },
    }),
  ],
  callbacks: {
    authorized({ auth }) { return process.env.DEMO === "1" || !!auth; },
    jwt({ token, user }) { if (user) token.accessToken = (user as any).accessToken; return token; },
    session({ session, token }) { (session as any).accessToken = token.accessToken; return session; },
  },
});
