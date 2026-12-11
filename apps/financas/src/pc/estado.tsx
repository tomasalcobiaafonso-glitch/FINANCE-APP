import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CATEGORIAS_BASE, type Categoria } from "@fc/formato";
import * as bd from "./db";
import { classePadrao } from "./analise";

interface Estado extends Omit<bd.Tudo, "categorias"> {
  pronto: boolean;
  /** Categorias com as personalizações do PC aplicadas (inclui as escondidas, marcadas). */
  categorias: (Categoria & { escondida: boolean })[];
  porCodigo: Map<string, Categoria & { escondida: boolean }>;
  pessoaPorId: Map<string, bd.PessoaPC>;
  recarregar: () => Promise<void>;
}

const Ctx = createContext<Estado | null>(null);
export const useEstado = () => useContext(Ctx)!;

const VAZIO: bd.Tudo = { pessoas: [], movimentos: [], faturas: [], categorias: [], ajustes: [], orcamentos: [], objetivos: [], config: {} };

export function EstadoProvider({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState<bd.Tudo & { pronto: boolean }>({ ...VAZIO, pronto: false });
  const recarregar = useCallback(async () => setT({ ...(await bd.carregar()), pronto: true }), []);
  useEffect(() => { void recarregar(); }, [recarregar]);

  const valor = useMemo<Estado>(() => {
    const ajustes = new Map(t.ajustes.map((a) => [a.codigo, a]));
    const base = new Map<string, Categoria>(CATEGORIAS_BASE.map((c) => [c.codigo, c]));
    // Categorias pessoais de cada telemóvel (se ambos criaram "Ginásio", fica uma só)
    for (const c of t.categorias) if (!base.has(c.codigo)) base.set(c.codigo, { codigo: c.codigo, nome: c.nome, tipo: c.tipo, emoji: c.emoji, grupo: "pessoal", grupoNome: "Outras", pessoal: true });
    // Categorias que só aparecem em movimentos (p.ex. de uma versão antiga)
    for (const m of t.movimentos) if (!base.has(m.categoria.codigo)) base.set(m.categoria.codigo, { codigo: m.categoria.codigo, nome: m.categoria.nome, tipo: m.tipo, emoji: "📦", grupo: "pessoal", grupoNome: "Outras", pessoal: true });
    const categorias = [...base.values()].map((c) => {
      const a = ajustes.get(c.codigo);
      return { ...c, nome: a?.nome || c.nome, emoji: a?.emoji || c.emoji, escondida: !!a?.escondida };
    });
    return {
      ...t, recarregar, categorias,
      porCodigo: new Map(categorias.map((c) => [c.codigo, c])),
      pessoaPorId: new Map(t.pessoas.map((p) => [p.id, p])),
    };
  }, [t, recarregar]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/** Cor da pessoa (variável CSS da série). */
export const corPessoa = (p?: Pick<bd.PessoaPC, "cor"> | null) => `var(--color-series-${Math.min(p?.cor ?? 1, 3)})`;

export function categoriaDe(porCodigo: Estado["porCodigo"], m: { categoria: { codigo: string; nome: string }; tipo: "despesa" | "receita" }) {
  return porCodigo.get(m.categoria.codigo) ?? { codigo: m.categoria.codigo, nome: m.categoria.nome, emoji: "📦", tipo: m.tipo, grupo: "pessoal", grupoNome: "Outras", escondida: false };
}

/** Ajudas para os indicadores: grupo e classe (essencial/supérflua) de cada categoria, fixas e dias sem gastos da visão. */
export function useAnalise(visao: string) {
  const { porCodigo, config, pessoas } = useEstado();
  return useMemo(() => {
    const grupoDe = (codigo: string) => porCodigo.get(codigo)?.grupo ?? "pessoal";
    const classeDe = (codigo: string): bd.Classe => config.classes?.[codigo] ?? classePadrao(codigo, grupoDe(codigo));
    const ps = visao === bd.JUNTOS ? pessoas : pessoas.filter((p) => p.id === visao);
    return {
      grupoDe, classeDe,
      recorrentes: ps.flatMap((p) => (p.recorrentes ?? []).map((r) => ({ ...r, pessoaId: p.id }))),
      semGastos: [...new Set(ps.flatMap((p) => p.diasSemGastos ?? []))],
    };
  }, [porCodigo, config, pessoas, visao]);
}
