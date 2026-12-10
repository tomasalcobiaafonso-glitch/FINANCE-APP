import { describe, expect, it } from "vitest";
import { groupByDay } from "./group";

describe("groupByDay", () => {
  const today = new Date("2026-12-10T12:00:00Z");
  const items = [
    { id: "a", date: "2026-12-10T00:00:00.000Z", type: "EXPENSE", amount: "53.82" },
    { id: "b", date: "2026-12-10T00:00:00.000Z", type: "INCOME", amount: "2900" },
    { id: "c", date: "2026-12-09T00:00:00.000Z", type: "EXPENSE", amount: "64" },
    { id: "d", date: "2026-12-05T00:00:00.000Z", type: "TRANSFER", amount: "100" },
  ];
  it("cria cabeçalhos por dia com total líquido", () => {
    const rows = groupByDay(items, today);
    expect(rows.map((r) => (r.kind === "header" ? `H:${r.label}:${r.total}` : r.key))).toEqual([
      "H:Hoje:2846.18", "a", "b", "H:Ontem:-64", "c", "H:sábado, 5 de dezembro:0", "d",
    ]);
  });
  it("lista vazia", () => expect(groupByDay([], today)).toEqual([]));
});
