import { describe, expect, it } from "vitest";
import { fimDoAno, horizontes, mesesAte, PREDEFINICOES, projetar, realPorBalde, somaPct } from "./simulacao";

describe("simulador", () => {
  it("as predefinições somam 100", () => { for (const p of PREDEFINICOES) expect(somaPct(p.regras)).toBe(100); });
  it("real por balde: sem desejos, os supérfluos contam como gastos; o poupado divide-se", () => {
    const r = realPorBalde(PREDEFINICOES[0]!.regras, { essenciais: 100000, superfluas: 20000, poupado: 40000 });
    expect(r).toEqual([{ id: "g", valor: 120000 }, { id: "p", valor: 20000 }, { id: "e", valor: 20000 }]);
  });
  it("projeção com e sem rendimento", () => {
    expect(projetar(0, 10000, 0, 12).at(-1)).toBe(120000);
    expect(projetar(100000, 0, 12, 12).at(-1)).toBe(112683);
  });
  it("meses até ao alvo", () => {
    expect(mesesAte(0, 30000, 10000)).toBe(3);
    expect(mesesAte(50000, 30000, 0)).toBe(0);
    expect(mesesAte(0, 30000, 0)).toBeNull();
  });
  it("horizontes começam no fim do ano", () => {
    expect(horizontes("2026-12-11").map((h) => h.meses)).toEqual([12, 24, 36, 60, 120]);
    expect(horizontes("2026-03-01")[0]).toMatchObject({ id: "ano", meses: 9 });
  });
  it("fim do ano ao ritmo atual", () => {
    expect(fimDoAno(100000, 150000, 10000, 15000, "2026-11-31".replace("31", "30")).gasto).toBeGreaterThan(110000);
  });
});
