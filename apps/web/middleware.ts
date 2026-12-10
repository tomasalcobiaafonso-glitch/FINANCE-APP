import { NextRequest, NextResponse } from "next/server";
import { decode, encode } from "next-auth/jwt";
import { ApiTokens, authSecret, SESSION_MAX_AGE, sessionCookieName } from "@/lib/session-cookie";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";
const PUBLIC = [/^\/login/, /^\/registar/, /^\/recuperar/, /^\/convite/, /^\/api\/auth/];
const RENEW_BEFORE_MS = 60_000;

/**
 * 1. Rotas privadas exigem sessão.
 * 2. Se o access token da API estiver a expirar, renova-o AQUI (único sítio onde se pode escrever o cookie)
 *    e reescreve o cookie do pedido para que as páginas renderizadas já usem o token novo.
 */
export async function middleware(req: NextRequest) {
  if (PUBLIC.some((r) => r.test(req.nextUrl.pathname))) return NextResponse.next();
  const https = req.nextUrl.protocol === "https:";
  const name = sessionCookieName(https);
  const raw = req.cookies.get(name)?.value;
  const toLogin = () => {
    const res = NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(req.nextUrl.pathname)}`, req.url));
    res.cookies.delete(name);
    return res;
  };
  if (!raw) return toLogin();
  const jwt = await decode({ token: raw, secret: authSecret(), salt: name }).catch(() => null);
  const api = jwt?.api as ApiTokens | undefined;
  if (!jwt || !api) return toLogin();
  if (api.accessExpires - RENEW_BEFORE_MS > Date.now()) return NextResponse.next();

  const r = await fetch(`${API}/auth/refresh`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refreshToken: api.refreshToken }), cache: "no-store",
  }).catch(() => null);
  if (!r?.ok) return toLogin();
  const fresh = await r.json();
  const updated = await encode({
    token: { ...jwt, api: { accessToken: fresh.accessToken, refreshToken: fresh.refreshToken, accessExpires: Date.now() + fresh.expiresIn * 1000 } },
    secret: authSecret(), salt: name, maxAge: SESSION_MAX_AGE,
  });
  const headers = new Headers(req.headers);
  const others = req.cookies.getAll().filter((c) => c.name !== name).map((c) => `${c.name}=${c.value}`);
  headers.set("cookie", [...others, `${name}=${updated}`].join("; "));
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(name, updated, { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: SESSION_MAX_AGE });
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|offline.html|manifest.webmanifest|icons/).*)"] };
