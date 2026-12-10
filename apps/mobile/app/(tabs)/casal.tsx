import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useBudgetStatus, useBudgets, useMe, useNetWorth, useSettle, useSettlement } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { eur, t } from "@/lib/theme";

const LEVEL = { ok: { c: t.brand, l: "Dentro do plano" }, warning: { c: t.warning, l: "Atenção" }, danger: { c: t.warning, l: "Perto do limite" }, exceeded: { c: t.negative, l: "Excedido" } } as const;

export default function Casal() {
  const me = useMe();
  const s = useSettlement();
  const nw = useNetWorth();
  const budgets = useBudgets();
  const settle = useSettle();
  const { signOut } = useSession();
  const now = new Date();
  const current = budgets.data?.find((b) => b.period === "MONTHLY" && b.year === now.getFullYear() && b.month === now.getMonth() + 1 && b.scope === "JOINT");
  const status = useBudgetStatus(current?.id);
  const myId = me.data?.me?.id;
  const iOwe = s.data?.debts?.find((d: any) => d.from === myId);

  const registerSettlement = () =>
    iOwe &&
    Alert.alert("Registar acerto", `Confirma que pagou ${eur(iOwe.amount)} a ${me.data?.partner?.name}? (a app não transfere dinheiro)`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Confirmar", onPress: () => settle.mutate({ toUserId: iOwe.to, amount: iOwe.amount }) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} refreshControl={<RefreshControl refreshing={s.isRefetching} onRefresh={() => { s.refetch(); nw.refetch(); status.refetch(); }} />}>
        <Text style={{ fontSize: t.font.h1, fontWeight: "700", color: t.ink }}>Casal</Text>

        <View style={{ backgroundColor: t.brandSoft, borderRadius: t.radius, padding: 16, gap: 10 }}>
          <Text style={{ color: t.ink2, fontSize: t.font.small }}>Acertos</Text>
          <Text style={{ color: t.ink, fontSize: t.font.h2, fontWeight: "700" }}>{s.data?.message?.[0] ?? "…"}</Text>
          {s.data && (
            <View style={{ flexDirection: "row", gap: 12 }}>
              {s.data.users.map((u: any) => (
                <View key={u.id} style={{ flex: 1 }}>
                  <Text style={{ color: t.ink2, fontSize: t.font.small }}>{u.name}</Text>
                  <Text style={{ color: t.ink, fontVariant: ["tabular-nums"] }}>pagou {eur(s.data.paid[u.id])}</Text>
                  <Text style={{ color: t.ink3, fontVariant: ["tabular-nums"], fontSize: t.font.small }}>parte {eur(s.data.share[u.id])}</Text>
                </View>
              ))}
            </View>
          )}
          {iOwe && (
            <Pressable onPress={registerSettlement} style={{ backgroundColor: t.brand, borderRadius: 12, padding: 12 }}>
              <Text style={{ color: "white", textAlign: "center", fontWeight: "600" }}>Já paguei {eur(iOwe.amount)}</Text>
            </Pressable>
          )}
        </View>

        <View style={{ backgroundColor: t.surface, borderRadius: t.radius, borderWidth: 1, borderColor: t.border, padding: 16 }}>
          <Text style={{ color: t.ink2, fontSize: t.font.small }}>Património líquido conjunto</Text>
          <Text style={{ fontSize: 30, fontWeight: "700", color: t.ink, fontVariant: ["tabular-nums"] }}>{eur(nw.data?.netWorth ?? 0)}</Text>
          <Text style={{ color: t.ink3, fontSize: t.font.small }}>Ativos {eur(nw.data?.assets?.total ?? 0)} · Passivos {eur(nw.data?.liabilities?.total ?? 0)}</Text>
        </View>

        <View style={{ backgroundColor: t.surface, borderRadius: t.radius, borderWidth: 1, borderColor: t.border, padding: 16, gap: 12 }}>
          <Text style={{ fontWeight: "600", color: t.ink }}>Orçamento conjunto do mês</Text>
          {!current && <Text style={{ color: t.ink3 }}>Sem orçamento para este mês. Crie-o na versão Web.</Text>}
          {status.data?.lines.map((l: any) => (
            <View key={l.categoryId} style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: t.ink }}>{l.category}</Text>
                <Text style={{ color: t.ink2, fontVariant: ["tabular-nums"] }}>{eur(l.actual)} / {eur(l.planned)}</Text>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface2, overflow: "hidden" }}>
                <View style={{ width: `${Math.min(100, l.usedPct)}%`, height: "100%", backgroundColor: LEVEL[l.level as keyof typeof LEVEL].c }} />
              </View>
              <Text style={{ color: LEVEL[l.level as keyof typeof LEVEL].c, fontSize: 12 }}>{l.usedPct.toLocaleString("pt-PT")}% · {LEVEL[l.level as keyof typeof LEVEL].l}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={signOut} style={{ padding: 14 }}><Text style={{ textAlign: "center", color: t.negative }}>Terminar sessão</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
