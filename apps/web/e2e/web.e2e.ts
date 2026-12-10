/**
 * E2E da app (PWA) contra a API real, num telemóvel Android emulado (Playwright, Chromium, Pixel 7).
 * Requer: API (com MAIL_OUTBOX_DIR partilhado e, idealmente, ACCESS_TOKEN_TTL curto p/ exercitar a renovação no middleware)
 * e o Next a correr em WEB_URL.
 *   WEB_URL=http://localhost:3100 MAIL_OUTBOX_DIR=... npx tsx e2e/web.e2e.ts
 */
import { chromium, devices, type Page } from "playwright";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { authenticator } from "otplib";

const WEB = process.env.WEB_URL ?? "http://localhost:3100";
const OUTBOX = process.env.MAIL_OUTBOX_DIR!;
const run = Date.now().toString(36);
const A = { name: "Tomás", email: `web-a-${run}@example.pt`, password: "Password!123" };
const B = { name: "Inês", email: `web-b-${run}@example.pt`, password: "Password!456" };

let failures = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  console.log(`${ok ? "✅" : "❌"} ${name}`, ok ? "" : String(extra ?? "").slice(0, 300));
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const totp = (secret: string, step = 0) => authenticator.clone({ epoch: Date.now() + step * 30_000 }).generate(secret);

function lastMailToken(to: string, path: "recuperar" | "convite") {
  for (const f of readdirSync(OUTBOX).sort().reverse()) {
    const m = JSON.parse(readFileSync(join(OUTBOX, f), "utf8"));
    if (m.to === to) return m.text.match(new RegExp(`/${path}/([\\w-]+)`))?.[1] as string | undefined;
  }
}

async function login(page: Page, u: { email: string; password: string }, code?: () => string) {
  await page.goto(`${WEB}/login`);
  await page.fill('input[name="email"]', u.email);
  await page.fill('input[name="password"]', u.password);
  await page.click('button:has-text("Entrar")');
  if (code) {
    await page.waitForSelector('input[name="code"]');
    await page.fill('input[name="code"]', code());
    await page.click('button:has-text("Verificar")');
  }
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15_000 });
}

const FIX = resolve(__dirname, "../../api/test/fixtures");
const main$ = (p: Page) => p.locator("main");
const sheet = (p: Page) => p.locator('[role="dialog"]');
const toast = (p: Page, text: string) => p.waitForSelector(`[role="status"]:has-text("${text}")`, { timeout: 10_000 }).then(() => true).catch(() => false);
const logout = async (p: Page) => {
  await p.goto(`${WEB}/definicoes`);
  await main$(p).locator('button:has-text("Terminar sessão")').click();
  await p.waitForURL(/\/login/);
};
const rows = (p: Page) => p.locator('[data-testid="tx-row"]');

let current: Page | undefined;

async function main() {
  const browser = await chromium.launch({ args: ["--no-proxy-server"] });
  const phone = { ...devices["Pixel 7"], deviceScaleFactor: 1 };
  const ctxA = await browser.newContext(phone);
  const page = await ctxA.newPage();
  current = page;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // ---------------------------------------------------------------- acesso
  await page.goto(`${WEB}/movimentos`);
  check("rota privada sem sessão → /login", new URL(page.url()).pathname === "/login", page.url());

  // ---------------------------------------------------------------- PWA
  const manifest = await (await page.request.get(`${WEB}/manifest.webmanifest`)).json();
  check("manifest instalável (standalone + ícones 192/512 + maskable)", manifest.display === "standalone" && manifest.icons.some((i: any) => i.sizes === "512x512" && i.purpose === "maskable") && manifest.icons.some((i: any) => i.sizes === "192x192"));
  const sw = await page.request.get(`${WEB}/sw.js`);
  check("service worker servido sem sessão e sem cache", sw.ok() && (await sw.text()).includes("notificationclick") && sw.headers()["cache-control"] === "no-cache");
  check("página offline acessível", (await page.request.get(`${WEB}/offline.html`)).ok());

  // ---------------------------------------------------------------- registo
  await page.goto(`${WEB}/registar`);
  await page.fill('input[name="name"]', A.name);
  await page.fill('input[name="email"]', A.email);
  await page.fill('input[name="password"]', A.password);
  await page.fill('input[name="householdName"]', "Casa E2E");
  await page.click('button:has-text("Criar conta")');
  await page.waitForURL(/\/definicoes/, { timeout: 15_000 });
  check("registo cria conta e entra (→ definições)", await page.isVisible("text=Configurar 2FA"));
  const cookies = await ctxA.cookies();
  check("tokens da API não aparecem em /api/auth/session", !JSON.stringify(await (await page.request.get(`${WEB}/api/auth/session`)).json()).includes("accessToken"));
  check("cookie de sessão é httpOnly", cookies.some((c) => c.name.includes("authjs.session-token") && c.httpOnly));
  check("service worker registado", await page.evaluate(async () => { await navigator.serviceWorker.ready; return !!(await navigator.serviceWorker.getRegistration()); }));

  // ---------------------------------------------------------------- 2FA
  await page.click('button:has-text("Configurar 2FA")');
  const secret = (await page.textContent('[data-testid="mfa-secret"]'))!.trim();
  check("QR code 2FA mostrado", (await page.locator("main svg").count()) > 0 && secret.length >= 16);
  await page.fill('input[name="code"]', totp(secret));
  await page.click('button:has-text("Ativar")');
  await page.waitForSelector('[data-testid="recovery-codes"]');
  const codes = (await page.textContent('[data-testid="recovery-codes"]'))!.trim().split("\n");
  check("2FA ativo + 10 códigos de recuperação", codes.length === 10, codes);

  await page.goto(`${WEB}/definicoes`);
  await page.check('[data-testid="mutual-edit"]');
  await page.click('button:has-text("Guardar")');
  const refused = await page.waitForSelector('form p[role="alert"]', { timeout: 8000 }).then((e) => e.textContent()).catch(() => "sem alerta");
  check("edição mútua sem sessão 2FA → recusado", !!refused?.includes("dois fatores"), refused);

  await logout(page);
  await login(page, A, () => totp(secret, 1));
  check("login com 2FA (passo 2) → Início", new URL(page.url()).pathname === "/");
  await page.goto(`${WEB}/definicoes`);
  check("sessão marcada como verificada com 2FA", await page.isVisible("text=esta sessão foi verificada"));
  await page.check('[data-testid="mutual-edit"]');
  await page.click('button:has-text("Guardar")');
  check("edição mútua ativada com sessão 2FA", !!(await page.waitForSelector("text=Edição mútua ativada", { timeout: 8000 }).catch(() => null)));

  // ---------------------------------------------------------------- registo rápido
  await page.goto(`${WEB}/`);
  await page.click('[data-testid="fab"]');
  const s = sheet(page);
  await s.getByLabel("Valor", { exact: true }).fill("42,50");
  await s.getByLabel("Comerciante").fill("Pingo Doce");
  check("comerciante sugere a categoria (Supermercado)", await s.locator('button[aria-pressed="true"]:has-text("Supermercado")').isVisible() && await s.isVisible("text=sugerida"));
  await s.getByTestId("camera-input").setInputFiles(join(FIX, "talao.jpg"));
  await s.locator('img[alt="Fatura"]').waitFor();
  await s.locator('button[type="submit"]').click();
  check("guardar despesa com fotografia da fatura → aviso", await toast(page, "Despesa de 42,50 € guardada"));
  await page.waitForSelector('[data-testid="tx-row"]:has-text("Pingo Doce")');
  check("Início mostra o gasto do mês e o movimento (com clipe)", (await page.textContent('[data-testid="month-card"]'))!.includes("42,50") && await rows(page).first().locator('[aria-label="Com fatura"]').isVisible());

  // editar tocando na linha
  await rows(page).filter({ hasText: "Pingo Doce" }).click();
  await sheet(page).waitFor();
  check("tocar abre para editar", await page.isVisible('[role="dialog"][aria-label="Editar movimento"]'));
  await sheet(page).getByLabel("Valor", { exact: true }).fill("40,00");
  await sheet(page).locator('button[type="submit"]').click();
  check("editar valor", await toast(page, "40,00 € atualizada"));
  await page.waitForFunction(() => document.querySelector('[data-testid="month-card"]')?.textContent?.includes("40,00"));

  // receita com "Guardar e outra"
  await page.click('[data-testid="fab"]');
  await sheet(page).locator('[role="radio"]:has-text("Receita")').click();
  await sheet(page).getByLabel("Valor", { exact: true }).fill("1500");
  await sheet(page).getByLabel("Comerciante").fill("Salário E2E");
  await sheet(page).locator('[aria-pressed]').first().click();
  await sheet(page).locator('button:has-text("Guardar e outra")').click();
  check("“Guardar e outra” mantém a folha aberta e limpa", (await toast(page, "Receita de 1500,00 € guardada")) && (await sheet(page).getByLabel("Valor", { exact: true }).inputValue()) === "");
  // e anular logo a seguir
  await sheet(page).getByLabel("Valor", { exact: true }).fill("5");
  await sheet(page).getByLabel("Comerciante").fill("Café Anulado");
  await sheet(page).locator('[aria-pressed]').first().click();
  await sheet(page).locator('button[type="submit"]').click();
  await page.waitForSelector('[role="status"]:has-text("5,00 €") button:has-text("Anular")');
  await page.click('[role="status"]:has-text("5,00 €") button:has-text("Anular")');
  check("“Anular” apaga o movimento acabado de criar", await toast(page, "Anulado"));

  // ---------------------------------------------------------------- movimentos
  await page.goto(`${WEB}/movimentos`);
  check("lista agrupada por dia (Hoje) e totais", await page.isVisible("text=Hoje") && (await page.textContent('[data-testid="tx-totals"]'))!.includes("40,00") && !(await page.isVisible("text=Café Anulado")) && await page.isVisible("text=Salário E2E"), await page.textContent("main"));
  await page.getByLabel("Pesquisar").fill("Pingo");
  await page.waitForURL(/q=Pingo/);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="tx-row"]').length === 1);
  check("pesquisa enquanto escreve", (await rows(page).count()) === 1);
  await page.getByLabel("Pesquisar").fill("40");
  await page.waitForURL(/q=40/);
  await page.waitForTimeout(500);
  check("pesquisa pelo valor", (await rows(page).count()) === 1 && await page.isVisible("text=Pingo Doce"));
  await page.goto(`${WEB}/movimentos?tipo=receitas`);
  check("filtro receitas exclui despesas", !(await page.isVisible("text=Pingo Doce")) && await page.isVisible("text=Salário E2E"), await page.textContent("main"));
  await page.goto(`${WEB}/movimentos`);
  await page.click('button[aria-label="Mês anterior"]');
  await page.waitForURL(/mes=/);
  check("navegar para o mês anterior", !(await page.isVisible("text=Pingo Doce")));

  // ---------------------------------------------------------------- orçamentos
  await page.goto(`${WEB}/orcamentos`);
  await page.click('button:has-text("Começar do zero")');
  await sheet(page).getByPlaceholder("Procurar categoria").fill("Supermercado");
  await sheet(page).locator('button:has-text("Supermercado")').first().click();
  await sheet(page).getByLabel("Valor planeado").fill("100");
  await sheet(page).locator('button:has-text("Adicionar")').click();
  await page.waitForSelector('[data-testid="budget-line"]:has-text("Faltam 60,00")');
  check("criar orçamento do mês (Supermercado 100 €; gasto 40 €)", true);
  await page.click('button[aria-label="Alterar planeado de Supermercado"]');
  await page.getByLabel("Planeado para Supermercado").fill("45");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  await page.reload();
  check("alterar o planeado tocando no valor (→ 89% · aviso)", (await page.textContent('[data-testid="budget-line"]'))!.includes("Faltam 5,00") && (await page.textContent('[data-testid="budget-line"]'))!.includes("89%"));
  // nova despesa no supermercado passa os 90% → alerta
  await page.click('[data-testid="fab"]');
  await sheet(page).getByLabel("Valor", { exact: true }).fill("1,20");
  await sheet(page).getByLabel("Comerciante").fill("Continente");
  await sheet(page).locator('button[type="submit"]').click();
  await toast(page, "Despesa de 1,20 € guardada");
  await page.waitForFunction(() => document.querySelector('[data-testid="budget-line"]')?.textContent?.includes("Faltam 3,80"));
  check("orçamento atualiza logo após registar (Faltam 3,80 €)", true);
  await page.click('button[aria-label="Mês seguinte"]');
  await page.waitForSelector("text=Copiar o de");
  await page.click("text=Copiar o de");
  await page.waitForSelector('[data-testid="budget-line"]');
  check("copiar o orçamento para o mês seguinte", (await page.textContent('[data-testid="budget-line"]'))!.includes("Supermercado"));

  // ---------------------------------------------------------------- objetivos
  await page.goto(`${WEB}/objetivos`);
  await page.click('button:has-text("Novo objetivo")');
  await sheet(page).locator('[role="radio"]:has-text("✈️")').click();
  await sheet(page).getByLabel("Nome").fill("Férias E2E");
  await sheet(page).getByPlaceholder("2 000").fill("300");
  await sheet(page).locator('button:has-text("Criar objetivo")').click();
  await page.waitForSelector('[data-testid="goal-card"]:has-text("Férias E2E")');
  check("criar objetivo", true);
  await page.click('button[aria-label="Juntar 100 euros a Férias E2E"]');
  check("juntar 100 € (otimista + aviso)", (await toast(page, "+100,00 € para Férias E2E")) && (await page.textContent('[data-testid="goal-card"]'))!.includes("100,00"));
  await page.click('[role="status"] button:has-text("Anular")');
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForSelector('[data-testid="goal-card"]');
  check("anular contribuição", /^✈️Férias E2EDos dois0,00/.test((await page.textContent('[data-testid="goal-card"]'))!) && !(await page.textContent('[data-testid="goal-card"]'))!.includes("100,00"), await page.textContent('[data-testid="goal-card"]'));
  await page.click('[data-testid="goal-card"] button:has-text("+ outro")');
  await page.getByLabel("Valor a juntar").fill("300");
  await page.click('[data-testid="goal-card"] button:has-text("OK")');
  check("atingir o objetivo → celebração", !!(await page.waitForSelector("text=Objetivo atingido", { timeout: 8000 }).catch(() => null)));

  // ---------------------------------------------------------------- faturas
  await page.goto(`${WEB}/documentos`);
  check("a fotografia do registo rápido está no arquivo", (await page.locator('[data-testid="doc-card"]').count()) === 1 && await page.isVisible('[data-testid="doc-card"]:has-text("Pingo Doce")'));
  await page.getByTestId("doc-file-input").setInputFiles(join(FIX, "fatura-luz.pdf"));
  await sheet(page).getByLabel("Loja").fill("EDP Comercial");
  await sheet(page).getByLabel("Total").fill("61,30");
  await sheet(page).locator('button:has-text("Fatura")').first().click();
  await sheet(page).locator('button:has-text("Guardar")').click();
  check("carregar PDF (fatura da luz)", await toast(page, "Fatura guardada"));
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="doc-card"]').length === 2);
  await page.getByLabel("Pesquisar faturas").fill("EDP");
  await page.waitForURL(/q=EDP/);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="doc-card"]').length === 1);
  await page.click('[data-testid="doc-card"]');
  const href = await sheet(page).locator('a:has-text("Abrir")').getAttribute("href");
  const file = await page.request.get(`${WEB}${href}`);
  check("abrir PDF guardado (pela Web, com sessão)", file.ok() && file.headers()["content-type"] === "application/pdf" && (await file.body()).subarray(0, 4).toString() === "%PDF");
  const anon = await (await browser.newContext()).request.get(`${WEB}${href}`, { maxRedirects: 0 });
  check("ficheiro sem sessão → não acessível", anon.status() !== 200 || !(await anon.text()).startsWith("%PDF"));
  page.once("dialog", (d) => d.accept());
  await sheet(page).locator('button[aria-label="Apagar fatura"]').click();
  check("apagar fatura", await toast(page, "Fatura apagada"));

  // ---------------------------------------------------------------- renovação de token no middleware
  await sleep(7000);
  await page.goto(`${WEB}/movimentos`);
  check("após expirar o access token, a navegação continua autenticada", new URL(page.url()).pathname === "/movimentos" && (await page.isVisible("text=Pingo Doce")));
  await Promise.all(["/", "/orcamentos", "/objetivos", "/documentos"].map((p) => ctxA.newPage().then(async (pg) => { await pg.goto(`${WEB}${p}`); await pg.close(); })));
  await page.goto(`${WEB}/definicoes`);
  check("pedidos paralelos com renovação não terminam a sessão", new URL(page.url()).pathname === "/definicoes");
  check("alerta de orçamento (≥80%) aparece nas definições", await page.isVisible('#alertas :text("Supermercado")'));

  // ---------------------------------------------------------------- convite
  await page.fill('input[name="email"]', B.email);
  await page.click('button:has-text("Convidar")');
  await page.waitForSelector("text=Convite enviado.");
  const invite = lastMailToken(B.email, "convite");
  check("email de convite enviado", !!invite);

  const ctxB = await browser.newContext(phone);
  const pb = await ctxB.newPage();
  pb.on("pageerror", (e) => errors.push(e.message));
  await pb.goto(`${WEB}/convite/${invite}`);
  await pb.fill('input[name="name"]', B.name);
  await pb.fill('input[name="email"]', B.email);
  await pb.fill('input[name="password"]', B.password);
  await pb.click('button:has-text("Criar conta")');
  await pb.waitForURL((u) => u.pathname === "/", { timeout: 15_000 });
  check("parceira aceita convite e entra", new URL(pb.url()).pathname === "/");
  check("parceira vê o movimento do Tomás", await pb.isVisible('[data-testid="tx-row"]:has-text("Pingo Doce")'));
  await rows(pb).filter({ hasText: "Pingo Doce" }).click();
  check("edição mútua ligada → editável", await sheet(pb).getByLabel("Valor", { exact: true }).isEnabled());

  await page.goto(`${WEB}/definicoes`);
  await page.uncheck('[data-testid="mutual-edit"]');
  await page.click('button:has-text("Guardar")');
  await page.waitForSelector("text=Edição mútua desativada");
  await pb.goto(`${WEB}/`);
  await rows(pb).filter({ hasText: "Pingo Doce" }).click();
  check("sem edição mútua → só leitura", (await sheet(pb).isVisible()) && await pb.isVisible("text=só leitura") && !(await sheet(pb).getByLabel("Valor", { exact: true }).isEnabled()) && !(await pb.isVisible('button[aria-label="Apagar movimento"]')));
  await pb.keyboard.press("Escape");

  // ---------------------------------------------------------------- recuperação de password
  await logout(pb);
  await pb.goto(`${WEB}/recuperar`);
  await pb.fill('input[name="email"]', B.email);
  await pb.click('button:has-text("Enviar link")');
  await pb.waitForSelector("text=enviámos um link");
  const reset = lastMailToken(B.email, "recuperar");
  check("email de recuperação enviado", !!reset);
  await pb.goto(`${WEB}/recuperar/${reset}`);
  await pb.fill('input[name="password"]', "NovaPassword!789");
  await pb.fill('input[name="confirm"]', "NovaPassword!789");
  await pb.click('button:has-text("Guardar")');
  await pb.waitForURL(/\/login/);
  await pb.fill('input[name="email"]', B.email);
  await pb.fill('input[name="password"]', B.password);
  await pb.click('button:has-text("Entrar")');
  check("password antiga deixa de funcionar", !!(await pb.waitForSelector("text=Email ou password incorretos", { timeout: 8000 }).catch(() => null)));
  await login(pb, { email: B.email, password: "NovaPassword!789" });
  check("login com a nova password", new URL(pb.url()).pathname === "/");

  // ---------------------------------------------------------------- apagar + logout
  await page.goto(`${WEB}/movimentos`);
  await rows(page).filter({ hasText: "Pingo Doce" }).click();
  await sheet(page).locator('button[aria-label="Apagar movimento"]').click();
  check("apagar movimento", (await toast(page, "Movimento apagado")) && !(await page.isVisible('[data-testid="tx-row"]:has-text("Pingo Doce")')));
  await logout(page);
  await page.goto(`${WEB}/`);
  check("após logout, Início pede login", new URL(page.url()).pathname === "/login");

  check("sem erros JavaScript nas páginas", errors.length === 0, errors.join(" | "));
  await browser.close();
  console.log(failures ? `\n${failures} verificação(ões) falharam` : "\nTodas as verificações passaram");
  process.exit(failures ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  if (current && process.env.E2E_SCREENSHOT) {
    await current.screenshot({ path: process.env.E2E_SCREENSHOT, fullPage: true }).catch(() => {});
    console.error("URL:", current.url(), "\n", (await current.textContent("main").catch(() => ""))?.slice(0, 800));
  }
  process.exit(1);
});
