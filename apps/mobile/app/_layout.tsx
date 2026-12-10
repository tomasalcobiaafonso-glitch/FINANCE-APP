import { useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { Stack, router, useSegments } from "expo-router";
import * as LocalAuthentication from "expo-local-authentication";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider, useSession } from "@/lib/session";
import { registerForPush } from "@/lib/push";
import { t } from "@/lib/theme";

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: (n, e: any) => e?.status !== 401 && e?.status !== 403 && n < 2 } } });

/** Bloqueio biométrico (Face ID / Touch ID / impressão digital) ao abrir e após 2 min em background. */
function useBiometricLock(enabled: boolean) {
  const [locked, setLocked] = useState(enabled);
  const unlock = async () => {
    const enrolled = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!enrolled) return setLocked(false);
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Desbloquear Finanças Casal", fallbackLabel: "Usar código" });
    if (r.success) setLocked(false);
  };
  useEffect(() => {
    if (!enabled) return setLocked(false);
    setLocked(true);
    unlock();
    let bgAt = 0;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") bgAt = Date.now();
      if (s === "active" && bgAt && Date.now() - bgAt > 120_000) { setLocked(true); unlock(); }
    });
    return () => sub.remove();
  }, [enabled]);
  return { locked, unlock };
}

function Gate() {
  const { status } = useSession();
  const segments = useSegments();
  const { locked, unlock } = useBiometricLock(status === "signedIn");

  useEffect(() => {
    if (status === "loading") return;
    const inLogin = segments[0] === "login";
    if (status === "signedOut" && !inLogin) router.replace("/login");
    if (status === "signedIn" && inLogin) router.replace("/");
    if (status === "signedIn") registerForPush().catch(() => {});
  }, [status, segments]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
        <Stack.Screen name="add" options={{ presentation: "modal" }} />
        <Stack.Screen name="movimento/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="notificacoes" options={{ presentation: "modal" }} />
        <Stack.Screen name="scan/index" options={{ presentation: "fullScreenModal" }} />
        <Stack.Screen name="scan/confirm" options={{ presentation: "modal" }} />
      </Stack>
      {(status === "loading" || locked) && (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.bg, alignItems: "center", justifyContent: "center", gap: 16 }}>
          <Text style={{ fontSize: 22, fontWeight: "600", color: t.ink }}>Finanças Casal</Text>
          {locked && (
            <Pressable onPress={unlock} style={{ backgroundColor: t.brand, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 }}>
              <Text style={{ color: "white", fontWeight: "600" }}>Desbloquear</Text>
            </Pressable>
          )}
        </View>
      )}
    </>
  );
}

export default function Root() {
  return (
    <QueryClientProvider client={qc}>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </QueryClientProvider>
  );
}
