import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@fc/domain";

export type TipoMovimento = "despesa" | "receita";

/** Categoria escolhível num movimento. O `codigo` é o que liga os dados dos dois telemóveis. */
export interface Categoria {
  codigo: string;
  nome: string;
  tipo: TipoMovimento;
  emoji: string;
  /** Grupo para os gráficos (ex.: "alimentacao" para "supermercado"). */
  grupo: string;
  grupoNome: string;
  /** true = criada pela pessoa (não faz parte da lista de base). */
  pessoal?: boolean;
}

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

/** Lista de base, igual em todos os telemóveis. */
export const CATEGORIAS_BASE: Categoria[] = [
  ...EXPENSE_CATEGORIES.flatMap((g) =>
    g.children?.length
      ? g.children.map((c) => ({ codigo: c.slug, nome: c.name, tipo: "despesa" as const, emoji: EMOJI[c.slug] ?? EMOJI[g.slug] ?? "📦", grupo: g.slug, grupoNome: g.name }))
      : [{ codigo: g.slug, nome: g.name, tipo: "despesa" as const, emoji: EMOJI[g.slug] ?? "📦", grupo: g.slug, grupoNome: g.name }],
  ),
  ...INCOME_CATEGORIES.map((c) => ({ codigo: c.slug, nome: c.name, tipo: "receita" as const, emoji: EMOJI[c.slug] ?? "➕", grupo: "receitas", grupoNome: "Receitas" })),
];

/** "Ginásio & Padel" → "pessoal-ginasio-padel". A mesma categoria criada nos dois telemóveis tem o mesmo código. */
export const codigoPessoal = (nome: string) =>
  "pessoal-" +
  nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** Junta a lista de base com as categorias pessoais (de um ou mais telemóveis), sem repetidos. */
export function juntarCategorias(...pessoais: Categoria[][]): Categoria[] {
  const out = new Map(CATEGORIAS_BASE.map((c) => [c.codigo, c]));
  for (const lista of pessoais) for (const c of lista) if (!out.has(c.codigo)) out.set(c.codigo, { ...c, pessoal: true });
  return [...out.values()];
}
