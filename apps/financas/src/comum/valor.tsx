import { cn, lerValor, valorParaTexto } from "./util";

/**
 * O que falta escrever para o valor ter 2 casas decimais: "12" → ",00", "12,5" → "0", "" → "0,00".
 * Um "." ou "," seguido de 0 a 2 algarismos no fim conta como separador decimal.
 */
export function restoDoValor(texto: string, vazio = "0,00"): string {
  const t = texto.trim();
  if (!t) return vazio;
  const m = /[.,](\d{0,2})$/.exec(t);
  if (m) return "0".repeat(2 - m[1]!.length);
  return /\d$/.test(t) ? ",00" : "";
}

/** "12" → "12,00", "12,5" → "12,50" (texto inválido fica como está). */
export function completarValor(texto: string): string {
  if (!texto.trim()) return texto;
  const v = lerValor(texto);
  return Number.isFinite(v) ? valorParaTexto(v) : texto;
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "size" | "placeholder"> & {
  value: string;
  onChange: (texto: string) => void;
  /** Classes da caixa (borda, altura, alinhamento do texto: justify-start/center/end). */
  className?: string;
  /** Classes do texto (tamanho, peso), comuns ao que se escreve e à parte a cinzento. */
  classeTexto?: string;
  /** Classes só do que se escreve (p.ex. a cor). */
  classeInput?: string;
  /** O que aparece a cinzento com o campo vazio (por omissão "0,00"). */
  vazio?: string;
  /** O que aparece depois do valor (por omissão, " €"). */
  sufixo?: React.ReactNode;
  ref?: React.Ref<HTMLInputElement>;
};

/**
 * Campo de valor em euros: escreve-se como sempre e as casas decimais que faltam aparecem logo a cinzento
 * (12 → 12,00 €). Ao sair do campo, o texto fica completo.
 */
export function EntradaValor({ value, onChange, className, classeTexto, classeInput, vazio, sufixo = <span className="ml-1 text-ink-3">€</span>, onBlur, ref, ...resto }: Props) {
  const falta = restoDoValor(value, vazio);
  return (
    <label className={cn("flex cursor-text", className)}>
      <input {...resto} ref={ref} value={value} inputMode="decimal" autoComplete="off"
        onChange={(e) => onChange(e.target.value.replace(/[^\d,.\s]/g, ""))}
        onBlur={(e) => { const c = completarValor(value); if (c !== value) onChange(c); onBlur?.(e); }}
        size={Math.max(1, value.length)}
        style={{ fieldSizing: "content" } as React.CSSProperties}
        className={cn("tabular min-w-[1ch] max-w-full bg-transparent p-0 outline-none disabled:cursor-not-allowed", classeTexto ?? "[font:inherit]", classeInput)} />
      <span aria-hidden data-testid="resto-valor" className={cn("tabular pointer-events-none", classeTexto)} style={{ color: "var(--color-ink-3)" }}>{falta}</span>
      {sufixo}
    </label>
  );
}
