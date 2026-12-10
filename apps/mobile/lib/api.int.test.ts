/**
 * Integração do cliente móvel (lib/api.ts) contra a API real.
 * Só corre com MOBILE_IT_API_URL definido:  MOBILE_IT_API_URL=http://localhost:4100/api/v1 pnpm --filter @fc/mobile test
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

const API = process.env.MOBILE_IT_API_URL;
const store = new Map<string, string>();
vi.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
}));

describe.skipIf(!API)("cliente móvel contra a API", () => {
  let mod: typeof import("./api");
  beforeAll(async () => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mod = await import("./api");
  });

  it("login + pedido autenticado", async () => {
    const r = await mod.login("tomas@example.pt", "Password!123", "Teste");
    expect(r.mfaRequired).toBe(false);
    if (r.mfaRequired) return;
    await mod.tokens.set(r.accessToken, r.refreshToken);
    const me = await mod.api<any>("/me");
    expect(me.platform).toBe("MOBILE");
  });

  it("access token expirado: 5 pedidos em paralelo fazem UMA só renovação e todos têm sucesso", async () => {
    const refreshBefore = store.get("refreshToken")!;
    await mod.tokens.set("token-expirado", refreshBefore);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const results = await Promise.all(Array.from({ length: 5 }, () => mod.api<any>("/me")));
    expect(results.every((r) => r.me?.name === "Tomás")).toBe(true);
    const refreshCalls = fetchSpy.mock.calls.filter(([u]) => String(u).endsWith("/auth/refresh")).length;
    fetchSpy.mockRestore();
    expect(refreshCalls).toBe(1); // se fossem 5, a deteção de reutilização revogaria a sessão
    expect(store.get("refreshToken")).not.toBe(refreshBefore);
  });

  it("sessão revogada: limpa tokens e chama o handler de logout", async () => {
    const onOut = vi.fn();
    mod.setSignedOutHandler(onOut);
    await mod.logout(); // revoga no servidor e limpa localmente
    await mod.tokens.set("token-expirado", "refresh-revogado-xxxxxxxxxxxxxxxxxxxx");
    await expect(mod.api("/me")).rejects.toMatchObject({ status: 401 });
    expect(onOut).toHaveBeenCalledOnce();
    expect(store.has("refreshToken")).toBe(false);
  });

  it("erros 403 chegam com a mensagem PT da API", async () => {
    const r = await mod.login("tomas@example.pt", "Password!123");
    if (r.mfaRequired) throw new Error("mfa");
    await mod.tokens.set(r.accessToken, r.refreshToken);
    await expect(mod.api("/household/settings", { method: "PATCH", body: JSON.stringify({ allowMutualEdit: true }) })).rejects.toMatchObject({
      status: 403,
      message: "Configuração disponível apenas na versão Web",
    });
  });
});
