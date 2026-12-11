import { describe, expect, it } from "vitest";
import type { Recorrente } from "@fc/formato";
import type { MovimentoPC, Objetivo } from "./db";
import { calcularIndicadores, classePadrao, inflacaoPessoal, periodoDe, previsaoObjetivo, type Contexto } from "./analise";

let n = 0;
const mov = (data: string, valor: number, codigo = "supermercado", o: Partial<MovimentoPC> = {}): MovimentoPC => ({
  id: `m${++n}`, tipo: "despesa", valorCentimos: valor, data, loja: "Continente", categoria: { codigo, nome: codigo }, nota: "", faturas: [],
  criadoEm: `${data}T10:00:00Z`, alteradoEm: `${data}T10:00:00Z`, pessoaId: "a", ...o,
});
const GRUPOS: Record<string, string> = { renda: "habitacao", supermercado: "alimentacao", restaurantes: "alimentacao", delivery: "alimentacao", roupa: "compras" };
const ctx = (movimentos: MovimentoPC[], o: Partial<Contexto> = {}): Contexto => ({
  movimentos, pessoas: [{ id: "a" }, { id: "b" }], recorrentes: [], hoje: "2026-12-11",
  periodo: periodoDe("mes", "2026-11", "2026-12-11"), grupoDe: (c) => GRUPOS[c] ?? "outros",
  classeDe: (c) => classePadrao(c, GRUPOS[c] ?? "outros"), objetivos: [], fundoEmergencia: null, ...o,
});

describe("períodos", () => {
  it("mês, 3 meses e ano, sem passar de hoje", () => {
    expect(periodoDe("mes", "2026-11", "2026-12-11")).toMatchObject({ inicio: "2026-11-01", fim: "2026-11-30", dias: 30, completo: true });
    expect(periodoDe("mes", "2026-12", "2026-12-11")).toMatchObject({ fim: "2026-12-11", dias: 11, completo: false });
    expect(periodoDe("3m", "2026-02", "2026-12-11")).toMatchObject({ inicio: "2025-12-01", fim: "2026-02-28", meses: ["2025-12", "2026-01", "2026-02"] });
    expect(periodoDe("ano", "2026-12", "2026-12-11")).toMatchObject({ inicio: "2026-01-01", fim: "2026-12-11" });
  });
});

describe("indicadores", () => {
  it("hábitos: dias úteis vs fim de semana, café, delivery, lojas e faturas", () => {
    const ms = [
      mov("2026-11-02", 300, "restaurantes", { loja: "Café Central" }), // segunda
      mov("2026-11-03", 400, "restaurantes", { loja: "Café Central" }),
      mov("2026-11-07", 2000, "delivery", { loja: "Uber Eats" }), // sábado
      mov("2026-11-08", 8000, "roupa", { loja: "Zara", faturas: ["f"] }), // domingo
      mov("2026-11-08", 6000, "supermercado"),
    ];
    const r = calcularIndicadores(ctx(ms));
    expect(r.gasto).toBe(16700);
    expect(r.compras).toBe(5);
    expect(r.habitos.cafe).toMatchObject({ vezes: 2, total: 700 });
    expect(r.habitos.delivery).toMatchObject({ vezes: 1, total: 2000 });
    expect(r.habitos.lojasFrequentes[0]).toMatchObject({ loja: "Café Central", vezes: 2 });
    expect(r.habitos.diaMaisCaro).toEqual({ data: "2026-11-08", valor: 14000 });
    expect(r.habitos.fimDeSemana).toMatchObject({ dias: 9, total: 16000 });
    expect(r.habitos.uteis).toMatchObject({ dias: 21, total: 700 });
    expect(r.habitos.diaSemanaMaisCaro?.dia).toBe(6);
    expect(r.faturas.comFatura).toBe(20);
    expect(r.faturas.grandesSemFatura).toMatchObject({ vezes: 1, total: 6000 });
  });

  it("estrutura: fixas, essenciais, 50/30/20 e casa", () => {
    const renda: Recorrente & { pessoaId: string } = { id: "r", tipo: "despesa", valorCentimos: 70000, loja: "Senhorio", categoria: { codigo: "renda", nome: "Renda" }, nota: "", dia: 1, ativo: true, ultimoMes: "2026-11", criadoEm: "", alteradoEm: "", pessoaId: "a" };
    const ms = [
      mov("2026-11-01", 70000, "renda", { loja: "Senhorio" }),
      mov("2026-11-05", 30000, "supermercado"),
      mov("2026-11-06", 20000, "roupa", { pessoaId: "b" }),
      mov("2026-11-25", 200000, "salario", { tipo: "receita", loja: "Empresa" }),
    ];
    const r = calcularIndicadores(ctx(ms, { recorrentes: [renda] }));
    expect(r.estrutura).toMatchObject({ fixas: 70000, variaveis: 50000, essenciais: 100000, superfluas: 20000, casaPct: 35 });
    expect(r.estrutura.regra).toEqual({ necessidades: 50, desejos: 10, poupanca: 40 });
    expect(r.casal.pagoPor).toEqual([{ pessoaId: "a", valor: 100000, pct: 83 }, { pessoaId: "b", valor: 20000, pct: 17 }]);
  });

  it("mês corrente: previsão conta o ritmo das variáveis e as fixas em falta", () => {
    const renda: Recorrente & { pessoaId: string } = { id: "r", tipo: "despesa", valorCentimos: 70000, loja: "Senhorio", categoria: { codigo: "renda", nome: "Renda" }, nota: "", dia: 20, ativo: true, ultimoMes: "2026-11", criadoEm: "", alteradoEm: "", pessoaId: "a" };
    const r = calcularIndicadores(ctx([mov("2026-12-05", 11000)], { recorrentes: [renda], periodo: periodoDe("mes", "2026-12", "2026-12-11") }));
    // 110 € em 11 dias → 10 €/dia × 20 dias em falta + 700 € de renda
    expect(r.ritmo.previsaoMes).toBe(11000 + 20000 + 70000);
    expect(r.ritmo.mediaDiaria).toBe(1000);
  });

  it("tendência: médias de 3/6/12 meses e categoria que mais subiu", () => {
    const ms = [
      mov("2026-08-10", 10000), mov("2026-09-10", 10000), mov("2026-10-10", 10000),
      mov("2026-11-10", 10000), mov("2026-11-12", 5000, "roupa"),
    ];
    const r = calcularIndicadores(ctx(ms));
    expect(r.tendencia.medias[0]).toMatchObject({ meses: 3, media: 10000, variacao: 50 });
    expect(r.tendencia.subiu).toMatchObject({ codigo: "roupa", diferenca: 5000 });
  });

  it("inflação pessoal: preço médio nas mesmas lojas vs há um ano", () => {
    const ms = [mov("2025-11-02", 1000), mov("2025-11-09", 1000), mov("2026-11-02", 1100), mov("2026-11-09", 1100)];
    expect(inflacaoPessoal(ms, periodoDe("mes", "2026-11", "2026-12-11"))).toEqual({ pct: 10, base: "ano", lojas: 1 });
    expect(inflacaoPessoal(ms.slice(2), periodoDe("mes", "2026-11", "2026-12-11"))).toBeNull();
  });

  it("orçamento: categorias em risco pela projeção do mês", () => {
    const r = calcularIndicadores(ctx([mov("2026-12-05", 20000), mov("2026-12-06", 1000, "roupa")], {
      periodo: periodoDe("mes", "2026-12", "2026-12-11"),
      orcamento: { chave: "juntos:2026-12", ambito: "juntos", mes: "2026-12", linhas: { supermercado: 40000, roupa: 10000 } },
    }));
    expect(r.metas.orcamento?.emRisco.map((x) => x.codigo)).toEqual(["supermercado"]);
    expect(r.metas.orcamento?.tempoPct).toBe(35);
  });

  it("fundo de emergência em meses de despesas essenciais", () => {
    const ms = ["2026-09", "2026-10", "2026-11"].map((m) => mov(`${m}-10`, 100000));
    expect(calcularIndicadores(ctx(ms, { fundoEmergencia: 450000 })).metas.emergencia).toMatchObject({ meses: 4.5 });
  });
});

describe("objetivos", () => {
  it("prevê o mês em que chega ao alvo ao ritmo dos últimos 3 meses", () => {
    const o: Objetivo = { id: "o", nome: "Férias", emoji: "🏖️", dono: "juntos", alvoCentimos: 100000, prazo: "2027-03-31", criadoEm: "", concluidoEm: null,
      contribuicoes: ["2026-10-01", "2026-11-01", "2026-12-01"].map((data, i) => ({ id: `c${i}`, pessoaId: null, valorCentimos: 10000, data, nota: "" })) };
    expect(previsaoObjetivo(o, "2026-12-11")).toMatchObject({ falta: 70000, porMes: 10000, meses: 7, mesPrevisto: "2027-07", aTempo: false });
  });
});
