import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { QuickEntry, Draft } from "@/components/quick-entry";
import { t } from "@/lib/theme";

/** O utilizador valida os dados extraídos; a fatura fica anexada ao movimento. */
export default function Confirm() {
  const { draft } = useLocalSearchParams<{ draft: string }>();
  const d: Draft = JSON.parse(draft ?? "{}");
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
        <Text style={{ fontSize: t.font.h2, fontWeight: "600", color: t.ink }}>Confirmar fatura</Text>
        <Text style={{ color: t.ink2 }}>
          {d.merchantName ?? "Comerciante não identificado"} · {d.date ?? "sem data"}
          {d.ocrConfidence != null && d.ocrConfidence < 0.8 ? "  ·  ⚠︎ verifique o valor" : ""}
        </Text>
      </View>
      <QuickEntry initial={{ ...d, source: "OCR" }} onDone={() => router.dismissTo("/")} />
    </SafeAreaView>
  );
}
