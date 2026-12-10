import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { Lock, Paperclip, Users } from "lucide-react-native";
import { useTransactions, View as ViewMode } from "@/lib/queries";
import { groupByDay, Row } from "@/lib/group";
import { eur, t } from "@/lib/theme";

const FILTERS = [
  { k: "all", l: "Tudo" }, { k: "EXPENSE", l: "Despesas" }, { k: "INCOME", l: "Receitas" }, { k: "shared", l: "Partilhadas" }, { k: "doc", l: "Com fatura" },
] as const;

export default function Movimentos() {
  const [view, setView] = useState<ViewMode>("joint");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["k"]>("all");
  const query = useTransactions({
    view, q: search || undefined,
    type: filter === "EXPENSE" || filter === "INCOME" ? filter : undefined,
    shared: filter === "shared" || undefined, hasDocument: filter === "doc" || undefined,
  });
  const rows = useMemo(() => groupByDay(query.data?.pages.flatMap((p) => p.items) ?? []), [query.data]);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <View style={{ paddingHorizontal: 20, gap: 10, paddingBottom: 8 }}>
        <Text style={{ fontSize: t.font.h1, fontWeight: "700", color: t.ink }}>Movimentos</Text>
        <TextInput
          value={q} onChangeText={setQ} onSubmitEditing={() => setSearch(q)} returnKeyType="search" clearButtonMode="while-editing"
          placeholder="Pesquisar comerciante ou nota" style={{ backgroundColor: t.surface2, borderRadius: 12, padding: 12, fontSize: 15 }}
        />
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {(["personal", "partner", "joint"] as const).map((v) => (
            <Chip key={v} active={view === v} label={{ personal: "Eu", partner: "Parceiro(a)", joint: "Conjunta" }[v]} onPress={() => setView(v)} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {FILTERS.map((f) => <Chip key={f.k} small active={filter === f.k} label={f.l} onPress={() => setFilter(f.k)} />)}
        </View>
      </View>
      <FlashList<Row>
        data={rows}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.kind}
        estimatedItemSize={60}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} />}
        onEndReached={() => query.hasNextPage && !query.isFetchingNextPage && query.fetchNextPage()}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={query.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} /> : <Text style={{ textAlign: "center", color: t.ink3, marginTop: 40 }}>Sem movimentos</Text>}
        ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator style={{ margin: 16 }} /> : null}
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 }}>
              <Text style={{ color: t.ink2, fontWeight: "600", textTransform: "capitalize" }}>{item.label}</Text>
              <Text style={{ color: t.ink3, fontVariant: ["tabular-nums"] }}>{eur(item.total)}</Text>
            </View>
          ) : (
            <TxRow tx={item.tx} />
          )
        }
      />
    </SafeAreaView>
  );
}

function TxRow({ tx }: { tx: any }) {
  const income = tx.type === "INCOME";
  return (
    <Pressable onPress={() => router.push(`/movimento/${tx.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 12, backgroundColor: pressed ? t.surface2 : "transparent", gap: 12 })}>
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: tx.category?.color ? `${tx.category.color}22` : t.surface2, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontWeight: "700", color: tx.category?.color ?? t.ink2 }}>{(tx.merchant?.name ?? tx.description ?? tx.category?.name ?? "?").slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: t.ink, fontSize: 15, fontWeight: "500" }}>{tx.merchant?.name ?? tx.description ?? tx.category?.name ?? "Movimento"}</Text>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Text style={{ color: t.ink3, fontSize: t.font.small }}>{tx.category?.name ?? "Sem categoria"}</Text>
          {tx.isShared && <Users size={12} color={t.ink3} />}
          {tx.documents?.length > 0 && <Paperclip size={12} color={t.ink3} />}
          {!tx.editable && <Lock size={12} color={t.ink3} />}
        </View>
      </View>
      <Text style={{ fontVariant: ["tabular-nums"], fontWeight: "600", color: income ? t.positive : t.ink }}>{income ? "+" : "−"}{eur(Number(tx.amount))}</Text>
    </Pressable>
  );
}

function Chip({ label, active, onPress, small }: { label: string; active: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: small ? 10 : 14, paddingVertical: small ? 6 : 8, borderRadius: 999, backgroundColor: active ? t.ink : t.surface2 }}>
      <Text style={{ color: active ? "white" : t.ink2, fontSize: small ? 13 : 14 }}>{label}</Text>
    </Pressable>
  );
}
