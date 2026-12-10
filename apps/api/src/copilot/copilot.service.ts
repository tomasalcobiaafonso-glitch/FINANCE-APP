import { Injectable } from "@nestjs/common";
import { ServiceUnavailableException } from "@nestjs/common";
import { createLlmClient } from "../ai/llm";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { Actor } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { CopilotTools, TOOL_DEFS } from "./copilot.tools";

const SYSTEM = (today: string, names: string) => `És o copiloto financeiro de um casal em Portugal (${names}).
Hoje é ${today}. Respondes em português de Portugal, de forma concisa, com valores em € (formato 1 234,56 €).
Usa SEMPRE as ferramentas para obter números — nunca inventes valores. Se faltar informação, diz o que falta.
"Nós/gastámos" = vista conjunta. Podes sugerir poupanças, mas não dás aconselhamento financeiro regulado
(não recomendes produtos financeiros específicos). Não executas pagamentos nem alteras dados.`;

@Injectable()
export class CopilotService {
  private llm = createLlmClient();

  constructor(private prisma: PrismaService, private tools: CopilotTools) {}

  async ask(actor: Actor, question: string, threadId?: string) {
    if (!this.llm) throw new ServiceUnavailableException("Copiloto indisponível: configure AZURE_OPENAI_ENDPOINT/AZURE_OPENAI_KEY");
    const client = this.llm;
    const users = await this.prisma.user.findMany({ where: { householdId: actor.householdId }, select: { name: true } });
    const thread = threadId
      ? await this.prisma.aiThread.findFirstOrThrow({ where: { id: threadId, userId: actor.userId }, include: { messages: { orderBy: { createdAt: "asc" }, take: 20 } } })
      : await this.prisma.aiThread.create({ data: { userId: actor.userId, title: question.slice(0, 80) }, include: { messages: true } });

    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: SYSTEM(new Date().toISOString().slice(0, 10), users.map((u) => u.name).join(" e ")) },
      ...thread.messages.filter((m) => m.role !== "tool").map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
      { role: "user", content: question },
    ];
    const toolLog: { name: string; args: unknown }[] = [];

    for (let step = 0; step < 6; step++) {
      const res = await client.chat.completions.create({
        model: process.env.COPILOT_MODEL ?? "gpt-5",
        messages,
        tools: TOOL_DEFS.map((t) => ({ type: "function" as const, function: t as any })),
      });
      const msg = res.choices[0].message;
      messages.push(msg);
      if (!msg.tool_calls?.length) {
        const answer = msg.content ?? "";
        await this.prisma.aiMessage.createMany({
          data: [
            { threadId: thread.id, role: "user", content: question },
            { threadId: thread.id, role: "assistant", content: answer, toolCalls: toolLog as any },
          ],
        });
        return { threadId: thread.id, answer, toolCalls: toolLog };
      }
      for (const call of msg.tool_calls) {
        if (call.type !== "function") continue;
        const args = JSON.parse(call.function.arguments || "{}");
        toolLog.push({ name: call.function.name, args });
        const result = await this.tools.run(actor, call.function.name, args);
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, 12000) });
      }
    }
    return { threadId: thread.id, answer: "Não consegui responder com segurança. Tenta reformular a pergunta.", toolCalls: toolLog };
  }
}
