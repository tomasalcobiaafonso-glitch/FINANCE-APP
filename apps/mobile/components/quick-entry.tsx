import { useMemo, useState } from "react";
import { Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { t, eur } from "@/lib/theme";
import { useCategories, useCreateTransaction, useMe } from "@/lib/queries";

export interface Draft {
  amount?: number | null; date?: string | null; merchantName?: string | null; categoryId?: string; vatAmount?: number | null;
  documentIds?: string[]; source?: "MANUAL" | "OCR"; ocrConfidence?: number;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];

/**
 * Registo em < 10 s: teclado numérico grande → toque numa categoria (ordenadas por uso) → Guardar.
 * Tudo o resto (conta, nota, divisão) tem predefinições inteligentes.
 */
export function QuickEntry({ initial, onDone }: { initial?: Draft; onDone: () => void }) {
  const [raw, setRaw] = useState(initial?.amount ? String(initial.amount).replace(".", ",") : "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId);
  const [merchant, setMerchant] = useState(initial?.merchantName ?? "");
  const [shared, setShared] = useState(false);
  const [pctMe, setPctMe] = useState(50);
  const cats = useCategories();
  const me = useMe();
  const create = useCreateTransaction();

  const amount = Number(raw.replace(",", ".")) || 0;
  const subcats = useMemo(() => (cats.data ?? []).filter((c) => c.kind === "EXPENSE").flatMap((c) => (c.children.length ? c.children : [c])), [cats.data]);

  const press = (k: string) => {
    Haptics.selectionAsync();
    if (k === "⌫") return setRaw((r) => r.slice(0, -1));
    if (k === "," && raw.includes(",")) return;
    if (raw.includes(",") && raw.split(",")[1].length >= 2) return;
    setRaw((r) => (r === "0" && k !== "," ? k : r + k));
  };

  const save = async () => {
    if (!amount || !categoryId) return;
    const myId = me.data?.me?.id, partnerId = me.data?.partner?.id;
    await create.mutateAsync({
      type: "EXPENSE", amount, date: initial?.date ?? new Date().toISOString().slice(0, 10), categoryId,
      merchantName: merchant || undefined, vatAmount: initial?.vatAmount ?? undefined, documentIds: initial?.documentIds ?? [],
      source: initial?.source ?? "MANUAL", ocrConfidence: initial?.ocrConfidence,
      split: shared && myId && partnerId ? { [myId]: pctMe, [partnerId]: 100 - pctMe } : undefined,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onDone();
  };

  return (
    <View style={{ flex: 1, padding: 20, gap: 14 }}>
      <Text accessibilityRole="header" style={{ fontSize: 48, fontWeight: "700", textAlign: "center", color: t.ink, fontVariant: ["tabular-nums"] }}>
        {raw ? `${raw} €` : eur(0)}
      </Text>
      <TextInput value={merchant} onChangeText={setMerchant} placeholder="Comerciante (opcional)" style={{ backgroundColor: t.surface2, borderRadius: 12, padding: 12, fontSize: 16 }} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
        {subcats.map((c) => (
          <Pressable key={c.id} onPress={() => setCategoryId(c.id)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: categoryId === c.id ? t.ink : t.surface2 }}>
            <Text style={{ color: categoryId === c.id ? "white" : t.ink }}>{c.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: t.ink }}>Despesa partilhada</Text>
        <Switch value={shared} onValueChange={setShared} />
      </View>
      {shared && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[50, 60, 70, 100].map((p) => (
            <Pressable key={p} onPress={() => setPctMe(p)} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: pctMe === p ? t.brandSoft : t.surface2 }}>
              <Text style={{ textAlign: "center", color: pctMe === p ? t.brand : t.ink2, fontWeight: "600" }}>{p}/{100 - p}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: "auto" }}>
        {KEYS.map((k) => (
          <Pressable key={k} onPress={() => press(k)} style={{ width: "33.33%", paddingVertical: 16 }}>
            <Text style={{ textAlign: "center", fontSize: 26, color: t.ink }}>{k}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable disabled={!amount || !categoryId || create.isPending} onPress={save} style={{ backgroundColor: amount && categoryId ? t.brand : t.ink3, borderRadius: 14, paddingVertical: 16 }}>
        <Text style={{ textAlign: "center", color: "white", fontWeight: "700", fontSize: 17 }}>{create.isPending ? "A guardar…" : "Guardar"}</Text>
      </Pressable>
    </View>
  );
}
