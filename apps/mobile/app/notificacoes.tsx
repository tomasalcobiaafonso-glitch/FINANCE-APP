import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { t } from "@/lib/theme";

export default function Notificacoes() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["notifications"], queryFn: () => api<any[]>("/notifications") });
  const readAll = useMutation({ mutationFn: () => api("/notifications/read-all", { method: "POST" }), onSettled: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: t.font.h1, fontWeight: "700", color: t.ink }}>Notificações</Text>
          <Pressable onPress={() => readAll.mutate()}><Text style={{ color: t.brand }}>Marcar lidas</Text></Pressable>
        </View>
        {list.data?.length === 0 && <Text style={{ color: t.ink3 }}>Sem notificações.</Text>}
        {list.data?.map((n) => (
          <View key={n.id} style={{ backgroundColor: n.readAt ? t.surface : t.brandSoft, borderRadius: 12, padding: 14, gap: 4 }}>
            <Text style={{ fontWeight: "600", color: t.ink }}>{n.kind === "budget.threshold" ? "⚠︎ " : ""}{n.title}</Text>
            <Text style={{ color: t.ink2 }}>{n.body}</Text>
            <Text style={{ color: t.ink3, fontSize: 12 }}>{new Date(n.createdAt).toLocaleString("pt-PT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
