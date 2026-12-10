import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { QuickEntry } from "@/components/quick-entry";

export default function Add() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <QuickEntry onDone={() => router.back()} />
    </SafeAreaView>
  );
}
