import { describe, expect, it } from "vitest";
import { lerQrFatura } from "./qr-fatura";

// Exemplo no formato da Portaria 195/2020 (dados fictícios)
const EXEMPLO = "A:500000000*B:999999990*C:PT*D:FS*E:N*F:20261203*G:FS 001/12345*H:ABCD1234-12345*I1:PT*I7:10.08*I8:2.32*N:2.32*O:12.40*Q:abcd*R:1234";

describe("QR da fatura", () => {
  it("lê NIF, data, total e documento", () => {
    expect(lerQrFatura(EXEMPLO)).toEqual({ nif: "500000000", data: "2026-12-03", totalCentimos: 1240, tipoDocumento: "FS", numero: "FS 001/12345", atcud: "ABCD1234-12345" });
  });
  it("total sem casas decimais ou com vírgula", () => {
    expect(lerQrFatura("A:500000000*F:20261203*O:45")?.totalCentimos).toBe(4500);
    expect(lerQrFatura("A:500000000*F:20261203*O:7,5")?.totalCentimos).toBe(750);
  });
  it("data impossível fica em branco, o resto lê-se", () => {
    expect(lerQrFatura("A:500000000*F:20260231*O:1.00")).toMatchObject({ data: null, totalCentimos: 100 });
  });
  it("recusa QR que não são de faturas", () => {
    expect(lerQrFatura("https://exemplo.pt")).toBeNull();
    expect(lerQrFatura("A:12*O:1.00")).toBeNull();
    expect(lerQrFatura("A:500000000*F:20261203")).toBeNull();
    expect(lerQrFatura("")).toBeNull();
  });
});
