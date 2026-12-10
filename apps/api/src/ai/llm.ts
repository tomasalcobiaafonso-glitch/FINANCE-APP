import OpenAI from "openai";

/**
 * Cliente LLM único. Produção: Azure OpenAI na UE (AZURE_OPENAI_ENDPOINT + AZURE_OPENAI_KEY, sem retenção para treino).
 * Desenvolvimento: OpenAI direto (OPENAI_API_KEY, OPENAI_BASE_URL opcional). Sem chaves → null (funcionalidade desligada).
 */
export function createLlmClient(): OpenAI | null {
  if (process.env.AZURE_OPENAI_ENDPOINT && process.env.AZURE_OPENAI_KEY) {
    return new OpenAI({ baseURL: `${process.env.AZURE_OPENAI_ENDPOINT.replace(/\/$/, "")}/openai/v1`, apiKey: process.env.AZURE_OPENAI_KEY });
  }
  if (process.env.OPENAI_API_KEY) return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, baseURL: process.env.OPENAI_BASE_URL });
  return null;
}
