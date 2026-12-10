import { useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useContribute, useGoals } from "@/lib/queries";
import { eur, t } from "@/lib/theme";

export default function Objetivos() {
  const goals = useGoals();
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} refreshControl={<RefreshControl refreshing={goals.isRefetching} onRefresh={() => goals.refetch()} />}>
        <Text style={{ fontSize: t.font.h1, fontWeight: "700", color: t.ink }}>Objetivos</Text>
        {goals.data?.length === 0 && <Text style={{ color: t.ink3 }}>Ainda sem objetivos. Crie-os na versão Web.</Text>}
        {goals.data?.map((g) => <GoalCard key={g.id} g={g} />)}
      </ScrollView>
    </SafeAreaView>
  );
}

function GoalCard({ g }: { g: any }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const contribute = useContribute(g.id);
  const p = g.progress;
  const projected = p.projectedDate ? new Date(p.projectedDate).toLocaleDateString("pt-PT", { month: "short", year: "numeric" }) : null;
  const submit = async () => {
    const v = Number(raw.replace(",", "."));
    if (!v) return;
    try { await contribute.mutateAsync(v); setRaw(""); setOpen(false); } catch (e) { Alert.alert("Não foi possível", (e as Error).message); }
  };
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: t.radius, borderWidth: 1, borderColor: t.border, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontWeight: "600", color: t.ink, fontSize: 16 }}>{g.name}</Text>
        <Text style={{ fontWeight: "700", color: t.ink, fontVariant: ["tabular-nums"] }}>{p.pct.toLocaleString("pt-PT")}%</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: t.surface2, overflow: "hidden" }} accessibilityRole="progressbar" accessibilityValue={{ now: p.pct, min: 0, max: 100 }}>
        <View style={{ width: `${Math.min(100, p.pct)}%`, height: "100%", backgroundColor: p.pct >= 100 ? t.positive : t.brand, borderRadius: 4 }} />
      </View>
      <Text style={{ color: t.ink2, fontVariant: ["tabular-nums"] }}>{eur(Number(g.currentAmount))} de {eur(Number(g.targetAmount))}</Text>
      <Text style={{ color: t.ink3, fontSize: t.font.small }}>
        Faltam {eur(p.remaining)}
        {projected ? ` · previsto ${projected}` : ""}
        {p.requiredMonthly ? ` · ${eur(p.requiredMonthly)}/mês para cumprir a data` : ""}
      </Text>
      {open ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput value={raw} onChangeText={setRaw} keyboardType="decimal-pad" placeholder="Valor" autoFocus style={{ flex: 1, backgroundColor: t.surface2, borderRadius: 10, padding: 10 }} />
          <Pressable onPress={submit} style={{ backgroundColor: t.brand, borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" }}>
            <Text style={{ color: "white", fontWeight: "600" }}>{contribute.isPending ? "…" : "Adicionar"}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setOpen(true)}><Text style={{ color: t.brand, fontWeight: "600" }}>+ Contribuir</Text></Pressable>
      )}
    </View>
  );
}
