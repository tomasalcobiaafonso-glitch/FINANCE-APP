/**
 * Normalização do resultado de OCR em "rascunho de movimento".
 * Pipeline: Azure Document Intelligence (prebuilt-receipt / prebuilt-invoice)
 *   → normalizeReceipt() → se confiança baixa ou campos em falta, GPT Vision preenche
 *   → suggestCategory() → o utilizador valida no ecrã de confirmação.
 */

export interface ReceiptDraft {
  merchant: string | null;
  merchantNif: string | null;
  date: string | null; // ISO yyyy-mm-dd
  time: string | null; // HH:mm
  total: number | null;
  vat: number | null;
  currency: string;
  atcud: string | null;
  suggestedCategory: string | null; // slug
  confidence: number; // 0..1
}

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

const parsePtNumber = (s: string) => Number(s.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));

/**
 * Fallback heurístico sobre texto bruto (talões PT). Usado em testes, modo offline
 * e para validar/cruzar os campos devolvidos pelos modelos.
 */
export function parseReceiptText(text: string, history: Record<string, string> = {}): ReceiptDraft {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const merchant = lines.find((l) => /[a-zA-Z]{3,}/.test(l) && !/fatura|recibo|nif|contribuinte/i.test(l)) ?? null;

  const date = text.match(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/);
  const time = text.match(/\b([01]\d|2[0-3]):([0-5]\d)\b/);
  const nif = text.match(/\bNIF[:\s]*(?:PT)?\s*(\d{9})\b/i);
  const atcud = text.match(/\bATCUD[:\s]*([A-Z0-9]+-\d+)/i);

  const totalMatch = [...text.matchAll(/\bTOTAL(?:\s+A\s+PAGAR)?\s*(?:EUR|€)?\s*[:]?\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2})/gi)].pop();
  const vatMatch = text.match(/\b(?:TOTAL\s+)?IVA\s*(?:\d{1,2}%)?\s*[:]?\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2})/i);

  const fields = [merchant, date, totalMatch].filter(Boolean).length;
  return {
    merchant: merchant ? merchant.replace(/\s{2,}/g, " ") : null,
    merchantNif: nif?.[1] ?? null,
    date: date ? `${date[3]}-${date[2]}-${date[1]}` : null,
    time: time ? `${time[1]}:${time[2]}` : null,
    total: totalMatch ? parsePtNumber(totalMatch[1]) : null,
    vat: vatMatch ? parsePtNumber(vatMatch[1]) : null,
    currency: "EUR",
    atcud: atcud?.[1] ?? null,
    suggestedCategory: suggestCategory(merchant, history),
    confidence: Math.round((fields / 3) * 100) / 100,
  };
}

/** Mapeia o output do modelo prebuilt-receipt do Azure Document Intelligence. */
export function fromAzureReceipt(doc: any, history: Record<string, string> = {}): ReceiptDraft {
  const f = doc?.fields ?? {};
  const merchant = f.MerchantName?.valueString ?? f.MerchantName?.content ?? null;
  const conf = [f.MerchantName, f.TransactionDate, f.Total].map((x: any) => x?.confidence ?? 0);
  return {
    merchant,
    merchantNif: f.MerchantTaxId?.valueString ?? null,
    date: f.TransactionDate?.valueDate ?? null,
    time: f.TransactionTime?.valueTime?.slice(0, 5) ?? null,
    total: f.Total?.valueCurrency?.amount ?? f.Total?.valueNumber ?? null,
    vat: f.TotalTax?.valueCurrency?.amount ?? f.TotalTax?.valueNumber ?? null,
    currency: f.Total?.valueCurrency?.currencyCode ?? "EUR",
    atcud: null,
    suggestedCategory: suggestCategory(merchant, history),
    confidence: Math.round((conf.reduce((a: number, b: number) => a + b, 0) / conf.length) * 100) / 100,
  };
}

/** Decide se deve ser pedida segunda opinião ao GPT Vision. */
export const needsVisionFallback = (d: ReceiptDraft, minConfidence = 0.8) =>
  d.confidence < minConfidence || d.total == null || d.date == null || d.merchant == null;
