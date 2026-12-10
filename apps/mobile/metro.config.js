// Monorepo com node-linker=hoisted: a raiz tem React 19 (web) e a app móvel usa React 18 (Expo SDK 52),
// instalado em apps/mobile/node_modules. Forçamos o Metro a usar sempre essa cópia para não haver dois Reacts no bundle.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (name === "react" || name.startsWith("react/")) {
    return { type: "sourceFile", filePath: require.resolve(name, { paths: [__dirname] }) };
  }
  return upstream ? upstream(ctx, name, platform) : ctx.resolveRequest(ctx, name, platform);
};
config.watchFolders = [path.resolve(__dirname, "../..")];
module.exports = config;
