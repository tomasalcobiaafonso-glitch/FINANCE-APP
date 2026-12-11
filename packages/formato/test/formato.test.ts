import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  CATEGORIAS_BASE, ErroFormato, codigoPessoal, compararMovimentos, criarExportacao, juntarCategorias, lerExportacao, sha256Hex,
  type FaturaGuardada, type Movimento, type PedidoExportacao,
} from "../src";

const pessoa = { id: "11111111-1111-4111-8111-111111111111", nome: "Tomás" };
const foto = new Uint8Array(Array.from({ length: 3000 }, (_, i) => (i * 7) % 256));
const pdf = strToU8("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

async function fatura(id: string, bytes: Uint8Array, tipo: FaturaGuardada["tipo"], nome: string): Promise<FaturaGuardada> {
  return { id, tipo, nomeOriginal: nome, tamanho: bytes.length, sha256: await sha256Hex(bytes), criadaEm: "2026-12-01T10:00:00.000Z" };
}

const F1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const F2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mov = (n: number, extra: Partial<Movimento> = {}): Movimento => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  tipo: "despesa", valorCentimos: 1240, data: "2026-12-01", loja: "Continente",
  categoria: { codigo: "supermercado", nome: "Supermercado" }, nota: "", faturas: [],
  criadoEm: "2026-12-01T18:42:10.000Z", alteradoEm: "2026-12-01T18:42:10.000Z", ...extra,
});

async function pedido(): Promise<PedidoExportacao> {
  return {
    pessoa,
    movimentos: [
      mov(1, { faturas: [F1] }),
      mov(2, { tipo: "receita", valorCentimos: 150000, data: "2026-11-30", loja: "Salário", categoria: { codigo: "salario", nome: "Salário" } }),
      // Texto difícil: acentos, emoji, ponto e vírgula, aspas, quebras de linha
      mov(3, { valorCentimos: 1, loja: 'Café "O Zé"; Lda', nota: "Pão, açúcar;\n2.ª linha — ✓ 🍞", faturas: [F2], categoria: { codigo: "pessoal-ginasio", nome: "Ginásio" } }),
      mov(4, { valorCentimos: 99_999_999_99, data: "2024-02-29", loja: null }),
    ],
    categorias: [{ codigo: "pessoal-ginasio", nome: "Ginásio", tipo: "despesa", emoji: "🏋️" }],
    faturas: [await fatura(F1, foto, "image/jpeg", "IMG_2041.jpg"), await fatura(F2, pdf, "application/pdf", "fatura café.pdf")],
    ficheiros: new Map([[F1, foto], [F2, pdf]]),
    appVersao: "1.0.0",
    agora: new Date("2026-12-11T18:00:00Z"),
  };
}

describe("exportar → importar (ida e volta)", () => {
  it("não perde nada: movimentos, texto, valores, datas, categorias e faturas", async () => {
    const p = await pedido();
    const { zip, nomeFicheiro, manifesto } = await criarExportacao(p);
    expect(nomeFicheiro).toBe("financas-tomas-2026-12-11.zip");
    expect(manifesto.contagens).toEqual({ movimentos: 4, faturas: 2, faturasIncluidas: 2 });

    const r = await lerExportacao(zip);
    const ordenar = (xs: Movimento[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id));
    expect(ordenar(r.dados.movimentos)).toEqual(ordenar(p.movimentos));
    expect(r.dados.categorias).toEqual(p.categorias);
    expect(r.dados.pessoa).toEqual(pessoa);
    expect(r.faturas.get(F1)!.bytes).toEqual(foto);
    expect(r.faturas.get(F2)!.bytes).toEqual(pdf);
    expect(r.faturas.get(F2)!.info.nomeOriginal).toBe("fatura café.pdf");
  });

  it("leva as despesas fixas e os dias sem gastos; ficheiros antigos sem eles continuam válidos", async () => {
    const renda = { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", tipo: "despesa" as const, valorCentimos: 75000, loja: "Senhorio", categoria: { codigo: "renda", nome: "Renda" }, nota: "", dia: 1, ativo: true, ultimoMes: "2026-12", criadoEm: "2026-12-01T10:00:00.000Z", alteradoEm: "2026-12-01T10:00:00.000Z" };
    const { zip } = await criarExportacao({ ...(await pedido()), recorrentes: [renda], diasSemGastos: ["2026-12-03", "2026-12-02", "2026-12-03"] });
    const r = await lerExportacao(zip);
    expect(r.dados.recorrentes).toEqual([renda]);
    expect(r.dados.diasSemGastos).toEqual(["2026-12-02", "2026-12-03"]);

    // Um ficheiro de uma versão anterior da app (sem estes campos) lê-se igual
    const f = unzipSync(zip);
    const dados = JSON.parse(strFromU8(f["dados.json"]));
    delete dados.recorrentes; delete dados.diasSemGastos;
    f["dados.json"] = strToU8(JSON.stringify(dados));
    const man = JSON.parse(strFromU8(f["manifesto.json"]));
    man.dadosSha256 = await sha256Hex(f["dados.json"]);
    f["manifesto.json"] = strToU8(JSON.stringify(man));
    const antigo = await lerExportacao(zipSync(f));
    expect(antigo.dados.recorrentes).toBeUndefined();
    expect(antigo.dados.movimentos).toHaveLength(4);
  });

  it("o zip tem manifesto, dados, CSV legível no Excel e a pasta faturas/", async () => {
    const { zip } = await criarExportacao(await pedido());
    const nomes = Object.keys(unzipSync(zip)).sort();
    expect(nomes).toEqual(["dados.json", `faturas/${F1}.jpg`, `faturas/${F2}.pdf`, "manifesto.json", "movimentos.csv"]);
    const bruto = unzipSync(zip)["movimentos.csv"];
    expect([...bruto.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM: o Excel abre os acentos certos
    const csv = strFromU8(bruto).replace(/^\uFEFF/, "");
    expect(csv.startsWith("data;tipo;valor;loja;categoria;nota;faturas;id")).toBe(true);
    expect(csv).toContain('2026-12-01;despesa;0,01;"Café ""O Zé""; Lda";Ginásio;"Pão, açúcar;\n2.ª linha — ✓ 🍞";1;');
    expect(csv).toContain("2026-11-30;receita;1500,00;Salário;Salário;;0;");
  });

  it("aceita a pasta descomprimida (com ou sem pasta à volta)", async () => {
    const { zip } = await criarExportacao(await pedido());
    const soltos = new Map(Object.entries(unzipSync(zip)).map(([k, v]) => [`financas-tomas-2026-12-11/${k}`, v]));
    const r = await lerExportacao(soltos);
    expect(r.dados.movimentos).toHaveLength(4);
    expect(r.faturas.size).toBe(2);
  });

  it("faturas já enviadas não voltam a ir no zip, mas ficam listadas", async () => {
    const p = await pedido();
    p.ficheiros = new Map([[F2, pdf]]); // F1 já foi exportada antes
    const { zip, manifesto } = await criarExportacao(p);
    expect(manifesto.faturas.find((f) => f.id === F1)!.incluida).toBe(false);
    expect(Object.keys(unzipSync(zip))).not.toContain(`faturas/${F1}.jpg`);
    const r = await lerExportacao(zip);
    expect([...r.faturas.keys()]).toEqual([F2]);
    expect(r.manifesto.faturas.map((f) => f.id).sort()).toEqual([F1, F2]);
  });
});

describe("ficheiros inválidos são recusados sem importar nada", () => {
  const mexer = async (fn: (f: Record<string, Uint8Array>) => void) => {
    const { zip } = await criarExportacao(await pedido());
    const f = unzipSync(zip);
    fn(f);
    return zipSync(f);
  };
  const falha = async (entrada: Uint8Array | Map<string, Uint8Array>, msg: RegExp) => {
    const e = await lerExportacao(entrada).then(() => null, (e) => e);
    expect(e).toBeInstanceOf(ErroFormato);
    expect(`${e.message} ${e.detalhes.join(" ")}`).toMatch(msg);
  };

  it("não é um zip", () => falha(strToU8("data;valor\n"), /não é um .zip/));
  it("zip cortado a meio (download incompleto)", async () => {
    const { zip } = await criarExportacao(await pedido());
    await falha(zip.slice(0, Math.floor(zip.length / 2)), /danificado ou incompleto/);
  });
  it("zip de outra coisa", () => falha(zipSync({ "foto.jpg": foto }), /manifesto/));
  it("dados.json alterado à mão", () =>
    mexer((f) => { f["dados.json"] = strToU8(strFromU8(f["dados.json"]).replace('"valorCentimos": 1240', '"valorCentimos": 1')); }).then((z) => falha(z, /impressão digital/)));
  it("fatura em falta", () => mexer((f) => { delete f[`faturas/${F2}.pdf`]; }).then((z) => falha(z, /falta o ficheiro .*fatura café\.pdf/)));
  it("fatura danificada", () => mexer((f) => { f[`faturas/${F1}.jpg`] = foto.slice(0, 100); }).then((z) => falha(z, /IMG_2041\.jpg chegou danificada/)));
  it("versão mais recente do formato", () =>
    mexer((f) => { f["manifesto.json"] = strToU8(strFromU8(f["manifesto.json"]).replace('"versao": 1', '"versao": 2')); }).then((z) => falha(z, /versão mais recente/)));
  it("valores inválidos são detetados mesmo com impressão digital certa", async () => {
    const z = await mexer(() => {});
    const f = unzipSync(z);
    const dados = JSON.parse(strFromU8(f["dados.json"]));
    dados.movimentos[0].valorCentimos = 12.4; // euros em vez de cêntimos
    dados.movimentos[1].data = "2026-02-30";
    f["dados.json"] = strToU8(JSON.stringify(dados));
    const man = JSON.parse(strFromU8(f["manifesto.json"]));
    man.dadosSha256 = await sha256Hex(f["dados.json"]);
    f["manifesto.json"] = strToU8(JSON.stringify(man));
    await falha(zipSync(f), /valorCentimos.*data inválida|data inválida.*valorCentimos/s);
  });
  it("exportar recusa fatura alterada depois de guardada", async () => {
    const p = await pedido();
    p.ficheiros.set(F1, foto.slice(1));
    await expect(criarExportacao(p)).rejects.toThrow(/mudou/);
  });
});

describe("resumo antes de importar", () => {
  it("conta novos, alterados, apagados e iguais", () => {
    const antes = [mov(1), mov(2), mov(3)];
    const depois = [mov(1), mov(2, { valorCentimos: 500, alteradoEm: "2026-12-02T10:00:00.000Z" }), mov(4)];
    expect(compararMovimentos(antes, depois)).toEqual({ total: 3, novos: 1, alterados: 1, apagados: 1, iguais: 1 });
    expect(compararMovimentos(null, depois).novos).toBe(3);
  });
});

describe("categorias", () => {
  it("lista de base com códigos únicos e emoji", () => {
    const codigos = CATEGORIAS_BASE.map((c) => c.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
    expect(CATEGORIAS_BASE.find((c) => c.codigo === "supermercado")).toMatchObject({ grupo: "alimentacao", emoji: "🛒", tipo: "despesa" });
  });
  it("a mesma categoria criada nos dois telemóveis junta-se", () => {
    expect(codigoPessoal("Ginásio & Padel")).toBe("pessoal-ginasio-padel");
    const a = [{ codigo: codigoPessoal("Ginásio"), nome: "Ginásio", tipo: "despesa" as const, emoji: "🏋️", grupo: "pessoal", grupoNome: "Outras" }];
    const b = [{ ...a[0], nome: "ginásio", emoji: "💪" }];
    expect(juntarCategorias(a, b).filter((c) => c.pessoal)).toHaveLength(1);
  });
});
