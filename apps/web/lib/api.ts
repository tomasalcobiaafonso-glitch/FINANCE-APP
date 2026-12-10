import "server-only";
import { auth } from "@/auth";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";
export const isDemo = () => process.env.DEMO === "1";

/** Fetch server-side com o token da sessão. Cache curta: dashboards toleram 30s. */
export async function api<T>(path: string, init?: RequestInit & { revalidate?: number }): Promise<T> {
  const session = await auth();
  const token = (session as any)?.accessToken;
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
    next: { revalidate: init?.revalidate ?? 30 },
  });
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json();
}
