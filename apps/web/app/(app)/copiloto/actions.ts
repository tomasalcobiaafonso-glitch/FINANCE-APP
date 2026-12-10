"use server";
import { api, isDemo } from "@/lib/api";

export async function askCopilot(question: string, threadId?: string): Promise<{ answer: string; threadId?: string }> {
  if (isDemo()) {
    await new Promise((r) => setTimeout(r, 600));
    return { answer: `(modo demo) Em dezembro gastaram 3 210,40 € — 8% abaixo da média dos últimos 3 meses. A maior categoria foi Habitação (1 150 €).`, threadId: "demo" };
  }
  return api("/copilot/ask", { method: "POST", body: JSON.stringify({ question, threadId }), revalidate: 0 });
}
