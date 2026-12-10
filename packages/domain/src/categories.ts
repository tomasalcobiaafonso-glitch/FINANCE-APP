export interface CategorySeed {
  name: string;
  slug: string;
  icon?: string;
  color?: string;
  essential?: boolean;
  children?: { name: string; slug: string }[];
}

export const INCOME_CATEGORIES: CategorySeed[] = [
  { name: "Salário", slug: "salario", icon: "briefcase" },
  { name: "Prémio", slug: "premio", icon: "award" },
  { name: "Freelance", slug: "freelance", icon: "laptop" },
  { name: "Dividendos", slug: "dividendos", icon: "trending-up" },
  { name: "Juros", slug: "juros", icon: "percent" },
  { name: "Rendimentos Imobiliários", slug: "rendimentos-imobiliarios", icon: "building" },
  { name: "Reembolso IRS", slug: "reembolso-irs", icon: "receipt" },
  { name: "Venda de ativos", slug: "venda-ativos", icon: "tag" },
  { name: "Outros", slug: "outros-receita", icon: "circle" },
];

/** Hierarquia categoria → subcategoria das despesas. */
export const EXPENSE_CATEGORIES: CategorySeed[] = [
  {
    name: "Habitação", slug: "habitacao", icon: "home", color: "#6366F1", essential: true,
    children: [
      { name: "Crédito Habitação", slug: "credito-habitacao" }, { name: "Renda", slug: "renda" },
      { name: "Condomínio", slug: "condominio" }, { name: "Água", slug: "agua" }, { name: "Luz", slug: "luz" },
      { name: "Gás", slug: "gas" }, { name: "Internet", slug: "internet" }, { name: "Casa", slug: "casa" },
    ],
  },
  {
    name: "Alimentação", slug: "alimentacao", icon: "utensils", color: "#F59E0B", essential: true,
    children: [{ name: "Supermercado", slug: "supermercado" }, { name: "Restaurantes", slug: "restaurantes" }, { name: "Delivery", slug: "delivery" }],
  },
  {
    name: "Transportes", slug: "transportes", icon: "car", color: "#0EA5E9", essential: true,
    children: [
      { name: "Combustível", slug: "combustivel" }, { name: "Portagens", slug: "portagens" },
      { name: "Transportes Públicos", slug: "transportes-publicos" }, { name: "Manutenção", slug: "manutencao" },
    ],
  },
  {
    name: "Saúde", slug: "saude", icon: "heart-pulse", color: "#EF4444", essential: true,
    children: [{ name: "Consultas", slug: "consultas" }, { name: "Farmácia", slug: "farmacia" }, { name: "Seguro Saúde", slug: "seguro-saude" }],
  },
  {
    name: "Educação", slug: "educacao", icon: "graduation-cap", color: "#8B5CF6",
    children: [{ name: "Formação", slug: "formacao" }, { name: "Livros", slug: "livros" }, { name: "Cursos", slug: "cursos" }],
  },
  {
    name: "Compras", slug: "compras", icon: "shopping-bag", color: "#EC4899",
    children: [{ name: "Roupa", slug: "roupa" }, { name: "Tecnologia", slug: "tecnologia" }],
  },
  {
    name: "Lazer", slug: "lazer", icon: "sparkles", color: "#10B981",
    children: [
      { name: "Férias", slug: "ferias" }, { name: "Streaming", slug: "streaming" },
      { name: "Eventos", slug: "eventos" }, { name: "Hobbies", slug: "hobbies" },
    ],
  },
  { name: "Outros", slug: "outros-despesa", icon: "circle", color: "#64748B" },
];
