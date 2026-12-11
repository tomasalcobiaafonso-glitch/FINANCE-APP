import { describe, expect, it } from "vitest";
import { completarValor, restoDoValor } from "./valor";

describe("valor com 2 casas", () => {
  it("mostra o que falta enquanto se escreve", () => {
    expect(restoDoValor("")).toBe("0,00");
    expect(restoDoValor("12")).toBe(",00");
    expect(restoDoValor("12,")).toBe("00");
    expect(restoDoValor("12,5")).toBe("0");
    expect(restoDoValor("12,50")).toBe("");
    expect(restoDoValor("12.4")).toBe("0");
    expect(restoDoValor("", "2900,00")).toBe("2900,00");
  });
  it("completa ao sair do campo", () => {
    expect(completarValor("12")).toBe("12,00");
    expect(completarValor("12,5")).toBe("12,50");
    expect(completarValor("1.234,5")).toBe("1234,50");
    expect(completarValor("")).toBe("");
    expect(completarValor("abc")).toBe("abc");
  });
});
