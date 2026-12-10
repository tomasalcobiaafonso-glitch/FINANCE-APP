/** Emoji por categoria (pelo slug) — ícones grandes e reconhecíveis nos botões do registo rápido. */
const EMOJI: Record<string, string> = {
  salario: "💼", premio: "🏆", freelance: "💻", dividendos: "📈", juros: "💹", "rendimentos-imobiliarios": "🏘️", "reembolso-irs": "🧾", "venda-ativos": "🏷️", "outros-receita": "➕",
  habitacao: "🏠", "credito-habitacao": "🏦", renda: "🔑", condominio: "🏢", agua: "💧", luz: "💡", gas: "🔥", internet: "📶", casa: "🛋️",
  alimentacao: "🍽️", supermercado: "🛒", restaurantes: "🍝", delivery: "🛵",
  transportes: "🚗", combustivel: "⛽", portagens: "🛣️", "transportes-publicos": "🚇", manutencao: "🔧",
  saude: "🩺", consultas: "👩‍⚕️", farmacia: "💊", "seguro-saude": "🛡️",
  educacao: "🎓", formacao: "📚", livros: "📖", cursos: "🧑‍🏫",
  compras: "🛍️", roupa: "👕", tecnologia: "📱",
  lazer: "🎉", ferias: "✈️", streaming: "🎬", eventos: "🎟️", hobbies: "🎨", "outros-despesa": "📦",
};
export const emojiFor = (slug?: string | null, parentSlug?: string | null) => (slug && EMOJI[slug]) || (parentSlug && EMOJI[parentSlug]) || "📦";

export interface Cat { id: string; name: string; slug: string; kind: "EXPENSE" | "INCOME"; parentName?: string; emoji: string }

/** Achata a árvore (grupo › subcategoria) numa lista de categorias escolhíveis. */
export function flattenCategories(tree: any[]): Cat[] {
  return tree.flatMap((g) =>
    g.children?.length
      ? g.children.map((c: any) => ({ id: c.id, name: c.name, slug: c.slug, kind: g.kind, parentName: g.name, emoji: emojiFor(c.slug, g.slug) }))
      : [{ id: g.id, name: g.name, slug: g.slug, kind: g.kind, emoji: emojiFor(g.slug) }],
  );
}
