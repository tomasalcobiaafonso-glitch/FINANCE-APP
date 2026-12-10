import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Finanças Casal",
    short_name: "Finanças",
    description: "As nossas despesas, orçamentos e objetivos",
    lang: "pt-PT",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f7f5",
    theme_color: "#4f46e5",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Pressão longa no ícone da app → atalhos
    shortcuts: [
      { name: "Nova despesa", short_name: "Despesa", url: "/?novo=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Faturas", url: "/documentos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
