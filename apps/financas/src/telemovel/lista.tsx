import { useRef } from "react";
import { Paperclip, Trash2 } from "lucide-react";
import type { Movimento } from "@fc/formato";
import { useToast } from "@/comum/toast";
import { cn, eurC, nomeDia } from "@/comum/util";
import { categoriaDe, useEstado } from "./estado";
import { useRegisto } from "./registo";
import * as bd from "./db";

/** Movimentos agrupados por dia. Tocar abre para editar; arrastar para a esquerda mostra "Apagar". */
export function ListaMovimentos({ movimentos, vazio }: { movimentos: Movimento[]; vazio: React.ReactNode }) {
  const { recarregar } = useEstado();
  const toast = useToast();
  if (!movimentos.length) return <div className="rounded-2xl bg-surface px-5 py-10 text-center text-sm text-ink-3">{vazio}</div>;

  const apagar = async (id: string) => {
    const desfazer = await bd.apagarMovimento(id);
    await recarregar();
    if (desfazer) toast({ text: "Movimento apagado", action: { label: "Anular", run: async () => { await bd.repor(desfazer); await recarregar(); } } });
  };

  const grupos: [string, Movimento[]][] = [];
  for (const m of movimentos) {
    const g = grupos.at(-1);
    if (g && g[0] === m.data) g[1].push(m); else grupos.push([m.data, [m]]);
  }
  return (
    <div className="space-y-4">
      {grupos.map(([dia, lista]) => {
        const total = lista.reduce((s, m) => s + (m.tipo === "receita" ? m.valorCentimos : -m.valorCentimos), 0);
        return (
          <section key={dia}>
            <div className="mb-1.5 flex items-baseline justify-between px-1 text-xs font-medium text-ink-3">
              <h3>{nomeDia(dia)}</h3>
              <span className="tabular">{total > 0 ? "+" : total < 0 ? "−" : ""}{eurC(Math.abs(total))}</span>
            </div>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface">
              {lista.map((m) => <Linha key={m.id} m={m} onApagar={() => apagar(m.id)} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Linha({ m, onApagar }: { m: Movimento; onApagar: () => void }) {
  const { porCodigo } = useEstado();
  const { abrir } = useRegisto();
  const el = useRef<HTMLButtonElement>(null);
  const botaoApagar = useRef<HTMLButtonElement>(null);
  const arrasto = useRef<{ x0: number; y0: number; dx: number; eixo?: "x" | "y" } | null>(null);
  const LARGURA = 88;
  const cat = categoriaDe(porCodigo, m);

  const mover = (x: number, animar = false) => {
    if (!el.current) return;
    el.current.style.transition = animar ? "transform .2s ease-out" : "none";
    el.current.style.transform = x ? `translateX(${x}px)` : "";
    el.current.dataset.aberto = x ? "1" : "";
    // O botão vermelho só existe enquanto se arrasta (senão espreita nos cantos arredondados)
    if (botaoApagar.current) botaoApagar.current.style.visibility = x || animar === false ? (x ? "visible" : "hidden") : "visible";
    if (!x && animar) setTimeout(() => { if (botaoApagar.current && !el.current?.dataset.aberto) botaoApagar.current.style.visibility = "hidden"; }, 220);
  };
  return (
    <li className="relative">
      <button ref={botaoApagar} onClick={onApagar} tabIndex={-1} style={{ visibility: "hidden" }} aria-label={`Apagar ${m.loja ?? cat.nome}`}
        className="absolute inset-y-0 right-0 flex w-[88px] items-center justify-center gap-1 bg-negative text-sm font-medium text-white">
        <Trash2 className="size-4" /> Apagar
      </button>
      <button ref={el} data-testid="movimento"
        onPointerDown={(e) => { if (e.pointerType !== "mouse") arrasto.current = { x0: e.clientX - (el.current?.dataset.aberto ? -LARGURA : 0), y0: e.clientY, dx: 0 }; }}
        onPointerMove={(e) => {
          const a = arrasto.current;
          if (!a) return;
          const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
          if (!a.eixo) a.eixo = Math.abs(dx) > Math.abs(dy) + 4 ? "x" : Math.abs(dy) > 8 ? "y" : undefined;
          if (a.eixo !== "x") return;
          a.dx = Math.max(-LARGURA * 1.4, Math.min(0, dx));
          mover(a.dx);
        }}
        onPointerUp={() => { const a = arrasto.current; arrasto.current = null; if (a?.eixo === "x") mover(a.dx < -LARGURA / 2 ? -LARGURA : 0, true); }}
        onPointerCancel={() => { arrasto.current = null; mover(0, true); }}
        onClick={(e) => { if (el.current?.dataset.aberto) { e.preventDefault(); mover(0, true); return; } abrir(m); }}
        className="relative flex w-full touch-pan-y items-center gap-3 bg-surface px-4 py-3 text-left active:bg-surface-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xl" aria-hidden>{cat.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 truncate font-medium">
            {m.loja ?? cat.nome}
            {m.faturas.length > 0 && <Paperclip className="size-3.5 shrink-0 text-ink-3" aria-label="Com fatura" />}
          </span>
          <span className="block truncate text-xs text-ink-3">{m.loja ? cat.nome : ""}{m.nota ? `${m.loja ? " · " : ""}${m.nota}` : ""}</span>
        </span>
        <span className={cn("tabular shrink-0 font-semibold", m.tipo === "receita" && "text-positive")}>{m.tipo === "receita" ? "+" : "−"}{eurC(m.valorCentimos)}</span>
      </button>
    </li>
  );
}
