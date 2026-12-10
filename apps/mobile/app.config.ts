import type { ExpoConfig, ConfigContext } from "expo/config";

/**
 * Configuração dinâmica sobre app.json: a variante "staging" (perfil EAS staging) instala-se lado a lado com a de produção,
 * com nome e identificadores próprios, para testar no TestFlight / Play (teste interno) sem tocar nos dados reais.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const staging = process.env.APP_VARIANT === "staging";
  const id = staging ? "pt.financascasal.app.staging" : "pt.financascasal.app";
  return {
    ...(config as ExpoConfig),
    name: staging ? "Finanças Casal (staging)" : config.name!,
    ios: { ...config.ios, bundleIdentifier: id },
    android: { ...config.android, package: id },
    extra: { ...config.extra, eas: { projectId: process.env.EAS_PROJECT_ID ?? config.extra?.eas?.projectId } },
  };
};
