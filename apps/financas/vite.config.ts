import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { emojis } from "./build/emojis";
import { logos } from "./build/logos";

/**
 * Service worker da app do telemóvel: guarda TODOS os ficheiros da app para funcionar sem internet
 * (os dados vivem no telemóvel; a internet só é precisa para a primeira instalação e atualizações).
 */
function serviceWorker(): Plugin {
  return {
    name: "fc-service-worker",
    apply: "build",
    generateBundle(_, bundle) {
      // Só o que a página do telemóvel carrega: o seu chunk de entrada, os imports e o CSS (recursivamente)
      const files = new Set<string>();
      const visitar = (nome: string) => {
        const c = bundle[nome];
        if (!c || files.has(nome)) return;
        files.add(nome);
        if (c.type === "chunk") {
          c.imports.forEach(visitar);
          c.dynamicImports.forEach(visitar); // estilos de emoji, carregados só quando escolhidos
          c.viteMetadata?.importedCss.forEach((f) => files.add(f));
          c.viteMetadata?.importedAssets.forEach((f) => files.add(f));
        }
      };
      for (const c of Object.values(bundle)) if (c.type === "chunk" && c.isEntry && c.facadeModuleId?.replace(/\\/g, "/").endsWith("telemovel/index.html")) visitar(c.fileName);
      if (!files.size) this.error("Service worker: não encontrei o chunk da página do telemóvel");
      const versao = Date.now().toString(36);
      const modelo = readFileSync(resolve(__dirname, "src/telemovel/sw.template.js"), "utf8");
      // O SW vive em /telemovel/: os caminhos ficam relativos à raiz do site
      const lista = JSON.stringify(["../telemovel/", ...[...files].map((f) => `../${f}`), "../icons/icon-192.png", "../icons/icon-512.png", "../icons/maskable-512.png"]);
      this.emitFile({ type: "asset", fileName: "telemovel/sw.js", source: modelo.replace("__VERSAO__", versao).replace("__FICHEIROS__", lista) });
    },
  };
}

export default defineConfig({
  // Caminhos relativos: funciona em qualquer endereço (GitHub Pages em /<repositório>/, disco local…)
  base: "./",
  plugins: [react(), tailwindcss(), emojis(__dirname), logos(), serviceWorker()],
  resolve: { alias: { "@": resolve(__dirname, "src") } },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        inicio: resolve(__dirname, "index.html"),
        telemovel: resolve(__dirname, "telemovel/index.html"),
        pc: resolve(__dirname, "pc/index.html"),
      },
    },
  },
  define: { __APP_VERSAO__: JSON.stringify(JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf8")).version) },
});
