import { Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "@/lib/theme";

// TODO fase 1: lista com FlashList + pesquisa (ver docs/05-wireframes.md)
export default function Screen() {
  return (
    <SafeAreaView style={{ flex: 1, padding: 20 }}>
      <Text style={{ fontSize: t.font.h1, fontWeight: "700", color: t.ink, textTransform: "capitalize" }}>movimentos</Text>
    </SafeAreaView>
  );
}
