import * as SecureStore from "expo-secure-store";

export const API = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** Tokens no Keychain/Keystore (nunca AsyncStorage). O access token também fica em memória. */
let accessToken: string | null = null;
let onSignedOut: (() => void) | null = null;

export const tokens = {
  async load() {
    accessToken = await SecureStore.getItemAsync("accessToken", OPTS);
    return !!(await SecureStore.getItemAsync("refreshToken", OPTS));
  },
  async set(access: string, refresh: string) {
    accessToken = access;
    await Promise.all([SecureStore.setItemAsync("accessToken", access, OPTS), SecureStore.setItemAsync("refreshToken", refresh, OPTS)]);
  },
  async clear() {
    accessToken = null;
    await Promise.all([SecureStore.deleteItemAsync("accessToken", OPTS), SecureStore.deleteItemAsync("refreshToken", OPTS)]);
  },
  refresh: () => SecureStore.getItemAsync("refreshToken", OPTS),
};

export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);

export class ApiError extends Error {
  constructor(public status: number, message: string, public issues?: { path: string; message: string }[]) {
    super(message);
  }
}

/** Uma só renovação em curso, partilhada por todos os pedidos que receberam 401. */
let refreshing: Promise<boolean> | null = null;
async function refreshSession(): Promise<boolean> {
  const rt = await tokens.refresh();
  if (!rt) return false;
  const r = await fetch(`${API}/auth/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refreshToken: rt }) });
  if (!r.ok) return false;
  const j = await r.json();
  await tokens.set(j.accessToken, j.refreshToken);
  return true;
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const isForm = init.body instanceof FormData;
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...(isForm ? {} : { "content-type": "application/json" }), ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}), ...(init.headers ?? {}) },
  });
  if (res.status === 401 && retry) {
    const ok = await (refreshing ??= refreshSession().finally(() => (refreshing = null)));
    if (ok) return api<T>(path, init, false);
    await tokens.clear();
    onSignedOut?.();
    throw new ApiError(401, "Sessão expirada. Entre novamente.");
  }
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, body?.message ?? body?.error ?? `Erro ${res.status}`, body?.issues);
  return body as T;
}

type LoginResult = { mfaRequired: true; mfaToken: string } | { mfaRequired: false; accessToken: string; refreshToken: string };

export async function login(email: string, password: string, deviceName?: string): Promise<LoginResult> {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, clientId: "mobile", deviceName }) });
  if (r.status === 429) throw new ApiError(429, "Demasiadas tentativas. Aguarde um minuto.");
  if (!r.ok) throw new ApiError(r.status, "Email ou password incorretos");
  return r.json();
}

export async function verifyMfa(mfaToken: string, code: string) {
  const r = await fetch(`${API}/auth/mfa/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mfaToken, code }) });
  if (!r.ok) throw new ApiError(r.status, "Código inválido");
  return r.json() as Promise<{ accessToken: string; refreshToken: string }>;
}

export async function logout() {
  const rt = await tokens.refresh();
  if (rt) await fetch(`${API}/auth/logout`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refreshToken: rt }) }).catch(() => {});
  await tokens.clear();
}
