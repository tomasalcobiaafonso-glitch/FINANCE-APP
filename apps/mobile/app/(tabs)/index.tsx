import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Bell, Plus } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useDaily, useMe, useMonthly, useSettlement } from "@/lib/queries";
import { eur, t } from "@/lib/theme";

const VIEWS = [{ v: "personal", l: "Eu" }, { v: "partner", l: "Parceiro(a)" }, { v: "joint", l: "Conjunta" }] as const;

export default function Home() {
  const [view, setView] = useState<(typeof VIEWS)[number]["v"]>("joint");
  const me = useMe();
  const daily = useDaily(view);
  const monthly = useMonthly(view);
  const settlement = useSettlement();
  const m = monthly.data?.current;
  const unread = useQuery({ queryKey: ["notifications", "unread"], queryFn: () => api<any[]>("/notifications?unread=true") });

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} refreshControl={<RefreshControl refreshing={daily.isFetching} onRefresh={() => { daily.refetch(); monthly.refetch(); }} />}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: t.ink2 }}>Olá, {me.data?.me?.name ?? "…"}</Text>
          <Pressable onPress={() => router.push("/notificacoes")} accessibilityLabel="Notificações" hitSlop={12}>
            <Bell color={t.ink} size={22} />
            {!!unread.data?.length && <View style={{ position: "absolute", top: -2, right: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: t.negative }} />}
          </Pressable>
        </View>

        <View style={{ flexDirection: "row", backgroundColor: t.surface2, borderRadius: 12, padding: 4 }}>
          {VIEWS.map((o) => (
            <Pressable key={o.v} onPress={() => setView(o.v)} style={{ flex: 1, paddingVertical: 8, borderRadius: 9, backgroundColor: view === o.v ? t.surface : "transparent" }}>
              <Text style={{ textAlign: "center", fontWeight: view === o.v ? "600" : "400", color: view === o.v ? t.ink : t.ink2 }}>{o.l}</Text>
            </Pressable>
          ))}
        </View>

        <View>
          <Text style={{ color: t.ink2, fontSize: t.font.small }}>Saldo atual</Text>
          <Text style={{ fontSize: t.font.hero, fontWeight: "700", color: t.ink, fontVariant: ["tabular-nums"] }}>{eur(daily.data?.balance ?? 0)}</Text>
          <Text style={{ color: t.ink2 }}>Hoje: −{eur(daily.data?.spentToday ?? 0)} · +{eur(daily.data?.earnedToday ?? 0)}</Text>
        </View>

        <View style={{ flexDirection: "row", gap: 12 }}>
          <Tile label="Receitas" value={eur(m?.income ?? 0)} />
          <Tile label="Despesas" value={eur(m?.expenses ?? 0)} />
        </View>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Tile label="Poupança" value={eur(m?.savings ?? 0)} />
          <Tile label="Investido" value={eur(m?.invested ?? 0)} />
        </View>

        {settlement.data && (
          <View style={{ backgroundColor: t.brandSoft, borderRadius: t.radius, padding: 16 }}>
            <Text style={{ color: t.ink2, fontSize: t.font.small }}>Acertos</Text>
            <Text style={{ color: t.ink, fontSize: t.font.h2, fontWeight: "600", marginTop: 4 }}>{settlement.data.message[0]}</Text>
          </View>
        )}

        {daily.data?.alerts?.map((a: any) => (
          <View key={a.id} style={{ borderRadius: t.radius, borderWidth: 1, borderColor: t.border, padding: 14, backgroundColor: t.surface }}>
            <Text style={{ fontWeight: "600", color: t.warning }}>⚠︎ {a.title}</Text>
            <Text style={{ color: t.ink2 }}>{a.body}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Adição rápida manual */}
      <Pressable accessibilityLabel="Novo movimento" onPress={() => router.push("/add")} style={{ position: "absolute", right: 20, bottom: 20, width: 52, height: 52, borderRadius: 26, backgroundColor: t.ink, alignItems: "center", justifyContent: "center" }}>
        <Plus color="white" size={24} />
      </Pressable>
    </SafeAreaView>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: t.surface, borderRadius: t.radius, borderWidth: 1, borderColor: t.border, padding: 14 }}>
      <Text style={{ color: t.ink2, fontSize: t.font.small }}>{label}</Text>
      <Text style={{ color: t.ink, fontSize: t.font.h2, fontWeight: "600", marginTop: 6, fontVariant: ["tabular-nums"] }}>{value}</Text>
    </View>
  );
}
