import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CopilotChat } from "./chat";

const SUGGESTIONS = [
  "Quanto gastámos este mês?", "Quanto gastámos em restaurantes este ano?", "Qual foi o mês com maior poupança?",
  "Quanto falta para a entrada da casa?", "Mostra todas as compras acima de 500€", "Quanto gastámos na Worten?",
  "Qual foi o crescimento do património nos últimos 12 meses?", "Que subscrições posso cancelar?",
];

export default function Copiloto() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl bg-brand-soft"><Sparkles className="size-5 text-brand" /></div>
        <div><h1 className="text-2xl font-semibold tracking-tight">Copiloto financeiro</h1><p className="text-sm text-ink-2">Pergunta em linguagem natural. As respostas usam apenas os vossos dados.</p></div>
      </header>
      <Card><CopilotChat suggestions={SUGGESTIONS} /></Card>
    </div>
  );
}
