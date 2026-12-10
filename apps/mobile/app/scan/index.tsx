import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import { router } from "expo-router";
import { X } from "lucide-react-native";
import { api } from "@/lib/api";
import { t } from "@/lib/theme";

/** Fotografar Fatura: captura → compressão → upload → OCR (servidor) → ecrã de confirmação. */
export default function Scan() {
  const cam = useRef<CameraView>(null);
  const [perm, request] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (!perm) return null;
  if (!perm.granted)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
        <Text style={{ textAlign: "center", color: t.ink }}>Precisamos da câmara para digitalizar faturas.</Text>
        <Pressable onPress={request} style={{ backgroundColor: t.brand, padding: 14, borderRadius: 12 }}><Text style={{ color: "white" }}>Permitir câmara</Text></Pressable>
      </View>
    );

  const capture = async () => {
    try {
      setBusy(true);
      const photo = await cam.current!.takePictureAsync({ quality: 0.9, skipProcessing: false });
      // 1600px de largura chega para OCR e reduz o upload para ~300 KB
      const img = await ImageManipulator.manipulateAsync(photo!.uri, [{ resize: { width: 1600 } }], { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG });
      const form = new FormData();
      form.append("file", { uri: img.uri, name: "fatura.jpg", type: "image/jpeg" } as any);
      form.append("type", "RECEIPT");
      const r = await api<any>("/documents/scan", { method: "POST", body: form });
      router.replace({ pathname: "/scan/confirm", params: { draft: JSON.stringify(r.draft ?? { documentIds: [r.document.id] }) } });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "black" }}>
      <CameraView ref={cam} style={{ flex: 1 }} facing="back" />
      {/* Guia de enquadramento */}
      <View pointerEvents="none" style={{ position: "absolute", top: "12%", left: "8%", right: "8%", bottom: "22%", borderWidth: 2, borderColor: "rgba(255,255,255,0.7)", borderRadius: 18 }} />
      <Pressable onPress={() => router.back()} style={{ position: "absolute", top: 60, left: 20 }} accessibilityLabel="Fechar"><X color="white" size={28} /></Pressable>
      <View style={{ position: "absolute", bottom: 50, width: "100%", alignItems: "center", gap: 12 }}>
        {error && <Text style={{ color: "#ffb4b4" }}>{error}</Text>}
        <Text style={{ color: "white" }}>{busy ? "A ler a fatura…" : "Enquadre a fatura e toque para fotografar"}</Text>
        <Pressable disabled={busy} onPress={capture} accessibilityLabel="Fotografar" style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: "white", alignItems: "center", justifyContent: "center" }}>
          {busy ? <ActivityIndicator color="white" /> : <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: "white" }} />}
        </Pressable>
      </View>
    </View>
  );
}
