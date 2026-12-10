import { useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { Stack } from "expo-router";
import * as LocalAuthentication from "expo-local-authentication";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { t } from "@/lib/theme";

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

/** Bloqueio biométrico (Face ID / Touch ID / impressão digital) ao abrir e após 2 min em background. */
function useBiometricLock() {
  const [locked, setLocked] = useState(true);
  const unlock = async () => {
    const has = await LocalAuthentication.hasHardwareAsync();
    if (!has) return setLocked(false);
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Desbloquear Finanças Casal", fallbackLabel: "Usar código" });
    if (r.success) setLocked(false);
  };
  useEffect(() => {
    unlock();
    let bgAt = 0;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") bgAt = Date.now();
      if (s === "active" && bgAt && Date.now() - bgAt > 120_000) { setLocked(true); unlock(); }
    });
    return () => sub.remove();
  }, []);
  return { locked, unlock };
}

export default function Root() {
  const { locked, unlock } = useBiometricLock();
  return (
    <QueryClientProvider client={qc}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: "modal" }} />
        <Stack.Screen name="scan/index" options={{ presentation: "fullScreenModal" }} />
        <Stack.Screen name="scan/confirm" options={{ presentation: "modal" }} />
      </Stack>
      {locked && (
        <View style={{ position: "absolute", inset: 0, backgroundColor: t.bg, alignItems: "center", justifyContent: "center", gap: 16 }}>
          <Text style={{ fontSize: 22, fontWeight: "600", color: t.ink }}>Finanças Casal</Text>
          <Pressable onPress={unlock} style={{ backgroundColor: t.brand, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 }}>
            <Text style={{ color: "white", fontWeight: "600" }}>Desbloquear</Text>
          </Pressable>
        </View>
      )}
    </QueryClientProvider>
  );
}
