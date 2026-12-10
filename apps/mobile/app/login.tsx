import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import * as Device from "expo-device";
import { login, verifyMfa } from "@/lib/api";
import { useSession } from "@/lib/session";
import { t } from "@/lib/theme";

const input = { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: 12, padding: 14, fontSize: 16, color: t.ink } as const;

export default function Login() {
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      if (mfaToken) {
        const r = await verifyMfa(mfaToken, code.trim());
        return await signIn(r.accessToken, r.refreshToken);
      }
      const r = await login(email.trim(), password, Device.deviceName ?? undefined);
      if (r.mfaRequired) setMfaToken(r.mfaToken);
      else await signIn(r.accessToken, r.refreshToken);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12, backgroundColor: t.bg }}>
      <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: t.brand, alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700" }}>€</Text>
      </View>
      <Text style={{ fontSize: t.font.h1, fontWeight: "700", color: t.ink }}>{mfaToken ? "Código de verificação" : "Entrar"}</Text>
      {mfaToken ? (
        <>
          <Text style={{ color: t.ink2 }}>Introduza o código da sua app de autenticação ou um código de recuperação.</Text>
          <TextInput value={code} onChangeText={setCode} placeholder="123456" keyboardType="number-pad" textContentType="oneTimeCode" autoFocus style={input} />
        </>
      ) : (
        <>
          <TextInput value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" keyboardType="email-address" textContentType="username" autoComplete="email" style={input} />
          <TextInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry textContentType="password" autoComplete="password" style={input} />
        </>
      )}
      {error && <Text style={{ color: t.negative }}>{error}</Text>}
      <Pressable onPress={submit} disabled={busy} style={{ backgroundColor: t.brand, borderRadius: 14, paddingVertical: 16, marginTop: 8, opacity: busy ? 0.7 : 1 }}>
        {busy ? <ActivityIndicator color="white" /> : <Text style={{ textAlign: "center", color: "white", fontWeight: "700", fontSize: 16 }}>{mfaToken ? "Verificar" : "Entrar"}</Text>}
      </Pressable>
      {mfaToken && <Pressable onPress={() => { setMfaToken(null); setCode(""); }}><Text style={{ textAlign: "center", color: t.ink2, marginTop: 8 }}>Voltar</Text></Pressable>}
      {!mfaToken && <Text style={{ textAlign: "center", color: t.ink3, marginTop: 8, fontSize: t.font.small }}>Esqueceu a password? Recupere-a na versão Web.</Text>}
    </KeyboardAvoidingView>
  );
}
