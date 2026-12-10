import { describe, it, expect } from "vitest";
import {
  allocate, toCents, formatEUR, computeSettlement, describeDebts, budgetStatus, newlyCrossed, goalProgress,
  savingsRate, fireProgress, emergencyFundMonths, monthWithHighestSavings, xirr, cagr, maxDrawdown, assetAllocation,
  can, canConfigure, ownersForView, parseReceiptText, suggestCategory, fromAzureReceipt, needsVisionFallback,
} from "../src";

const nbsp = (s: string) => s.replace(/ | /g, " ");

describe("money", () => {
  it("allocate soma exatamente o total", () => {
    expect(allocate(10001, [50, 50])).toEqual([5001, 5000]);
    expect(allocate(10000, [70, 30])).toEqual([7000, 3000]);
    expect(allocate(1000, [33.33, 33.33, 33.34]).reduce((a, b) => a + b)).toBe(1000);
    expect(() => allocate(100, [60, 30])).toThrow();
  });
  it("formata em pt-PT", () => expect(nbsp(formatEUR(5382))).toBe("53,82 €"));
});

describe("acertos entre o casal", () => {
  it("exemplo do enunciado: Tomás 1200€, Parceira 800€, 50/50 → Parceira deve 200€", () => {
    const s = computeSettlement(["t", "p"], [
      { id: "1", amount: toCents(1200), paidBy: "t", split: { t: 50, p: 50 } },
      { id: "2", amount: toCents(800), paidBy: "p", split: { t: 50, p: 50 } },
    ]);
    expect(s.debts).toEqual([{ from: "p", to: "t", amount: 20000 }]);
    expect(describeDebts(s.debts, { t: "Tomás", p: "Parceira" }, (c) => nbsp(formatEUR(c)))).toEqual(["Parceira deve 200,00 € ao Tomás"]);
  });
  it("divisões personalizadas e acertos já pagos", () => {
    const s = computeSettlement(
      ["t", "p"],
      [
        { id: "1", amount: 10000, paidBy: "t", split: { t: 70, p: 30 } }, // p deve 30
        { id: "2", amount: 5000, paidBy: "p", split: { t: 100, p: 0 } }, // t deve 50
      ],
      [{ from: "t", to: "p", amount: 1000 }],
    );
    // net t = 100-120 + 10 = -10 → t deve 10€
    expect(s.debts).toEqual([{ from: "t", to: "p", amount: 1000 }]);
  });
  it("tudo acertado", () => {
    const s = computeSettlement(["t", "p"], [{ id: "1", amount: 100, paidBy: "t", split: { t: 100, p: 0 } }]);
    expect(s.debts).toEqual([]);
  });
});

describe("orçamentos", () => {
  it("planeado vs real, desvio e alertas", () => {
    const r = budgetStatus(
      [{ categoryId: "super", planned: 40000 }, { categoryId: "rest", planned: 15000 }, { categoryId: "lazer", planned: 10000 }],
      { super: 33000, rest: 16000, lazer: 2000 },
    );
    expect(r.lines[0]).toMatchObject({ usedPct: 82.5, level: "warning", crossedThresholds: [80] });
    expect(r.lines[1]).toMatchObject({ deviation: 1000, level: "exceeded", crossedThresholds: [80, 90, 100] });
    expect(r.lines[2].level).toBe("ok");
    expect(r.totals.planned).toBe(65000);
    expect(newlyCrossed(79, 91)).toEqual([80, 90]);
  });
});

describe("objetivos", () => {
  it("percentagem, valor em falta, data prevista", () => {
    const today = new Date(2026, 11, 10);
    const g = goalProgress(toCents(40000), toCents(12500), { targetDate: new Date(2028, 5, 30), avgMonthlyContribution: toCents(1000), today });
    expect(g.pct).toBe(31.3);
    expect(g.remaining).toBe(toCents(27500));
    expect(g.projectedDate?.getFullYear()).toBe(2029); // 28 meses → abril 2029
    expect(g.onTrack).toBe(false);
    expect(g.requiredMonthly).toBe(152778); // 27 500 € / 18 meses
  });
});

describe("KPIs", () => {
  it("taxa de poupança, FIRE e fundo de emergência", () => {
    expect(savingsRate({ income: 400000, expenses: 260000 })).toBe(35);
    expect(fireProgress(toCents(150000), toCents(30000))).toEqual({ fireNumber: toCents(750000), pct: 20 });
    expect(emergencyFundMonths(toCents(15000), toCents(2500))).toBe(6);
    const best = monthWithHighestSavings([
      { month: "2026-10", income: 100, expenses: 90, invested: 0 },
      { month: "2026-11", income: 100, expenses: 50, invested: 0 },
    ]);
    expect(best?.month).toBe("2026-11");
  });
});

describe("investimentos", () => {
  it("XIRR de 10% num ano", () => {
    const r = xirr([{ date: new Date("2025-01-01"), amount: -1000 }, { date: new Date("2026-01-01"), amount: 1100 }]);
    expect(r).toBeCloseTo(0.1, 4);
  });
  it("XIRR com aportes mensais", () => {
    const flows = Array.from({ length: 12 }, (_, i) => ({ date: new Date(2025, i, 1), amount: -100 }));
    flows.push({ date: new Date(2026, 0, 1), amount: 1300 });
    const r = xirr(flows);
    expect(r).toBeGreaterThan(0.14);
    expect(r).toBeLessThan(0.17);
  });
  it("CAGR, drawdown e alocação", () => {
    expect(cagr(1000, 2000, 5)).toBeCloseTo(0.1487, 4);
    expect(maxDrawdown([100, 120, 90, 130, 104])).toBeCloseTo(-0.25, 6);
    expect(assetAllocation([
      { class: "ETF", quantity: 10, avgPrice: 100, currentPrice: 120 },
      { class: "CRYPTO", quantity: 1, avgPrice: 300, currentPrice: 400 },
    ])).toEqual({ ETF: 75, CRYPTO: 25 });
  });
});

describe("permissões", () => {
  const rec = { ownerId: "p", householdId: "h" };
  const policyOff = { allowMutualEdit: false };
  const policyOn = { allowMutualEdit: true };
  it("ambos leem tudo", () => expect(can({ userId: "t", householdId: "h", platform: "MOBILE" }, "read", rec, policyOff).allowed).toBe(true));
  it("mobile nunca edita dados do parceiro", () =>
    expect(can({ userId: "t", householdId: "h", platform: "MOBILE" }, "update", rec, policyOn).allowed).toBe(false));
  it("web só edita parceiro com edição mútua", () => {
    expect(can({ userId: "t", householdId: "h", platform: "WEB" }, "delete", rec, policyOff).allowed).toBe(false);
    expect(can({ userId: "t", householdId: "h", platform: "WEB" }, "delete", rec, policyOn).allowed).toBe(true);
  });
  it("outro agregado é sempre negado", () =>
    expect(can({ userId: "t", householdId: "x", platform: "WEB" }, "read", rec, policyOn).allowed).toBe(false));
  it("configuração só na web e modos de vista", () => {
    expect(canConfigure({ userId: "t", householdId: "h", platform: "MOBILE" }).allowed).toBe(false);
    expect(ownersForView("joint", "t", "p")).toEqual(["t", "p"]);
  });
});

describe("OCR", () => {
  const talao = `CONTINENTE MODELO
Modelo Continente Hipermercados S.A.
NIF: 502011475
Fatura Simplificada FS 0123/45678
ATCUD: JFQ7H2K9-45678
08/12/2026 18:42
LEITE MIMOSA 1L      0,89
...
IVA 6%               3,05
TOTAL A PAGAR EUR   53,82`;

  it("extrai os campos do exemplo Continente", () => {
    const d = parseReceiptText(talao);
    expect(d).toMatchObject({
      merchant: "CONTINENTE MODELO",
      merchantNif: "502011475",
      date: "2026-12-08",
      time: "18:42",
      total: 53.82,
      vat: 3.05,
      atcud: "JFQ7H2K9-45678",
      suggestedCategory: "supermercado",
      confidence: 1,
    });
    expect(needsVisionFallback(d)).toBe(false);
  });
  it("categorias por comerciante e aprendizagem pelo histórico", () => {
    expect(suggestCategory("WORTEN - EQUIPAMENTOS PARA O LAR S.A.")).toBe("tecnologia");
    expect(suggestCategory("Pingo Doce")).toBe("supermercado");
    expect(suggestCategory("Tasca do Zé", { tasca_do_ze: "restaurantes" })).toBe("restaurantes");
    expect(suggestCategory("Loja Desconhecida")).toBeNull();
  });
  it("mapeia output do Azure Document Intelligence", () => {
    const d = fromAzureReceipt({
      fields: {
        MerchantName: { valueString: "Galp", confidence: 0.98 },
        TransactionDate: { valueDate: "2026-12-01", confidence: 0.95 },
        TransactionTime: { valueTime: "09:15:00" },
        Total: { valueCurrency: { amount: 61.2, currencyCode: "EUR" }, confidence: 0.4 },
      },
    });
    expect(d).toMatchObject({ merchant: "Galp", total: 61.2, time: "09:15", suggestedCategory: "combustivel" });
    expect(needsVisionFallback(d)).toBe(true); // confiança média 0.78 → pede GPT Vision
  });
});
