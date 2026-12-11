/**
 * Teste de ponta a ponta: dois telemóveis (Android simulado) registam movimentos e exportam;
 * o PC importa os dois ficheiros, mostra separadores por pessoa + Juntos, orçamentos e objetivos.
 *
 * Uso: pnpm build && pnpm e2e   (arranca o "vite preview" sozinho; SCREENSHOTS=pasta para guardar imagens)
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import QRCode from "qrcode";
import { chromium, devices, type Browser, type Page } from "playwright";

const PORTA = 4179;
const URL_BASE = `http://127.0.0.1:${PORTA}`;
const TMP = mkdtempSync(join(tmpdir(), "fc-e2e-"));
const FOTOS = process.env.SCREENSHOTS;

let ok = 0;
const falhas: string[] = [];
function verificar(cond: unknown, nome: string, extra?: unknown) {
  if (cond) { ok++; console.log(`  ✓ ${nome}`); }
  else { falhas.push(nome); console.log(`  ✗ ${nome}`, extra ?? ""); }
}
const foto = async (p: Page, nome: string, inteira = true) => {
  if (!FOTOS) return;
  const css = await p.addStyleTag({ content: "[role=status]{display:none!important}" }); // sem avisos por cima
  await p.screenshot({ path: join(FOTOS, `${nome}.png`), fullPage: inteira });
  await css.evaluate((e) => (e as Element).remove());
};
const errosDe = (p: Page) => { const e: string[] = []; p.on("pageerror", (x) => e.push(x.message)); return e; };

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function telemovel(b: Browser, nome: string) {
  const ctx = await b.newContext({ ...devices["Pixel 7"], locale: "pt-PT", acceptDownloads: true });
  const p = await ctx.newPage();
  const erros = errosDe(p);
  await p.goto(`${URL_BASE}/telemovel/`);
  await p.getByLabel("Como se chama?").fill(nome);
  await p.getByRole("button", { name: "Começar" }).click();
  return { p, erros };
}

async function registar(p: Page, valor: string, loja: string, categoria: string, o: { receita?: boolean; fatura?: boolean; nota?: string } = {}) {
  await p.getByTestId("fab").click();
  if (o.receita) await p.getByRole("radio", { name: "Receita" }).click();
  await p.getByLabel("Valor").fill(valor);
  await p.getByLabel("Loja").fill(loja);
  const botao = p.getByRole("button", { name: categoria, exact: true });
  if (!(await botao.count())) { await p.getByRole("button", { name: /Todas/ }).click(); await p.getByLabel("Procurar categoria").fill(categoria); }
  await p.getByRole("button", { name: categoria, exact: true }).first().click();
  if (o.nota) { await p.getByRole("button", { name: /Adicionar nota/ }).click(); await p.getByLabel("Nota").fill(o.nota); }
  if (o.fatura) await p.getByTestId("anexo").setInputFiles({ name: `fatura-${loja}.png`, mimeType: "image/png", buffer: PNG });
  await p.getByRole("dialog").getByRole("button", { name: "Guardar", exact: true }).click();
  await p.getByRole("dialog", { name: "Novo movimento" }).waitFor({ state: "detached" });
  // Registar o ordenado abre a festa do Payday: fecha-se com um toque
  if (o.receita && categoria === "Salário") { const f = p.getByTestId("festa-payday"); await f.waitFor({ timeout: 3000 }); await f.click(); await f.waitFor({ state: "detached" }); }
}

async function exportar(p: Page, ficheiro: string, todas = false) {
  await p.getByRole("button", { name: "Exportar", exact: true }).click();
  if (todas) await p.getByLabel(/Incluir todas as faturas/).check();
  const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /Guardar no telemóvel/ }).click()]);
  const destino = join(TMP, ficheiro);
  await d.saveAs(destino);
  await p.getByRole("button", { name: "Início" }).click();
  return destino;
}

async function confirmarImportacao(p: Page) {
  const c = p.getByTestId("confirmar-importacao");
  await c.waitFor();
  const texto = (await c.textContent()) ?? "";
  await p.getByRole("button", { name: /^(Adicionar|Atualizar)$/ }).click();
  await c.waitFor({ state: "detached" });
  return texto;
}

async function main() {
  const servidor = spawn("npx", ["vite", "preview", "--port", String(PORTA), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(URL_BASE)).ok) break; } catch { /* ainda a arrancar */ } await new Promise((r) => setTimeout(r, 200)); }
    const b = await chromium.launch();

    console.log("Telemóvel 1 (Tomás)");
    const t1 = await telemovel(b, "Tomás");
    await registar(t1.p, "12,40", "Pingo Doce", "Supermercado", { fatura: true, nota: 'Jantar; "especial"\ncom amigos 🎉' });
    await registar(t1.p, "60", "Galp", "Combustível");
    await registar(t1.p, "1500", "Empresa", "Salário", { receita: true });
    verificar((await t1.p.getByTestId("gasto-mes").textContent())?.includes("72,40"), "total do mês no telemóvel = 72,40 €");
    verificar(await t1.p.getByText(/Ainda não exportou/).count(), "lembrete para exportar");
    await foto(t1.p, "telemovel-inicio");
    // Sem rede: a app abre a partir da cache do service worker e os dados continuam lá
    await t1.p.evaluate(() => navigator.serviceWorker.ready);
    await t1.p.context().setOffline(true);
    await t1.p.reload();
    verificar(await t1.p.getByTestId("gasto-mes").waitFor({ timeout: 5000 }).then(async () => (await t1.p.getByTestId("gasto-mes").textContent())?.includes("72,40"), () => false), "abre sem internet com os dados");
    await t1.p.context().setOffline(false);
    const zip1 = await exportar(t1.p, "tomas.zip");
    verificar(!(await t1.p.getByText(/Ainda não exportou/).count()), "lembrete desaparece depois de exportar");

    // O zip segue o formato documentado
    const conteudo = unzipSync(new Uint8Array(readFileSync(zip1)));
    verificar(["manifesto.json", "dados.json", "movimentos.csv"].every((f) => f in conteudo) && Object.keys(conteudo).some((f) => f.startsWith("faturas/")), "zip tem manifesto, dados, csv e faturas/");

    console.log("Telemóvel 2 (Filipa)");
    const t2 = await telemovel(b, "Filipa");
    await registar(t2.p, "30", "Continente", "Supermercado");
    await registar(t2.p, "8,50", "Padaria Lisboa", "Restaurantes");
    await registar(t2.p, "900", "Empresa", "Salário", { receita: true });
    const zip2 = await exportar(t2.p, "filipa.zip");

    console.log("PC");
    const pc = await (await b.newContext({ viewport: { width: 1400, height: 900 }, locale: "pt-PT", acceptDownloads: true })).newPage();
    const errosPC = errosDe(pc);
    await pc.goto(`${URL_BASE}/pc/`);
    verificar(await pc.getByText("Arraste o ficheiro para aqui").waitFor().then(() => true, () => false), "PC vazio mostra instruções");
    await pc.getByTestId("importar-ficheiro").setInputFiles([zip1, zip2]);
    const c1 = await confirmarImportacao(pc);
    verificar(c1.includes("primeira vez") && c1.includes("Tomás"), "confirmação diz que é uma pessoa nova", c1);
    await confirmarImportacao(pc);
    await pc.getByRole("tab", { name: "Juntos" }).waitFor();
    verificar((await pc.getByRole("tab").allTextContents()).join("|") === "Tomás|Filipa|Juntos", "separadores Tomás, Filipa e Juntos", await pc.getByRole("tab").allTextContents());
    verificar((await pc.getByTestId("kpi-gasto").textContent())?.startsWith("110,90"), "Juntos: gasto = 110,90 €", await pc.getByTestId("kpi-gasto").textContent());
    verificar((await pc.getByTestId("kpi-recebido").textContent()) === "2400,00 €" || (await pc.getByTestId("kpi-recebido").textContent())?.replace(/\s/g, "") === "2400,00€", "Juntos: recebido = 2400 €", await pc.getByTestId("kpi-recebido").textContent());
    await foto(pc, "pc-resumo-juntos");
    await pc.getByRole("tab", { name: "Filipa" }).click();
    verificar((await pc.getByTestId("kpi-gasto").textContent())?.startsWith("38,50"), "Filipa: gasto = 38,50 €");

    // Movimentos
    await pc.getByRole("tab", { name: "Juntos" }).click();
    await pc.getByRole("button", { name: "Movimentos" }).click();
    verificar((await pc.getByTestId("linha-movimento").count()) === 6, "6 movimentos no Juntos");
    await pc.getByLabel("Procurar").fill("especial");
    verificar((await pc.getByTestId("linha-movimento").count()) === 1, "pesquisa pela nota com aspas e emoji");
    await pc.getByLabel("Ver fatura").click();
    await pc.getByRole("img", { name: /fatura-Pingo Doce/ }).waitFor();
    verificar(true, "fatura abre no PC");
    await pc.keyboard.press("Escape");
    await pc.getByLabel("Procurar").fill("");

    // Orçamento (Juntos)
    await pc.getByRole("button", { name: "Orçamentos" }).click();
    await pc.getByLabel("Categoria a adicionar").selectOption("supermercado");
    await pc.getByRole("button", { name: "Adicionar", exact: true }).click();
    await pc.getByLabel("Previsto para Supermercado").fill("40");
    await pc.getByLabel("Previsto para Supermercado").press("Enter");
    await pc.waitForTimeout(200);
    const linhaOrc = (await pc.getByTestId("linha-orcamento").first().textContent()) ?? "";
    verificar(linhaOrc.includes("Ultrapassado") || linhaOrc.includes("✕"), "orçamento de 40 € com 42,40 € gastos aparece ultrapassado", linhaOrc);
    await foto(pc, "pc-orcamentos");

    // Objetivo
    await pc.getByRole("button", { name: "Objetivos" }).click();
    await pc.getByRole("button", { name: "Novo objetivo" }).click();
    await pc.getByLabel("Nome").fill("Férias");
    await pc.getByLabel("Valor alvo").fill("2000");
    await pc.getByLabel("Valor inicial").fill("150");
    await pc.getByRole("button", { name: "Guardar" }).click();
    await pc.getByLabel("Valor para Férias").fill("100");
    await pc.getByRole("button", { name: "Juntar" }).click();
    await pc.waitForTimeout(200);
    verificar((await pc.getByTestId("objetivo-atual").textContent())?.startsWith("250,00"), "objetivo com 250 € juntos", await pc.getByTestId("objetivo-atual").textContent());
    await foto(pc, "pc-objetivos");


    // Indicadores (Juntos: 4 despesas, 110,90 €)
    console.log("PC: indicadores, calendário, simulador");
    const secao = (n: string) => pc.getByRole("button", { name: n, exact: true }).first().click();
    await secao("Indicadores");
    verificar((await pc.getByTestId("pc-kpi-compras").textContent())?.includes("4"), "indicadores: 4 compras", await pc.getByTestId("pc-kpi-compras").textContent());
    verificar((await pc.getByTestId("pc-kpi-essenciais").textContent())?.includes("92%"), "essenciais = 92% (supermercado + combustível)", await pc.getByTestId("pc-kpi-essenciais").textContent());
    verificar(await pc.getByTestId("pc-kpi-pago").count(), "Juntos mostra quem pagou");
    await foto(pc, "pc-indicadores");
    await pc.getByRole("button", { name: "Essenciais e supérfluas" }).click();
    await pc.getByRole("radiogroup", { name: "Classe de Supermercado" }).getByRole("radio", { name: "Supérflua" }).click();
    await pc.keyboard.press("Escape");
    await pc.waitForTimeout(300);
    verificar((await pc.getByTestId("pc-kpi-essenciais").textContent())?.includes("54%"), "mudar a classe do supermercado muda os essenciais para 54%", await pc.getByTestId("pc-kpi-essenciais").textContent());
    await pc.getByRole("radio", { name: "12 meses" }).click();
    verificar((await pc.getByTestId("pc-kpi-compras").textContent())?.includes("4"), "período de 12 meses");
    // Calendário: o dia de hoje tem 110,90 € e abre os movimentos desse dia
    await secao("Calendário");
    const hojePc = await pc.evaluate(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
    verificar((await pc.locator(`[data-dia="${hojePc}"]`).getAttribute("data-total")) === "11090", "calendário: hoje = 110,90 €");
    await foto(pc, "pc-calendario");
    await pc.locator(`[data-dia="${hojePc}"]`).click();
    await pc.getByTestId("filtro-dia").waitFor();
    verificar((await pc.getByTestId("linha-movimento").count()) === 6, "clicar no dia mostra os 6 movimentos de hoje");
    // Simulador: regras editáveis e guardadas
    await secao("Simulador");
    await pc.getByRole("button", { name: "50 / 30 / 20" }).click();
    verificar((await pc.getByTestId("balde").count()) === 3 && (await pc.getByTestId("soma-regras").textContent())?.includes("100%"), "predefinição 50/30/20 com 3 baldes");
    await pc.getByLabel("Desejos (%)").fill("20");
    verificar((await pc.getByTestId("soma-regras").textContent())?.includes("90%"), "aviso quando as regras não somam 100%");
    await pc.getByLabel("Poupança (%)").fill("30");
    await pc.waitForTimeout(800);
    await pc.reload();
    await pc.getByLabel("Poupança (%)").waitFor();
    verificar((await pc.getByLabel("Poupança (%)").inputValue()) === "30", "regras do simulador ficam guardadas");
    verificar((await pc.getByTestId("tabela-previsao").locator("tbody tr").count()) >= 5, "previsões a 1, 2, 3, 5 e 10 anos");
    await foto(pc, "pc-simulador");

    // Reimportar depois de apagar um movimento no telemóvel
    console.log("Reimportação");
    await t2.p.getByTestId("movimento").filter({ hasText: "Padaria" }).click();
    await t2.p.getByLabel("Apagar movimento").click();
    await t2.p.waitForTimeout(300);
    const zip2b = await exportar(t2.p, "filipa-2.zip");
    await pc.getByTestId("importar-ficheiro").setInputFiles(zip2b);
    const c3 = await confirmarImportacao(pc);
    verificar(/Apagados\s*$|1Apagados/.test(c3.replace(/\s+/g, "")) || c3.includes("foi apagado"), "confirmação mostra 1 apagado", c3);
    await pc.getByRole("button", { name: "Resumo" }).click();
    await pc.getByRole("tab", { name: "Juntos" }).click();
    verificar((await pc.getByTestId("kpi-gasto").textContent())?.startsWith("102,40"), "Juntos atualizado: 102,40 €", await pc.getByTestId("kpi-gasto").textContent());
    await pc.getByRole("button", { name: "Objetivos" }).click();
    verificar((await pc.getByTestId("objetivo").count()) === 1, "objetivo mantém-se depois de reimportar");

    // Ficheiros inválidos não alteram nada
    console.log("Ficheiros inválidos");
    await pc.getByTestId("importar-ficheiro").setInputFiles({ name: "mau.zip", mimeType: "application/zip", buffer: Buffer.from("isto não é um zip") });
    await pc.getByRole("alert").waitFor();
    verificar((await pc.getByRole("alert").textContent())?.includes("Nada foi alterado"), "zip inválido é rejeitado");
    await pc.getByRole("button", { name: "Fechar", exact: true }).last().click();
    const adulterado = unzipSync(new Uint8Array(readFileSync(zip1)));
    adulterado["dados.json"] = strToU8(new TextDecoder().decode(adulterado["dados.json"]).replace("1240", "9999"));
    const zipMau = join(TMP, "adulterado.zip");
    writeFileSync(zipMau, zipSync(adulterado));
    await pc.getByTestId("importar-ficheiro").setInputFiles(zipMau);
    await pc.getByRole("alert").waitFor();
    verificar((await pc.getByRole("alert").textContent())?.match(/danificado|impressão digital/i), "dados.json alterado é rejeitado", await pc.getByRole("alert").textContent());
    await pc.getByRole("button", { name: "Fechar", exact: true }).last().click();

    // Pasta descomprimida (como o Windows a deixa: com uma pasta à volta)
    console.log("Pasta descomprimida");
    const pasta = unzipSync(new Uint8Array(readFileSync(zip1)));
    const dirReal = join(TMP, "financas-tomas");
    for (const [caminho, bytes] of Object.entries(pasta)) {
      const destino = join(dirReal, caminho);
      mkdirSync(join(destino, ".."), { recursive: true });
      writeFileSync(destino, bytes);
    }
    await pc.getByTestId("importar-pasta").setInputFiles(dirReal);
    const c4 = await confirmarImportacao(pc);
    verificar(c4.includes("Tomás") || c4.includes("Atualizar"), "importa a pasta descomprimida", c4);

    // Cópia de segurança do PC
    console.log("Cópia de segurança");
    await pc.getByRole("button", { name: "Definições" }).click();
    const [bk] = await Promise.all([pc.waitForEvent("download"), pc.getByRole("button", { name: /Criar cópia/ }).click()]);
    const ficheiroBk = join(TMP, "backup.zip");
    await bk.saveAs(ficheiroBk);
    await pc.getByLabel("Confirmação").fill("APAGAR");
    await pc.getByRole("button", { name: "Apagar tudo" }).click();
    await pc.getByText("Arraste o ficheiro para aqui").waitFor();
    verificar(true, "apagar tudo volta ao início");

    // Restaurar a cópia num "PC novo"
    const pc2 = await (await b.newContext({ viewport: { width: 1400, height: 900 }, locale: "pt-PT" })).newPage();
    await pc2.goto(`${URL_BASE}/pc/#/x/definicoes`);
    // Sem pessoas não há Definições: importa-se a Filipa primeiro e depois restaura-se tudo
    await pc2.getByTestId("importar-ficheiro").setInputFiles(zip2b);
    await confirmarImportacao(pc2);
    await pc2.getByRole("button", { name: "Definições" }).click();
    pc2.once("dialog", (d) => void d.accept());
    await pc2.getByTestId("restaurar-backup").setInputFiles(ficheiroBk);
    await pc2.getByRole("tab", { name: "Juntos" }).waitFor();
    await pc2.getByRole("button", { name: "Objetivos" }).click();
    verificar((await pc2.getByTestId("objetivo").count()) === 1, "cópia restaura objetivos e as duas pessoas");
    await pc2.getByRole("button", { name: "Simulador", exact: true }).click();
    verificar((await pc2.getByLabel("Poupança (%)").inputValue()) === "30", "cópia restaura as regras do simulador");

    // Wrapped: no último dia do mês abre o do mês (o relógio do browser é adiantado)
    console.log("Wrapped");
    const agora = new Date();
    const pc3 = await (await b.newContext({ viewport: { width: 1400, height: 900 }, locale: "pt-PT" })).newPage();
    const errosPC3 = errosDe(pc3);
    await pc3.clock.install({ time: new Date(agora.getFullYear(), agora.getMonth() + 1, 0, 12) });
    await pc3.clock.resume();
    await pc3.goto(`${URL_BASE}/pc/`);
    await pc3.getByTestId("importar-ficheiro").setInputFiles([zip1, zip2b]);
    await confirmarImportacao(pc3);
    await confirmarImportacao(pc3);
    await pc3.getByTestId("aviso-wrapped").waitFor();
    verificar(true, "aviso do Wrapped no último dia do mês");
    await pc3.getByRole("button", { name: "Ver agora" }).click();
    await pc3.getByTestId("slide-intro").waitFor();
    await pc3.keyboard.press("ArrowRight");
    await pc3.getByTestId("slide-total").waitFor();
    await pc3.waitForFunction(() => document.querySelector('[data-testid="wrapped-total"]')?.textContent?.replace(/\s/g, "") === "102,40€", null, { timeout: 5000 }).catch(() => {});
    verificar((await pc3.getByTestId("wrapped-total").textContent())?.replace(/\s/g, "") === "102,40€", "Wrapped conta o total do mês (102,40 €)", await pc3.getByTestId("wrapped-total").textContent());
    await foto(pc3, "pc-wrapped", false);
    for (let i = 0; i < 12 && !(await pc3.getByTestId("slide-fim").count()); i++) await pc3.keyboard.press("ArrowRight");
    verificar(await pc3.getByTestId("slide-fim").count(), "Wrapped chega ao resumo final");
    await pc3.keyboard.press("Escape");
    await pc3.getByTestId("wrapped").waitFor({ state: "detached" });
    verificar(!(await pc3.getByTestId("aviso-wrapped").count()), "depois de visto, o aviso desaparece");
    verificar(errosPC3.length === 0, "Wrapped sem erros de JavaScript", errosPC3);

    console.log("Novidades do telemóvel");
    const t3 = await telemovel(b, "Rita");
    // Dias seguidos: "Hoje não gastei nada" conta como dia registado
    await t3.p.getByRole("button", { name: /Hoje não gastei nada/ }).click();
    verificar((await t3.p.getByTestId("dias-seguidos").textContent()) === "1", "hoje sem gastos conta 1 dia seguido");
    // Ordenado → festa do Payday (verificada dentro de registar)
    await registar(t3.p, "1200", "Empresa", "Salário", { receita: true });
    verificar(true, "registar o ordenado abre a festa do Payday");
    // Despesa fixa: aparece no dia e regista com um toque
    await t3.p.getByRole("button", { name: "Mais" }).click();
    await t3.p.getByRole("button", { name: "Nova", exact: true }).click();
    await t3.p.getByLabel("Valor").fill("750");
    await t3.p.getByLabel("Loja").fill("Senhorio");
    await t3.p.getByRole("button", { name: /Todas/ }).click(); await t3.p.getByLabel("Procurar categoria").fill("Renda");
    await t3.p.getByRole("button", { name: "Renda", exact: true }).click();
    await t3.p.getByLabel("Dia do mês").fill("1");
    await t3.p.getByRole("dialog").getByRole("button", { name: "Guardar", exact: true }).click();
    await t3.p.getByRole("dialog").waitFor({ state: "detached" });
    verificar((await t3.p.getByTestId("fixa").count()) === 1, "fixa aparece em Mais");
    await t3.p.getByRole("button", { name: "Início" }).click();
    await t3.p.getByTestId("fixa-pendente").getByRole("button", { name: "Registar" }).click();
    await t3.p.getByTestId("fixa-pendente").waitFor({ state: "detached" });
    verificar((await t3.p.getByTestId("gasto-mes").textContent())?.includes("750,00"), "fixa registada com um toque (750 €)");
    verificar(await t3.p.getByTestId("kpi-previsao").count(), "indicadores do mês no início");
    // QR da fatura lido de uma fotografia
    const qr = await QRCode.toBuffer("A:500000000*B:999999990*C:PT*D:FS*E:N*F:20261201*G:FS 1/1*H:ABCD-1*I1:PT*N:2.32*O:12.40*Q:ab*R:1", { width: 400, margin: 4 });
    await t3.p.getByTestId("fab").click();
    await t3.p.getByTestId("anexo").setInputFiles({ name: "talao.png", mimeType: "image/png", buffer: qr });
    await t3.p.waitForFunction(() => (document.querySelector('[aria-label="Valor"]') as HTMLInputElement)?.value === "12,40", null, { timeout: 5000 }).catch(() => {});
    verificar((await t3.p.getByLabel("Valor").inputValue()) === "12,40", "QR da fotografia preenche o valor");
    await t3.p.getByLabel("Loja").fill("Mercearia do Bairro");
    await t3.p.getByRole("button", { name: "Supermercado", exact: true }).click();
    await t3.p.getByRole("dialog").getByRole("button", { name: "Guardar", exact: true }).click();
    await t3.p.getByRole("dialog", { name: "Novo movimento" }).waitFor({ state: "detached" });
    await t3.p.getByTestId("fab").click();
    await t3.p.getByTestId("anexo").setInputFiles({ name: "talao2.png", mimeType: "image/png", buffer: qr });
    await t3.p.waitForFunction(() => (document.querySelector('[aria-label="Loja"]') as HTMLInputElement)?.value === "Mercearia do Bairro", null, { timeout: 5000 }).catch(() => {});
    verificar((await t3.p.getByLabel("Loja").inputValue()) === "Mercearia do Bairro", "da 2.ª vez a loja vem do NIF aprendido");
    // Valor com 2 casas: enquanto se escreve aparece o ",00" a cinzento; ao sair fica escrito
    await t3.p.getByLabel("Valor").fill("12");
    verificar((await t3.p.getByTestId("resto-valor").first().textContent()) === ",00", "ao escrever 12 aparece ,00 a cinzento");
    await t3.p.getByLabel("Loja").focus();
    verificar((await t3.p.getByLabel("Valor").inputValue()) === "12,00", "ao sair do campo fica 12,00");
    await t3.p.getByRole("button", { name: "Fechar" }).click();
    const zip3 = unzipSync(new Uint8Array(readFileSync(await exportar(t3.p, "rita.zip"))));
    const dados3 = JSON.parse(strFromU8(zip3["dados.json"]));
    verificar(dados3.recorrentes?.length === 1 && dados3.diasSemGastos?.length === 1, "zip leva a fixa e o dia sem gastos");
    // O PC guarda as fixas: a renda conta como despesa fixa nos indicadores
    await pc2.getByTestId("importar-ficheiro").setInputFiles(join(TMP, "rita.zip"));
    await confirmarImportacao(pc2);
    await pc2.getByRole("tab", { name: "Rita" }).click();
    await pc2.getByRole("button", { name: "Indicadores", exact: true }).click();
    verificar((await pc2.getByTestId("pc-kpi-fixas").textContent())?.includes("98%"), "PC: 98% do gasto da Rita em fixas (renda)", await pc2.getByTestId("pc-kpi-fixas").textContent());

    // Restaurar no telemóvel novo a partir do ficheiro exportado
    console.log("Telemóvel novo");
    const novo = await (await b.newContext({ ...devices["Pixel 7"], locale: "pt-PT" })).newPage();
    await novo.goto(`${URL_BASE}/telemovel/`);
    await novo.getByRole("button", { name: /Restaurar de um ficheiro$/ }).click();
    await novo.getByTestId("restaurar").setInputFiles(zip1);
    await novo.getByRole("button", { name: "Restaurar", exact: true }).click();
    await novo.getByTestId("movimento").first().waitFor();
    verificar((await novo.getByTestId("movimento").count()) === 3, "telemóvel novo recupera os 3 movimentos");

    if (FOTOS) {
      await t1.p.getByRole("button", { name: "Exportar", exact: true }).click();
      await foto(t1.p, "telemovel-exportar", false);
      await t1.p.getByTestId("fab").click();
      await t1.p.getByLabel("Valor").fill("23,90");
      await t1.p.getByLabel("Loja").fill("Lidl");
      await t1.p.waitForTimeout(400);
      await foto(t1.p, "telemovel-novo", false);
    }

    verificar(t1.erros.length + t2.erros.length + t3.erros.length + errosPC.length === 0, "sem erros de JavaScript", [...t1.erros, ...t2.erros, ...t3.erros, ...errosPC]);
    await b.close();
  } finally {
    servidor.kill();
  }
  console.log(`\n${ok} verificações passaram, ${falhas.length} falharam${falhas.length ? `:\n - ${falhas.join("\n - ")}` : ""}`);
  process.exit(falhas.length ? 1 : 0);
}

void main().catch((e) => { console.error(e); process.exit(1); });
