/** Comerciantes: normalização (para agrupar "Pingo Doce, S.A." e "pingo doce") e sugestão de categoria no registo rápido. */

/** Dicionário de comerciantes portugueses frequentes → categoria (slug). Ampliado pelo histórico do casal. */
export const MERCHANT_CATEGORY: Record<string, string> = {
  continente: "supermercado", pingo_doce: "supermercado", lidl: "supermercado", aldi: "supermercado",
  mercadona: "supermercado", auchan: "supermercado", intermarche: "supermercado", minipreco: "supermercado",
  galp: "combustivel", bp: "combustivel", repsol: "combustivel", prio: "combustivel", cepsa: "combustivel",
  via_verde: "portagens", brisa: "portagens", carris: "transportes-publicos", metro: "transportes-publicos", cp: "transportes-publicos",
  worten: "tecnologia", fnac: "tecnologia", radio_popular: "tecnologia",
  zara: "roupa", primark: "roupa", "h&m": "roupa", decathlon: "hobbies", ikea: "casa", leroy_merlin: "casa",
  farmacia: "farmacia", wells: "farmacia", cuf: "consultas", luz_saude: "consultas", lusiadas: "consultas",
  uber_eats: "delivery", glovo: "delivery", bolt_food: "delivery", uber: "transportes-publicos", bolt: "transportes-publicos",
  netflix: "streaming", spotify: "streaming", hbo: "streaming", disney: "streaming",
  edp: "luz", endesa: "luz", goldenergy: "luz", epal: "agua", meo: "internet", nos: "internet", vodafone: "internet", digi: "internet",
  bertrand: "livros", mcdonalds: "restaurantes", telepizza: "delivery",
};

export const normalizeMerchant = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(s\.a\.?|sa|lda\.?|unipessoal|sgps)\b/g, " ")
    .replace(/[^a-z0-9&]+/g, "_")
    .replace(/^_+|_+$/g, "");

export function suggestCategory(merchant: string | null, history: Record<string, string> = {}): string | null {
  if (!merchant) return null;
  const key = normalizeMerchant(merchant);
  if (history[key]) return history[key]; // aprendizagem: última categoria usada pelo casal
  if (MERCHANT_CATEGORY[key]) return MERCHANT_CATEGORY[key];
  const hit = Object.keys(MERCHANT_CATEGORY).find((k) => key.includes(k));
  return hit ? MERCHANT_CATEGORY[hit] : null;
}
