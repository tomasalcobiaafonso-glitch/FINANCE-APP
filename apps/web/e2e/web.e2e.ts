/**
 * E2E da versão Web contra a API real (Playwright, Chromium).
 * Requer: API (com MAIL_OUTBOX_DIR partilhado e, idealmente, ACCESS_TOKEN_TTL curto p/ exercitar a renovação no middleware)
 * e o Next a correr em WEB_URL.
 *   WEB_URL=http://localhost:3100 MAIL_OUTBOX_DIR=... npx tsx e2e/web.e2e.ts
 */
import { chromium, type Page } from "playwright";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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

let current: Page | undefined;

async function main() {
  const browser = await chromium.launch({ args: ["--no-proxy-server"] });
  const ctxA = await browser.newContext();
  const page = await ctxA.newPage();
  current = page;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // ---------------------------------------------------------------- acesso
  await page.goto(`${WEB}/movimentos`);
  check("rota privada sem sessão → /login", new URL(page.url()).pathname === "/login", page.url());

  // ---------------------------------------------------------------- registo
  await page.goto(`${WEB}/registar`);
  await page.fill('input[name="name"]', A.name);
  await page.fill('input[name="email"]', A.email);
  await page.fill('input[name="password"]', A.password);
  await page.fill('input[name="householdName"]', "Casa E2E");
  await page.click('button:has-text("Criar conta")');
  await page.waitForURL(/\/definicoes/, { timeout: 15_000 });
  check("registo cria conta e entra (→ definições)", await page.isVisible("text=Autenticação de dois fatores"));
  const cookies = await ctxA.cookies();
  check("tokens da API não aparecem em /api/auth/session", !JSON.stringify(await (await page.request.get(`${WEB}/api/auth/session`)).json()).includes("accessToken"));
  check("cookie de sessão é httpOnly", cookies.some((c) => c.name.includes("authjs.session-token") && c.httpOnly));

  // ---------------------------------------------------------------- 2FA
  await page.click('button:has-text("Configurar 2FA")');
  const secret = (await page.textContent('[data-testid="mfa-secret"]'))!.trim();
  check("QR code 2FA mostrado", (await page.locator("svg").count()) > 0 && secret.length >= 16);
  await page.fill('input[name="code"]', totp(secret));
  await page.click('button:has-text("Ativar")');
  await page.waitForSelector('[data-testid="recovery-codes"]');
  const codes = (await page.textContent('[data-testid="recovery-codes"]'))!.trim().split("\n");
  check("2FA ativo + 10 códigos de recuperação", codes.length === 10, codes);

  // edição mútua exige sessão com 2FA: esta sessão ainda não foi verificada
  await page.goto(`${WEB}/definicoes`);
  await page.check('[data-testid="mutual-edit"]');
  await page.click('button:has-text("Guardar")');
  const refused = await page.waitForSelector('form p[role="alert"]', { timeout: 8000 }).then((e) => e.textContent()).catch(async () => `sem alerta; url=${page.url()} | ${(await page.textContent("main"))?.slice(0, 300)}`);
  check("edição mútua sem sessão 2FA → recusado", !!refused?.includes("dois fatores"), refused);

  // logout + login com código
  await page.click('button:has-text("Terminar sessão")');
  await page.waitForURL(/\/login/);
  await login(page, A, () => totp(secret, 1));
  check("login com 2FA (passo 2)", new URL(page.url()).pathname === "/");
  await page.goto(`${WEB}/definicoes`);
  check("sessão marcada como verificada com 2FA", await page.isVisible("text=esta sessão foi verificada"));
  await page.check('[data-testid="mutual-edit"]');
  await page.click('button:has-text("Guardar")');
  check("edição mútua ativada com sessão 2FA", !!(await page.waitForSelector("text=Edição mútua ativada", { timeout: 8000 }).catch(() => null)));

  // ---------------------------------------------------------------- contas
  await page.goto(`${WEB}/contas`);
  await page.fill('input[name="name"]', "Conta à ordem");
  await page.fill('input[name="institution"]', "CGD");
  await page.fill('input[name="iban"]', "PT50 0035 0000 0000 0000 0000 1");
  await page.fill('input[name="initialBalance"]', "1500,00");
  await page.click('button:has-text("Criar conta")');
  await page.waitForSelector("text=Conta criada.");
  await page.reload();
  check("conta criada (IBAN só com últimos 4)", await page.isVisible("text=Conta à ordem") && (await page.content()).includes("••0001") && !(await page.content()).includes("PT500035"));

  // ---------------------------------------------------------------- movimentos
  await page.goto(`${WEB}/movimentos/novo`);
  await page.fill('input[name="amount"]', "42,50");
  const firstCat = await page.locator('select[name="categoryId"] optgroup[label="Despesas"] option').first().getAttribute("value");
  await page.selectOption('select[name="categoryId"]', firstCat!);
  await page.fill('input[name="merchantName"]', "Pingo Doce E2E");
  await page.selectOption('select[name="accountId"]', { label: "Conta à ordem" });
  await page.click('button:has-text("Guardar movimento")');
  await page.waitForURL(/\/movimentos$/);
  check("criar despesa pela web", await page.isVisible("text=Pingo Doce E2E") && (await page.content()).includes("42,50"));

  await page.click("text=Pingo Doce E2E");
  await page.waitForURL(/\/movimentos\/[0-9a-f-]{36}/);
  const txUrl = page.url();
  await page.fill('input[name="amount"]', "40,00");
  await page.fill('textarea[name="notes"]', "corrigido no e2e");
  await page.click('button:has-text("Guardar alterações")');
  await page.waitForURL(/\/movimentos$/);
  check("editar despesa", (await page.content()).includes("40,00") && !(await page.content()).includes("42,50"));

  await page.goto(`${WEB}/movimentos?q=Pingo`);
  check("pesquisa por comerciante", (await page.locator("tbody tr").count()) === 1);
  await page.goto(`${WEB}/movimentos?type=INCOME`);
  check("filtro receitas exclui despesas", !(await page.isVisible("text=Pingo Doce E2E")));

  // ---------------------------------------------------------------- orçamentos
  await page.goto(`${WEB}/orcamentos`);
  await page.fill('input[name="name"]', "Orçamento E2E");
  await page.locator('input[name="planned"]').first().fill("50");
  await page.click('button:has-text("Criar orçamento")');
  await page.waitForSelector("text=Orçamento criado.");
  await page.reload();
  check("orçamento criado e com estado", await page.isVisible("text=Orçamento E2E") && (await page.locator('[data-testid="budget"]').count()) === 1);
  await page.click('button:has-text("Copiar p/ mês seguinte")');
  await page.waitForTimeout(1000);
  await page.reload();
  check("copiar orçamento p/ mês seguinte", (await page.locator('[data-testid="budget"]').count()) === 2);

  // ---------------------------------------------------------------- renovação de token no middleware
  // Com ACCESS_TOKEN_TTL curto (5s) a API rejeita tokens antigos: só continua a funcionar se o middleware renovar.
  await sleep(7000);
  await page.goto(`${WEB}/movimentos`);
  check("após expirar o access token, a navegação continua autenticada", new URL(page.url()).pathname === "/movimentos" && (await page.isVisible("text=Pingo Doce E2E")));
  await Promise.all(["/", "/contas", "/orcamentos", "/documentos"].map((p) => ctxA.newPage().then(async (pg) => { await pg.goto(`${WEB}${p}`); await pg.close(); })));
  await page.goto(`${WEB}/definicoes`);
  check("pedidos paralelos com renovação não terminam a sessão", new URL(page.url()).pathname === "/definicoes");

  // ---------------------------------------------------------------- convite ao parceiro
  await page.fill('input[name="email"]', B.email);
  await page.click('button:has-text("Enviar convite")');
  await page.waitForSelector("text=Convite enviado.");
  const invite = lastMailToken(B.email, "convite");
  check("email de convite enviado", !!invite);

  const ctxB = await browser.newContext();
  const pb = await ctxB.newPage();
  await pb.goto(`${WEB}/convite/${invite}`);
  await pb.fill('input[name="name"]', B.name);
  await pb.fill('input[name="email"]', B.email);
  await pb.fill('input[name="password"]', B.password);
  await pb.click('button:has-text("Criar conta")');
  await pb.waitForURL((u) => u.pathname === "/", { timeout: 15_000 });
  check("parceira aceita convite e entra", new URL(pb.url()).pathname === "/");

  // Parceira vê o movimento do Tomás; com edição mútua ligada pode editar na web
  await pb.goto(txUrl);
  check("parceira vê movimento do parceiro", await pb.isVisible("text=Pingo Doce E2E"));
  check("edição mútua ativa → formulário editável", await pb.isEnabled('input[name="amount"]'));

  // Desliga edição mútua (desligar não exige 2FA) → só leitura
  await page.goto(`${WEB}/definicoes`);
  await page.uncheck('[data-testid="mutual-edit"]');
  await page.click('button:has-text("Guardar")');
  await page.waitForSelector("text=Edição mútua desativada");
  await pb.goto(txUrl);
  check("sem edição mútua → só leitura (cadeado + campos bloqueados)", (await pb.isVisible("text=Só leitura")) && !(await pb.isEnabled('input[name="amount"]')) && !(await pb.isVisible("text=Apagar movimento")));

  // ---------------------------------------------------------------- recuperação de password
  await pb.click('button:has-text("Terminar sessão")');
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
  await page.goto(txUrl);
  await page.click('button:has-text("Apagar movimento")');
  await page.waitForURL(/\/movimentos$/);
  check("apagar movimento", !(await page.isVisible("text=Pingo Doce E2E")));
  await page.click('button:has-text("Terminar sessão")');
  await page.waitForURL(/\/login/);
  await page.goto(`${WEB}/`);
  check("após logout, dashboard pede login", new URL(page.url()).pathname === "/login");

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
