import { Pressable, View } from "react-native";
import { Tabs, router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Home, List, Camera, Target, Scale } from "lucide-react-native";
import { t } from "@/lib/theme";

/** Barra inferior com o botão "Fotografar Fatura" central, sempre visível. */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: t.ink, tabBarInactiveTintColor: t.ink3, tabBarStyle: { height: 88, borderTopColor: t.border } }}>
      <Tabs.Screen name="index" options={{ title: "Início", tabBarIcon: ({ color }) => <Home color={color} size={22} /> }} />
      <Tabs.Screen name="movimentos" options={{ title: "Movimentos", tabBarIcon: ({ color }) => <List color={color} size={22} /> }} />
      <Tabs.Screen
        name="scan-tab"
        options={{
          title: "",
          tabBarButton: () => (
            <View style={{ flex: 1, alignItems: "center" }}>
              <Pressable
                accessibilityLabel="Fotografar Fatura"
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/scan"); }}
                style={{ marginTop: -18, width: 62, height: 62, borderRadius: 31, backgroundColor: t.brand, alignItems: "center", justifyContent: "center", shadowColor: t.brand, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}
              >
                <Camera color="white" size={26} />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen name="objetivos" options={{ title: "Objetivos", tabBarIcon: ({ color }) => <Target color={color} size={22} /> }} />
      <Tabs.Screen name="casal" options={{ title: "Casal", tabBarIcon: ({ color }) => <Scale color={color} size={22} /> }} />
    </Tabs>
  );
}
