"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { askCopilot } from "./actions";

type Msg = { role: "user" | "assistant"; content: string };

export function CopilotChat({ suggestions }: { suggestions: string[] }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [threadId, setThreadId] = useState<string>();
  const [input, setInput] = useState("");
  const [pending, start] = useTransition();

  const send = (q: string) => {
    if (!q.trim()) return;
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    start(async () => {
      const r = await askCopilot(q, threadId);
      setThreadId(r.threadId);
      setMessages((m) => [...m, { role: "assistant", content: r.answer }]);
    });
  };

  return (
    <div className="space-y-4">
      {messages.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button key={s} onClick={() => send(s)} className="rounded-full border border-border px-3 py-1.5 text-sm text-ink-2 hover:bg-surface-2">{s}</button>
          ))}
        </div>
      )}
      <div className="space-y-3" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ml-auto w-fit max-w-[80%] rounded-2xl bg-brand px-4 py-2 text-white" : "w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl bg-surface-2 px-4 py-2"}>{m.content}</div>
        ))}
        {pending && <div className="w-fit animate-pulse rounded-2xl bg-surface-2 px-4 py-2 text-ink-3">A analisar…</div>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Pergunta qualquer coisa sobre as vossas finanças…" className="h-11 flex-1 rounded-xl border border-border bg-surface px-4 text-sm outline-none focus:border-brand" />
        <Button type="submit" disabled={pending}>Enviar</Button>
      </form>
    </div>
  );
}
