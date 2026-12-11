import { useEffect, useState } from "react";
import { Emoji } from "./emoji";
import { marcaDe } from "./marcas";
import { usePreferencias } from "./preferencias";
import { cn } from "./util";

type Logos = Record<string, { cor: string; svg?: string }>;
let cache: Logos | null = null;
let aCarregar: Promise<Logos> | null = null;

/** Logótipos embutidos (carregados uma vez, à parte do resto da app). */
function useLogos() {
  const [l, setL] = useState(cache);
  useEffect(() => {
    if (cache) return;
    aCarregar ??= import("virtual:logos").then((m) => (cache = m.default));
    let vivo = true;
    void aCarregar.then((x) => vivo && setL(x));
    return () => { vivo = false; };
  }, []);
  return l;
}

/** Texto claro ou escuro conforme a cor da marca (amarelo da Shell leva símbolo escuro). */
function tintaPara(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#191919" : "#ffffff";
}

const TAMANHOS = { sm: "size-6 text-[9px]", md: "size-10 text-xs", lg: "size-14 text-sm" } as const;
const EMOJI = { sm: 0.85, md: 1.25, lg: 1.75 } as const;

/**
 * Ícone redondo de um movimento: logótipo da loja se for uma marca conhecida (e a opção estiver ligada);
 * senão o emoji da categoria.
 */
export function LogoLoja({ loja, emoji, tamanho = "md", className }: { loja?: string | null; emoji?: string; tamanho?: keyof typeof TAMANHOS; className?: string }) {
  const { logos } = usePreferencias();
  const todos = useLogos();
  const marca = logos ? marcaDe(loja) : null;
  const logo = marca && todos?.[marca.id];
  if (logo) {
    const tinta = tintaPara(logo.cor);
    return (
      <span role="img" aria-label={marca.nome} title={marca.nome} data-marca={marca.id}
        className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full font-bold leading-none ring-1 ring-border [&>svg]:size-full", TAMANHOS[tamanho], className)}
        style={{ background: logo.cor, color: tinta }}
        dangerouslySetInnerHTML={logo.svg ? { __html: logo.svg } : undefined}>
        {logo.svg ? undefined : marca.nome.length <= 3 ? marca.nome : marca.nome[0]}
      </span>
    );
  }
  if (!emoji) return null;
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-surface-2", TAMANHOS[tamanho], className)} aria-hidden>
      <Emoji e={emoji} tamanho={EMOJI[tamanho]} />
    </span>
  );
}
