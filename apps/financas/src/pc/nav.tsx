import { createContext, useContext } from "react";

export type Secao = "resumo" | "movimentos" | "orcamentos" | "objetivos" | "faturas" | "personalizar" | "definicoes";
export interface FiltroMovimentos { mes?: string; categoria?: string; loja?: string }

export interface Nav {
  visao: string;
  /** Mês escolhido (partilhado por Resumo, Orçamentos e Movimentos). */
  mes: string;
  setMes: (m: string) => void;
  ir: (s: Secao, filtro?: FiltroMovimentos) => void;
  filtro: FiltroMovimentos;
}
export const NavCtx = createContext<Nav | null>(null);
export const useNav = () => useContext(NavCtx)!;
