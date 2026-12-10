import { ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { QuickEntry } from "@/components/quick-entry";
import { useMe, useTransaction } from "@/lib/queries";

/** Novo movimento, ou edição quando recebe ?id= */
export default function Add() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <SafeAreaView style={{ flex: 1 }}>{id ? <Edit id={id} /> : <QuickEntry onDone={() => router.back()} />}</SafeAreaView>;
}

function Edit({ id }: { id: string }) {
  const tx = useTransaction(id);
  const me = useMe();
  if (!tx.data || !me.data) return <ActivityIndicator style={{ marginTop: 80 }} />;
  const d = tx.data;
  const mine = d.splits?.find((s: any) => s.userId === me.data.me.id);
  return (
    <QuickEntry
      editId={id}
      initial={{ type: d.type, amount: Number(d.amount), categoryId: d.categoryId, merchantName: d.merchant?.name ?? d.description, shared: d.isShared, pctMe: mine ? Number(mine.percentage) : 50 }}
      onDone={() => router.back()}
    />
  );
}
