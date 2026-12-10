import * as SecureStore from "expo-secure-store";

const API = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

/** Tokens no Keychain/Keystore (nunca AsyncStorage). Acesso protegido por biometria ao abrir a app. */
export const tokens = {
  get: () => SecureStore.getItemAsync("accessToken"),
  set: (access: string, refresh: string) =>
    Promise.all([
      SecureStore.setItemAsync("accessToken", access),
      SecureStore.setItemAsync("refreshToken", refresh, { requireAuthentication: false, keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
    ]),
  clear: () => Promise.all([SecureStore.deleteItemAsync("accessToken"), SecureStore.deleteItemAsync("refreshToken")]),
};

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await tokens.get();
  const isForm = init.body instanceof FormData;
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...(isForm ? {} : { "content-type": "application/json" }), authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  if (res.status === 403) throw new Error((await res.json()).message ?? "Sem permissão");
  if (!res.ok) throw new Error(`Erro ${res.status}`);
  return res.json();
}

export async function login(email: string, password: string) {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, clientId: "mobile" }) });
  if (!r.ok) throw new Error("Credenciais inválidas");
  return r.json() as Promise<{ mfaRequired: boolean; mfaToken?: string; accessToken?: string; refreshToken?: string }>;
}
