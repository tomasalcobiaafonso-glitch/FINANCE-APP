import { useEffect, useRef, useState } from "react";
import { ImagePlus, Monitor, Moon, RotateCcw, Sun, Trash2 } from "lucide-react";
import { shrinkImage } from "./imagem";
import { cn } from "./util";
import { CORES_DESTAQUE, guardarFundo, mudarPreferencias, repor, useImagemFundo, usePreferencias, type Animacoes, type EstiloEmoji, type Tema } from "./preferencias";
import { LogoLoja } from "./logo";

const AMOSTRA = ["🛒", "🍝", "⛽", "🐥", "🎉", "💸"];
const ESTILOS: { id: EstiloEmoji; nome: string; desc: string }[] = [
  { id: "fluent", nome: "3D", desc: "Fluent (Microsoft)" },
  { id: "noto", nome: "Google", desc: "Noto" },
  { id: "twemoji", nome: "Plano", desc: "Twemoji" },
  { id: "sistema", nome: "Do telemóvel", desc: "Os do sistema" },
];

/** Pré-visualização de um estilo (carrega só esse estilo). */
function AmostraEstilo({ estilo }: { estilo: EstiloEmoji }) {
  const [d, setD] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    if (estilo === "sistema") return;
    const f = { fluent: () => import("virtual:emojis/fluent"), noto: () => import("virtual:emojis/noto"), twemoji: () => import("virtual:emojis/twemoji") }[estilo];
    void f().then((m) => setD(m.default));
  }, [estilo]);
  return (
    <span className="flex gap-1">
      {AMOSTRA.map((e) => d?.[e]
        ? <img key={e} alt="" className="size-6" src={`data:image/svg+xml;utf8,${encodeURIComponent(d[e]!)}`} />
        : <span key={e} className="grid size-6 place-items-center text-xl leading-none">{e}</span>)}
    </span>
  );
}

function Segmentado<T extends string | number>({ valor, opcoes, onMudar, rotulo }: { valor: T; opcoes: { v: T; nome: React.ReactNode }[]; onMudar: (v: T) => void; rotulo: string }) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="grid rounded-xl bg-surface-2 p-1 text-sm font-medium" style={{ gridTemplateColumns: `repeat(${opcoes.length}, 1fr)` }}>
      {opcoes.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={valor === o.v} onClick={() => onMudar(o.v)}
          className={cn("flex h-9 items-center justify-center gap-1.5 rounded-lg transition", valor === o.v ? "bg-surface text-ink shadow-sm" : "text-ink-3")}>{o.nome}</button>
      ))}
    </div>
  );
}

const Bloco = ({ titulo, children, dica }: { titulo: string; children: React.ReactNode; dica?: string }) => (
  <section className="space-y-2">
    <h3 className="text-sm font-semibold">{titulo}</h3>
    {children}
    {dica && <p className="text-xs text-ink-3">{dica}</p>}
  </section>
);

function Deslizador({ rotulo, valor, min, max, onMudar, unidade = "" }: { rotulo: string; valor: number; min: number; max: number; onMudar: (v: number) => void; unidade?: string }) {
  return (
    <label className="flex items-center gap-3 text-sm">
      <span className="w-28 shrink-0 text-ink-2">{rotulo}</span>
      <input type="range" min={min} max={max} value={valor} onChange={(e) => onMudar(Number(e.target.value))} className="flex-1 accent-brand" aria-label={rotulo} />
      <span className="tabular w-10 text-right text-xs text-ink-3">{valor}{unidade}</span>
    </label>
  );
}

/**
 * Todas as opções de personalização. `extra` acrescenta opções próprias de cada app
 * (p.ex. o pintinho e o "experimentar a festa" no telemóvel).
 */
export function PainelPersonalizacao({ extra, fim, pc = false }: { extra?: React.ReactNode; fim?: React.ReactNode; pc?: boolean }) {
  const p = usePreferencias();
  const url = useImagemFundo();
  const input = useRef<HTMLInputElement>(null);
  const [aGuardar, setAGuardar] = useState(false);

  const escolherFundo = async (f?: File) => {
    if (!f) return;
    setAGuardar(true);
    try { await guardarFundo(await shrinkImage(f, pc ? 2880 : 2000, 0.85)); } finally { setAGuardar(false); }
  };

  return (
    <div className="space-y-6">
      <Bloco titulo="Tema">
        <Segmentado rotulo="Tema" valor={p.tema} onMudar={(tema: Tema) => mudarPreferencias({ tema })}
          opcoes={[{ v: "auto", nome: <><Monitor className="size-4" /> Auto</> }, { v: "claro", nome: <><Sun className="size-4" /> Claro</> }, { v: "escuro", nome: <><Moon className="size-4" /> Escuro</> }]} />
      </Bloco>

      <Bloco titulo="Cor de destaque" dica="Botões, seleção e realces. As cores das pessoas nos gráficos não mudam.">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor de destaque">
          {CORES_DESTAQUE.map((c) => (
            <button key={c.cor} type="button" role="radio" aria-checked={p.destaque === c.cor} aria-label={c.nome} title={c.nome} onClick={() => mudarPreferencias({ destaque: c.cor })}
              className={cn("size-9 rounded-full ring-offset-2 ring-offset-surface transition active:scale-90", p.destaque === c.cor && "ring-2 ring-ink")} style={{ background: c.cor }} />
          ))}
          <label className="relative grid size-9 cursor-pointer place-items-center rounded-full border-2 border-dashed border-border text-xs text-ink-3" title="Outra cor">
            +<input type="color" value={p.destaque} onChange={(e) => mudarPreferencias({ destaque: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Outra cor" />
          </label>
        </div>
      </Bloco>

      <Bloco titulo="Imagem de fundo" dica="A imagem fica guardada só neste aparelho.">
        <div className="flex items-center gap-3">
          {url && p.fundo.ativo ? <img src={url} alt="Fundo escolhido" className="h-20 w-14 rounded-lg object-cover" style={{ objectPosition: `${p.fundo.posicao}% 50%` }} /> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => input.current?.click()} disabled={aGuardar} className="flex h-10 items-center gap-2 rounded-xl bg-surface-2 px-4 text-sm font-medium">
              <ImagePlus className="size-4" /> {aGuardar ? "A preparar…" : url && p.fundo.ativo ? "Trocar imagem" : "Escolher imagem"}
            </button>
            {url && p.fundo.ativo && <button type="button" onClick={() => guardarFundo(null)} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm text-negative"><Trash2 className="size-4" /> Tirar</button>}
          </div>
          <input ref={input} type="file" accept="image/*" hidden data-testid="escolher-fundo" onChange={(e) => { void escolherFundo(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {url && p.fundo.ativo && (
          <div className="space-y-2 pt-1">
            <Deslizador rotulo="Escurecer" valor={p.fundo.escurecer} min={0} max={90} unidade="%" onMudar={(escurecer) => mudarPreferencias({ fundo: { ...p.fundo, escurecer } })} />
            <Deslizador rotulo="Desfocar" valor={p.fundo.desfocar} min={0} max={20} unidade="px" onMudar={(desfocar) => mudarPreferencias({ fundo: { ...p.fundo, desfocar } })} />
            <Deslizador rotulo="Enquadrar" valor={p.fundo.posicao} min={0} max={100} unidade="%" onMudar={(posicao) => mudarPreferencias({ fundo: { ...p.fundo, posicao } })} />
            <label className="flex items-center justify-between text-sm"><span className="text-ink-2">Cartões em vidro (deixam ver a imagem)</span>
              <input type="checkbox" checked={p.vidro} onChange={(e) => mudarPreferencias({ vidro: e.target.checked })} className="size-5 accent-brand" /></label>
          </div>
        )}
      </Bloco>

      <Bloco titulo="Estilo dos emojis">
        <div className="grid gap-2" role="radiogroup" aria-label="Estilo dos emojis">
          {ESTILOS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={p.emojis === s.id} onClick={() => mudarPreferencias({ emojis: s.id })}
              className={cn("flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm", p.emojis === s.id ? "border-brand bg-brand-soft" : "border-border")}>
              <span><b className="font-medium">{s.nome}</b> <span className="text-xs text-ink-3">{s.desc}</span></span>
              <AmostraEstilo estilo={s.id} />
            </button>
          ))}
        </div>
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2 text-ink-2"><span className="flex -space-x-1.5"><LogoLoja loja="Pingo Doce" tamanho="sm" /><LogoLoja loja="Continente" tamanho="sm" /><LogoLoja loja="Galp" tamanho="sm" /></span>Logótipos das lojas conhecidas</span>
          <input type="checkbox" checked={p.logos} onChange={(e) => mudarPreferencias({ logos: e.target.checked })} className="size-5 accent-brand" /></label>
        <p className="mt-1.5 text-xs text-ink-3">Desenhos de <a className="underline" href="https://simpleicons.org" target="_blank" rel="noreferrer">Simple Icons</a> e <a className="underline" href="https://arcticons.onnno.nl" target="_blank" rel="noreferrer">Arcticons</a> (CC BY-SA 4.0), já dentro da app. As marcas pertencem aos respetivos donos.</p>
      </Bloco>

      <Bloco titulo="Animações">
        <Segmentado rotulo="Animações" valor={p.animacoes} onMudar={(animacoes: Animacoes) => mudarPreferencias({ animacoes })}
          opcoes={[{ v: "exageradas", nome: "🎉 Exageradas" }, { v: "normais", nome: "Normais" }, { v: "reduzidas", nome: "Poucas" }]} />
      </Bloco>

      <div className="grid gap-6 sm:grid-cols-2">
        <Bloco titulo="Cantos">
          <Segmentado rotulo="Cantos" valor={p.cantos} onMudar={(cantos: number) => mudarPreferencias({ cantos })}
            opcoes={[{ v: 0, nome: "Retos" }, { v: 1, nome: "Normais" }, { v: 2, nome: "Redondos" }]} />
        </Bloco>
        <Bloco titulo="Tamanho do texto">
          <Segmentado rotulo="Tamanho do texto" valor={p.tamanhoTexto} onMudar={(tamanhoTexto: number) => mudarPreferencias({ tamanhoTexto })}
            opcoes={[{ v: 90, nome: <span className="text-xs">A</span> }, { v: 100, nome: <span className="text-sm">A</span> }, { v: 112, nome: <span className="text-base">A</span> }, { v: 125, nome: <span className="text-lg">A</span> }]} />
        </Bloco>
      </div>

      {extra}
      {fim}

      <button type="button" onClick={() => { if (confirm("Voltar à aparência original? (A imagem de fundo é retirada.)")) { void guardarFundo(null); repor(); } }}
        className="flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"><RotateCcw className="size-4" /> Repor aparência original</button>
    </div>
  );
}
