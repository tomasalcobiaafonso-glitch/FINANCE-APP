import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Lock } from "lucide-react-native";
import { useDeleteTransaction, useMe, useTransaction } from "@/lib/queries";
import { eur, t } from "@/lib/theme";

const METHOD: Record<string, string> = { DEBIT_CARD: "Cartão de débito", CREDIT_CARD: "Cartão de crédito", MB_WAY: "MB WAY", MULTIBANCO: "Multibanco", TRANSFER: "Transferência", DIRECT_DEBIT: "Débito direto", CASH: "Numerário", OTHER: "Outro" };

export default function Movimento() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useTransaction(id);
  const me = useMe();
  const del = useDeleteTransaction();
  if (!tx.data) return <ActivityIndicator style={{ marginTop: 80 }} />;
  const d = tx.data;
  const names: Record<string, string> = { [me.data?.me?.id]: me.data?.me?.name, [me.data?.partner?.id]: me.data?.partner?.name };

  const confirmDelete = () =>
    Alert.alert("Apagar movimento?", "Pode ser recuperado na Web durante 30 dias.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Apagar", style: "destructive", onPress: async () => { await del.mutateAsync(id); router.back(); } },
    ]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Text style={{ color: t.ink2 }}>{d.merchant?.name ?? d.description ?? d.category?.name}</Text>
        <Text style={{ fontSize: 40, fontWeight: "700", color: d.type === "INCOME" ? t.positive : t.ink, fontVariant: ["tabular-nums"] }}>
          {d.type === "INCOME" ? "+" : "−"}{eur(Number(d.amount))}
        </Text>
        {!d.editable && (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: t.surface2, padding: 12, borderRadius: 12 }}>
            <Lock size={16} color={t.ink2} />
            <Text style={{ color: t.ink2, flex: 1 }}>Registado por {names[d.ownerId] ?? "parceiro(a)"} — apenas leitura.</Text>
          </View>
        )}
        <View style={{ backgroundColor: t.surface, borderRadius: t.radius, borderWidth: 1, borderColor: t.border }}>
          <Field label="Data" value={new Date(d.date).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) + (d.time ? ` · ${d.time}` : "")} />
          <Field label="Categoria" value={d.category ? (d.category.parent ? `${d.category.parent.name} › ${d.category.name}` : d.category.name) : "—"} />
          <Field label="Conta" value={d.account?.name ?? "—"} />
          <Field label="Pagamento" value={d.paymentMethod ? METHOD[d.paymentMethod] : "—"} />
          <Field label="Responsável" value={names[d.paidById ?? d.ownerId] ?? "—"} />
          {d.vatAmount && <Field label="IVA" value={eur(Number(d.vatAmount))} />}
          {d.notes && <Field label="Notas" value={d.notes} />}
        </View>
        {d.isShared && (
          <View style={{ backgroundColor: t.surface, borderRadius: t.radius, borderWidth: 1, borderColor: t.border, padding: 16, gap: 8 }}>
            <Text style={{ fontWeight: "600", color: t.ink }}>Divisão</Text>
            {d.splits.map((s: any) => (
              <View key={s.userId} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: t.ink2 }}>{names[s.userId]} · {Number(s.percentage)}%</Text>
                <Text style={{ fontVariant: ["tabular-nums"], color: t.ink }}>{eur(Number(s.amount))}</Text>
              </View>
            ))}
          </View>
        )}
        {d.documents?.length > 0 && <Text style={{ color: t.ink2 }}>📎 {d.documents.length} documento(s) anexado(s)</Text>}
        {d.editable && (
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable onPress={() => router.push({ pathname: "/add", params: { id } })} style={{ flex: 1, backgroundColor: t.surface2, borderRadius: 14, padding: 14 }}>
              <Text style={{ textAlign: "center", fontWeight: "600", color: t.ink }}>Editar</Text>
            </Pressable>
            <Pressable onPress={confirmDelete} style={{ flex: 1, backgroundColor: "#fdecec", borderRadius: 14, padding: 14 }}>
              <Text style={{ textAlign: "center", fontWeight: "600", color: t.negative }}>Apagar</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", padding: 14, borderBottomWidth: 1, borderBottomColor: t.border, gap: 16 }}>
      <Text style={{ color: t.ink3 }}>{label}</Text>
      <Text style={{ color: t.ink, flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}
