import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  transpilePackages: ["@fc/domain"],
  poweredByHeader: false,
  // Imagem Docker mínima (infra/Dockerfile.web); a raiz do monorepo é incluída no tracing
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // Fotografias de faturas passam pelas server actions (já reduzidas no telemóvel, mas PDFs podem ser maiores)
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }, {
      // O service worker tem de ser sempre o mais recente
      source: "/sw.js",
      headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }],
    }];
  },
};
export default config;
