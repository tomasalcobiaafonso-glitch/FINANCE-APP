import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { decode } from "next-auth/jwt";
import { ApiTokens, authSecret, sessionCookieName } from "./session-cookie";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";

export class ApiError extends Error {
  constructor(public status: number, message: string, public issues?: { path: string; message: string }[]) {
    super(message);
  }
}

/** Lê os tokens da API do cookie JWE (só no servidor). */
export async function apiTokens(): Promise<ApiTokens | null> {
  const jar = await cookies();
  const proto = (await headers()).get("x-forwarded-proto");
  for (const name of [sessionCookieName(proto === "https"), sessionCookieName(false), sessionCookieName(true)]) {
    const raw = jar.get(name)?.value;
    if (!raw) continue;
    const jwt = await decode({ token: raw, secret: authSecret(), salt: name }).catch(() => null);
    if (jwt?.api) return jwt.api as ApiTokens;
  }
  return null;
}

/** Fetch server-side autenticado. Leituras: sem cache partilhada (dados pessoais). */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const tokens = await apiTokens();
  if (!tokens) redirect("/login");
  const isForm = init?.body instanceof FormData;
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: { ...(isForm ? {} : { "content-type": "application/json" }), authorization: `Bearer ${tokens.accessToken}`, ...(init?.headers ?? {}) },
  });
  if (res.status === 401) redirect("/login");
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, body?.message ?? body?.error ?? `Erro ${res.status}`, body?.issues);
  return body as T;
}

/** Resposta crua (ficheiros): o chamador faz stream do corpo. */
export async function apiRaw(path: string): Promise<Response> {
  const tokens = await apiTokens();
  if (!tokens) redirect("/login");
  const res = await fetch(`${API}${path}`, { cache: "no-store", headers: { authorization: `Bearer ${tokens.accessToken}` } });
  if (res.status === 401) redirect("/login");
  return res;
}

/** Chamadas públicas (registo, recuperação, convites). */
export async function publicApi<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, json?.issues?.[0]?.message ?? json?.message ?? `Erro ${res.status}`, json?.issues);
  return json as T;
}
