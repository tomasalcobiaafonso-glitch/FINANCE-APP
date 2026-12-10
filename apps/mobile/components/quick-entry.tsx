import { useMemo, useState } from "react";
import { Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { t, eur } from "@/lib/theme";
import { useCategories, useMe, useSaveTransaction } from "@/lib/queries";

export interface Draft {
  type?: "EXPENSE" | "INCOME";
  amount?: number | null; date?: string | null; time?: string | null; merchantName?: string | null; categoryId?: string; vatAmount?: number | null;
  documentIds?: string[]; source?: "MANUAL" | "OCR"; ocrConfidence?: number;
  shared?: boolean; pctMe?: number;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];

/**
 * Registo em < 10 s: teclado numérico grande → toque numa categoria → Guardar.
 * Também serve para editar (editId) e para confirmar rascunhos de OCR.
 */
export function QuickEntry({ initial, editId, onDone }: { initial?: Draft; editId?: string; onDone: () => void }) {
  const [type, setType] = useState<"EXPENSE" | "INCOME">(initial?.type ?? "EXPENSE");
  const [raw, setRaw] = useState(initial?.amount ? String(initial.amount).replace(".", ",") : "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId);
  const [merchant, setMerchant] = useState(initial?.merchantName ?? "");
  const [shared, setShared] = useState(initial?.shared ?? false);
  const [pctMe, setPctMe] = useState(initial?.pctMe ?? 50);
  const [error, setError] = useState<string>();
  const cats = useCategories();
  const me = useMe();
  const save = useSaveTransaction(editId);

  const amount = Number(raw.replace(",", ".")) || 0;
  const options = useMemo(
    () => (cats.data ?? []).filter((c) => c.kind === type).flatMap((c) => (c.children.length ? c.children : [c])),
    [cats.data, type],
  );

  const press = (k: string) => {
    Haptics.selectionAsync();
    if (k === "⌫") return setRaw((r) => r.slice(0, -1));
    if (k === "," && raw.includes(",")) return;
    if (raw.includes(",") && raw.split(",")[1].length >= 2) return;
    if (raw.replace(",", "").length >= 9) return;
    setRaw((r) => (r === "0" && k !== "," ? k : r + k));
  };

  const submit = async () => {
    if (!amount || !categoryId) return;
    setError(undefined);
    const myId = me.data?.me?.id, partnerId = me.data?.partner?.id;
    const split = type === "EXPENSE" && shared && myId && partnerId ? { [myId]: pctMe, [partnerId]: 100 - pctMe } : undefined;
    try {
      if (editId) {
        await save.mutateAsync({ amount, categoryId, merchantName: merchant || undefined, ...(split ? { split } : initial?.shared && !shared ? { shared: false } : {}) });
      } else {
        await save.mutateAsync({
          type, amount, date: initial?.date ?? new Date().toISOString().slice(0, 10), time: initial?.time ?? undefined, categoryId,
          merchantName: merchant || undefined, vatAmount: initial?.vatAmount ?? undefined, documentIds: initial?.documentIds ?? [],
          source: initial?.source ?? "MANUAL", ocrConfidence: initial?.ocrConfidence, split,
        });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError((e as Error).message);
    }
  };

  return (
    <View style={{ flex: 1, padding: 20, gap: 12 }}>
      {!editId && (
        <View style={{ flexDirection: "row", backgroundColor: t.surface2, borderRadius: 12, padding: 4, alignSelf: "center" }}>
          {(["EXPENSE", "INCOME"] as const).map((k) => (
            <Pressable key={k} onPress={() => { setType(k); setCategoryId(undefined); }} style={{ paddingHorizontal: 18, paddingVertical: 7, borderRadius: 9, backgroundColor: type === k ? t.surface : "transparent" }}>
              <Text style={{ fontWeight: type === k ? "600" : "400", color: type === k ? t.ink : t.ink2 }}>{k === "EXPENSE" ? "Despesa" : "Receita"}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Text accessibilityRole="header" style={{ fontSize: 48, fontWeight: "700", textAlign: "center", color: type === "INCOME" ? t.positive : t.ink, fontVariant: ["tabular-nums"] }}>
        {raw ? `${raw} €` : eur(0)}
      </Text>
      <TextInput value={merchant} onChangeText={setMerchant} placeholder={type === "INCOME" ? "Origem (opcional)" : "Comerciante (opcional)"} style={{ backgroundColor: t.surface2, borderRadius: 12, padding: 12, fontSize: 16 }} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
        {options.map((c) => (
          <Pressable key={c.id} onPress={() => setCategoryId(c.id)} accessibilityState={{ selected: categoryId === c.id }} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: categoryId === c.id ? t.ink : t.surface2 }}>
            <Text style={{ color: categoryId === c.id ? "white" : t.ink }}>{c.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {type === "EXPENSE" && (
        <>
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
        </>
      )}

      {error && <Text style={{ color: t.negative, textAlign: "center" }}>{error}</Text>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: "auto" }}>
        {KEYS.map((k) => (
          <Pressable key={k} onPress={() => press(k)} accessibilityLabel={k === "⌫" ? "Apagar" : k} style={{ width: "33.33%", paddingVertical: 15 }}>
            <Text style={{ textAlign: "center", fontSize: 26, color: t.ink }}>{k}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable disabled={!amount || !categoryId || save.isPending} onPress={submit} style={{ backgroundColor: amount && categoryId ? t.brand : t.ink3, borderRadius: 14, paddingVertical: 16 }}>
        <Text style={{ textAlign: "center", color: "white", fontWeight: "700", fontSize: 17 }}>{save.isPending ? "A guardar…" : editId ? "Guardar alterações" : "Guardar"}</Text>
      </Pressable>
    </View>
  );
}
