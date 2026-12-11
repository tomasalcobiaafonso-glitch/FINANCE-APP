import { describe, expect, it } from "vitest";
import type { MovimentoPC } from "./db";
import { dadosWrapped, disponivel, edicaoAno, edicaoMes, edicoesDisponiveis, personalidade } from "./wrapped-dados";

let n = 0;
const mov = (data: string, valor: number, codigo = "supermercado", o: Partial<MovimentoPC> = {}): MovimentoPC => ({
  id: `m${++n}`, tipo: "despesa", valorCentimos: valor, data, loja: "Continente", categoria: { codigo, nome: codigo }, nota: "", faturas: [],
  criadoEm: "", alteradoEm: "", pessoaId: "a", ...o,
});

describe("Wrapped", () => {
  it("o do mês abre no último dia; o do ano a 30 de dezembro", () => {
    expect(disponivel(edicaoMes("2026-11"), "2026-11-29")).toBe(false);
    expect(disponivel(edicaoMes("2026-11"), "2026-11-30")).toBe(true);
    expect(disponivel(edicaoAno("2026"), "2026-12-29")).toBe(false);
    expect(disponivel(edicaoAno("2026"), "2026-12-30")).toBe(true);
    expect(edicoesDisponiveis([mov("2025-12-01", 1), mov("2026-11-03", 1), mov("2026-12-01", 1)], "2026-12-11").map((e) => e.chave)).toEqual(["2026-11", "2025-12", "2025"]);
  });
  it("junta os números do período", () => {
    const ms = [
      mov("2026-11-01", 300, "restaurantes", { loja: "Café" }), mov("2026-11-02", 300, "restaurantes", { loja: "Café" }),
      mov("2026-11-10", 10000, "supermercado", { pessoaId: "b" }), mov("2026-10-01", 5300),
      mov("2026-11-25", 100000, "salario", { tipo: "receita" }),
    ];
    const d = dadosWrapped(ms, [{ id: "a" }, { id: "b" }], edicaoMes("2026-11"), () => "alimentacao");
    expect(d).toMatchObject({ gasto: 10600, compras: 3, cafe: { vezes: 2, total: 600 }, diasSemGastos: 27, taxaPoupanca: 89, variacao: 100 });
    expect(d.topLoja).toMatchObject({ loja: "Café", vezes: 2 });
    expect(d.diaMaisCaro).toMatchObject({ data: "2026-11-10", valor: 10000 });
    expect(d.porPessoa).toEqual([{ pessoaId: "a", valor: 600 }, { pessoaId: "b", valor: 10000 }]);
    expect(d.personalidade.nome).toBe("Esquilo Poupador");
  });
  it("personalidade pelos gastos", () => {
    const base = { plural: true, gasto: 1000, grupoDe: () => "lazer", taxaPoupanca: 5, topLoja: null, compras: 10, cafe: 0 };
    expect(personalidade({ ...base, categorias: [{ codigo: "delivery", valor: 300 }] }).nome).toBe("Gourmet");
    expect(personalidade({ ...base, categorias: [{ codigo: "ferias", valor: 300 }] }).nome).toBe("Explorador");
    expect(personalidade({ ...base, grupoDe: () => "outros", categorias: [{ codigo: "x", valor: 100 }] }).nome).toBe("Equilibrado");
  });
});
