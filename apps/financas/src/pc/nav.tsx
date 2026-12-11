import { createContext, useContext } from "react";

export type Secao = "resumo" | "indicadores" | "calendario" | "movimentos" | "orcamentos" | "objetivos" | "simulador" | "wrapped" | "faturas" | "personalizar" | "definicoes";
/** Filtro com que se abre uma secção (Movimentos: mês/dia/categoria/loja; Wrapped: edição a abrir). */
export interface FiltroMovimentos { mes?: string; dia?: string; categoria?: string; loja?: string; wrapped?: string }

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
