import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { api } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true, shouldShowBanner: true, shouldShowList: true }),
});

/** Pede permissão e regista o token Expo na API (alertas de orçamento, etc.). Silencioso se recusado. */
export async function registerForPush() {
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("default", { name: "Alertas", importance: Notifications.AndroidImportance.DEFAULT });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await api("/devices/push-token", { method: "POST", body: JSON.stringify({ token, platform: Platform.OS === "ios" ? "ios" : "android" }) });
  return token;
}
