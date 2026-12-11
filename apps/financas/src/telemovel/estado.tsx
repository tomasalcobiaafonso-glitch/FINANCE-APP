import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CATEGORIAS_BASE, juntarCategorias, type Categoria, type Movimento, type Pessoa, type Recorrente } from "@fc/formato";
import { normalizeMerchant } from "@fc/domain";
import * as bd from "./db";

export interface Loja { nome: string; codigo: string | null; usos: number }

interface Estado {
  pronto: boolean;
  pessoa: Pessoa | undefined;
  movimentos: Movimento[];
  faturas: Map<string, bd.FaturaMeta>;
  categorias: Categoria[];
  porCodigo: Map<string, Categoria>;
  lojas: Loja[];
  ultimaExportacao: bd.UltimaExportacao | undefined;
  recorrentes: Recorrente[];
  diasSemGastos: string[];
  nifs: Record<string, string>;
  recarregar: () => Promise<void>;
}

const Ctx = createContext<Estado | null>(null);
export const useEstado = () => useContext(Ctx)!;

export function EstadoProvider({ children }: { children: React.ReactNode }) {
  const [s, set] = useState<Omit<Estado, "recarregar" | "categorias" | "porCodigo" | "lojas"> & { pessoais: Awaited<ReturnType<typeof bd.listarCategorias>> }>({
    pronto: false, pessoa: undefined, movimentos: [], faturas: new Map(), ultimaExportacao: undefined, pessoais: [], recorrentes: [], diasSemGastos: [], nifs: {},
  });

  const recarregar = useCallback(async () => {
    const [pessoa, movimentos, faturas, pessoais, ultimaExportacao, recorrentes, diasSemGastos, nifs] = await Promise.all([
      bd.obterPessoa(), bd.listarMovimentos(), bd.listarFaturasMeta(), bd.listarCategorias(), bd.obterUltimaExportacao(),
      bd.listarRecorrentes(), bd.obterDiasSemGastos(), bd.obterNifs(),
    ]);
    set({ pronto: true, pessoa, movimentos, faturas: new Map(faturas.map((f) => [f.id, f])), pessoais, ultimaExportacao, recorrentes, diasSemGastos, nifs });
  }, []);
  useEffect(() => { void recarregar(); }, [recarregar]);

  const valor = useMemo<Estado>(() => {
    const categorias = juntarCategorias(s.pessoais.map((c) => ({ ...c, grupo: "pessoal", grupoNome: "Outras" })));
    // Lojas já usadas (mais usadas primeiro) → sugestões e aprendizagem da categoria
    const lojas = new Map<string, Loja>();
    for (const m of [...s.movimentos].reverse()) {
      if (!m.loja) continue;
      const k = normalizeMerchant(m.loja);
      const l = lojas.get(k);
      lojas.set(k, { nome: m.loja, codigo: m.categoria.codigo, usos: (l?.usos ?? 0) + 1 });
    }
    return {
      ...s, recarregar, categorias, porCodigo: new Map(categorias.map((c) => [c.codigo, c])),
      lojas: [...lojas.values()].sort((a, b) => b.usos - a.usos),
    };
  }, [s, recarregar]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export const categoriaDe = (porCodigo: Map<string, Categoria>, m: Movimento): Categoria =>
  porCodigo.get(m.categoria.codigo) ?? { codigo: m.categoria.codigo, nome: m.categoria.nome, tipo: m.tipo, emoji: "📦", grupo: "outros", grupoNome: "Outros" };

export { CATEGORIAS_BASE };
