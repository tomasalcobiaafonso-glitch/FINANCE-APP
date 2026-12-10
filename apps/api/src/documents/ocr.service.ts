import { Injectable, Logger } from "@nestjs/common";
import DocumentIntelligence, { getLongRunningPoller, isUnexpected } from "@azure-rest/ai-document-intelligence";
import { createLlmClient } from "../ai/llm";
import { fromAzureReceipt, needsVisionFallback, parseReceiptText, ReceiptDraft, suggestCategory } from "@fc/domain";

const VISION_PROMPT = `És um extrator de faturas portuguesas. Devolve APENAS JSON com:
{"merchant": string|null, "merchantNif": string|null, "date": "YYYY-MM-DD"|null, "time": "HH:mm"|null,
 "total": number|null, "vat": number|null, "currency": "EUR", "atcud": string|null}
Regras: valores com ponto decimal; "total" é o TOTAL A PAGAR; datas portuguesas são DD/MM/AAAA.`;

/**
 * Pipeline OCR em 2 passos:
 *  1. Azure Document Intelligence prebuilt-receipt (barato, rápido, região EU).
 *  2. Se confiança < 0.8 ou faltam campos → GPT Vision completa/corrige (com texto do passo 1 como contexto).
 */
@Injectable()
export class OcrService {
  private log = new Logger(OcrService.name);
  private di = process.env.AZURE_DOCINTEL_ENDPOINT
    ? DocumentIntelligence(
        process.env.AZURE_DOCINTEL_ENDPOINT,
        { key: process.env.AZURE_DOCINTEL_KEY! },
        // HTTP só para emuladores locais nos testes; produção é sempre HTTPS
        { allowInsecureConnection: /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(process.env.AZURE_DOCINTEL_ENDPOINT) },
      )
    : null;
  private openai = createLlmClient();

  async extract(image: Buffer, mimeType: string, merchantHistory: Record<string, string>): Promise<ReceiptDraft & { provider: string; raw: unknown }> {
    let draft: ReceiptDraft | null = null;
    let raw: any = null;
    let provider = "none";

    if (this.di) {
      const initial = await this.di
        .path("/documentModels/{modelId}:analyze", "prebuilt-receipt")
        .post({ contentType: "application/json", body: { base64Source: image.toString("base64") }, queryParameters: { locale: "pt-PT" } });
      if (isUnexpected(initial)) throw new Error(`Azure DI: ${initial.body.error?.message}`);
      const result: any = (await getLongRunningPoller(this.di, initial).pollUntilDone()).body;
      raw = result.analyzeResult;
      draft = fromAzureReceipt(raw?.documents?.[0], merchantHistory);
      // Campos fiscais PT que o modelo genérico não extrai (ATCUD, NIF) vêm do texto completo
      if (raw?.content) {
        const pt = parseReceiptText(String(raw.content), merchantHistory);
        draft = { ...draft, atcud: draft.atcud ?? pt.atcud, merchantNif: draft.merchantNif ?? pt.merchantNif, vat: draft.vat ?? pt.vat };
      }
      provider = "azure-docintel";
    }

    if (this.openai && (!draft || needsVisionFallback(draft))) {
      try {
        const res = await this.openai.chat.completions.create({
          model: process.env.OPENAI_VISION_MODEL ?? "gpt-5",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: VISION_PROMPT },
            {
              role: "user",
              content: [
                { type: "text", text: raw?.content ? `Texto OCR (pode ter erros):\n${String(raw.content).slice(0, 4000)}` : "Extrai os dados." },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${image.toString("base64")}` } },
              ],
            },
          ],
        });
        const v = JSON.parse(res.choices[0].message.content ?? "{}");
        // Funde: GPT preenche o que falta; mantém campos de alta confiança do Azure
        draft = {
          merchant: draft?.merchant ?? v.merchant ?? null,
          merchantNif: draft?.merchantNif ?? v.merchantNif ?? null,
          date: draft?.date ?? v.date ?? null,
          time: draft?.time ?? v.time ?? null,
          total: draft && draft.confidence >= 0.8 && draft.total != null ? draft.total : v.total ?? draft?.total ?? null,
          vat: draft?.vat ?? v.vat ?? null,
          currency: v.currency ?? "EUR",
          atcud: v.atcud ?? null,
          suggestedCategory: null,
          confidence: Math.max(draft?.confidence ?? 0, 0.85),
        };
        draft.suggestedCategory = suggestCategory(draft.merchant, merchantHistory);
        provider = provider === "none" ? "gpt-vision" : `${provider}+gpt-vision`;
      } catch (e) {
        this.log.warn(`GPT Vision falhou: ${(e as Error).message}`);
      }
    }

    return { ...(draft ?? emptyDraft()), provider, raw };
  }
}

const emptyDraft = (): ReceiptDraft => ({ merchant: null, merchantNif: null, date: null, time: null, total: null, vat: null, currency: "EUR", atcud: null, suggestedCategory: null, confidence: 0 });
