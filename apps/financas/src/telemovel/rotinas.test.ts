import { describe, expect, it } from "vitest";
import type { Movimento, Recorrente } from "@fc/formato";
import { diaNoMes, diasSeguidos, fixasPorTratar, indicadores, proximaData } from "./rotinas";

let n = 0;
const mov = (data: string, valor: number, extra: Partial<Movimento> = {}): Movimento => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, tipo: "despesa", valorCentimos: valor, data, loja: null,
  categoria: { codigo: "supermercado", nome: "Supermercado" }, nota: "", faturas: [], criadoEm: `${data}T10:00:00.000Z`, alteradoEm: `${data}T10:00:00.000Z`, ...extra,
});
const fixa = (extra: Partial<Recorrente>): Recorrente => ({
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", tipo: "despesa", valorCentimos: 75000, loja: "Senhorio", categoria: { codigo: "renda", nome: "Renda" },
  nota: "", dia: 1, ativo: true, ultimoMes: null, criadoEm: "2026-01-01T00:00:00.000Z", alteradoEm: "2026-01-01T00:00:00.000Z", ...extra,
});

describe("dias seguidos", () => {
  it("conta registos e dias sem gastos, até hoje", () => {
    const r = diasSeguidos([mov("2026-12-11", 100), mov("2026-12-10", 100), mov("2026-12-08", 5)], ["2026-12-09"], "2026-12-11");
    expect(r).toEqual({ atual: 4, registouHoje: true, recorde: 4 });
  });
  it("se hoje ainda não registou, a série de ontem continua viva", () => {
    expect(diasSeguidos([mov("2026-12-10", 1), mov("2026-12-09", 1)], [], "2026-12-11")).toMatchObject({ atual: 2, registouHoje: false });
  });
  it("um dia falhado recomeça a série mas o recorde fica", () => {
    const xs = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-12-10", "2026-12-11"].map((d) => mov(d, 1));
    expect(diasSeguidos(xs, [], "2026-12-11")).toEqual({ atual: 2, registouHoje: true, recorde: 4 });
  });
  it("atravessa a mudança de mês e de ano", () => {
    expect(diasSeguidos([mov("2026-12-31", 1), mov("2027-01-01", 1)], [], "2027-01-01").atual).toBe(2);
  });
  it("movimentos com data futura não contam", () => {
    expect(diasSeguidos([mov("2026-12-12", 1)], [], "2026-12-11").atual).toBe(0);
  });
});

describe("despesas fixas", () => {
  it("dia 31 em fevereiro passa para o último dia", () => {
    expect(diaNoMes({ dia: 31 }, "2027-02")).toBe("2027-02-28");
    expect(diaNoMes({ dia: 31 }, "2028-02")).toBe("2028-02-29");
  });
  it("aparecem a partir do dia, só uma vez por mês e não quando desligadas", () => {
    const renda = fixa({ dia: 8 });
    expect(fixasPorTratar([renda], "2026-12-07")).toEqual([]);
    expect(fixasPorTratar([renda], "2026-12-08")).toEqual([renda]);
    expect(fixasPorTratar([renda], "2026-12-20")).toEqual([renda]);
    expect(fixasPorTratar([{ ...renda, ultimoMes: "2026-12" }], "2026-12-20")).toEqual([]);
    expect(fixasPorTratar([{ ...renda, ativo: false }], "2026-12-20")).toEqual([]);
  });
  it("próxima data", () => {
    expect(proximaData(fixa({ dia: 25 }), "2026-12-11")).toBe("2026-12-25");
    expect(proximaData(fixa({ dia: 25, ultimoMes: "2026-12" }), "2026-12-11")).toBe("2027-01-25");
  });
});

describe("indicadores do mês", () => {
  it("média diária, previsão com fixas em falta e dias até ao ordenado", () => {
    const xs = [mov("2026-12-02", 10000), mov("2026-12-10", 10000), mov("2026-11-05", 60000), mov("2026-10-05", 30000),
      mov("2026-11-25", 195000, { tipo: "receita", categoria: { codigo: "salario", nome: "Salário" } })];
    const k = indicadores(xs, [fixa({ dia: 28 })], "2026-12-10");
    expect(k.gasto).toBe(20000);
    expect(k.mediaDiaria).toBe(2000);
    // 200 € em 10 dias → +21 dias a 20 €/dia = 620 €, mais a renda de 750 € ainda por pagar
    expect(k.previsao).toBe(20000 + 2000 * 21 + 75000);
    expect(k.media3).toBe(45000);
    expect(k.compras).toBe(2);
    expect(k.ticketMedio).toBe(10000);
    expect(k.diasAteOrdenado).toBe(15);
    expect(k.taxaPoupanca).toBeNull();
  });
  it("fixa já paga não entra no ritmo diário", () => {
    const renda = fixa({ dia: 1, ultimoMes: "2026-12" });
    const xs = [mov("2026-12-01", 75000, { loja: "Senhorio", categoria: { codigo: "renda", nome: "Renda" } }), mov("2026-12-05", 5000)];
    const k = indicadores(xs, [renda], "2026-12-10");
    expect(k.previsao).toBe(80000 + Math.round((5000 / 10) * 21));
  });
});
