/**
 * E2E da Fase 1: onboarding, sessões, recuperação de password, MFA, CRUD, alertas de orçamento, OCR + arquivo.
 * Requer: API (API_URL), Azurite, fakes do Document Intelligence/OpenAI e MAIL_OUTBOX_DIR partilhado com a API.
 *   tsx test/e2e.fase1.ts
 */
import { readdirSync, readFileSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { authenticator } from "otplib";

const API = process.env.API_URL ?? "http://localhost:4000/api/v1";
const OUTBOX = process.env.MAIL_OUTBOX_DIR!;
const FIX = join(__dirname, "fixtures");
let failures = 0;
const check = (name: string, ok: boolean, extra?: unknown) => {
  console.log(`${ok ? "✅" : "❌"} ${name}`, ok ? "" : JSON.stringify(extra)?.slice(0, 500));
  if (!ok) failures++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(token: string | null, method: string, path: string, body?: unknown) {
  const isForm = body instanceof FormData;
  const res = await fetch(API + path, {
    method,
    headers: { ...(isForm ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, body: json };
}

/** Lê o último email enviado para `to` e extrai o token do link. */
function lastMailToken(to: string, path: "recuperar" | "convite") {
  const files = readdirSync(OUTBOX).sort().reverse();
  for (const f of files) {
    const m = JSON.parse(readFileSync(join(OUTBOX, f), "utf8"));
    if (m.to === to) return m.text.match(new RegExp(`/${path}/([\\w-]+)`))?.[1] as string;
  }
  return undefined;
}

/** Código TOTP para o passo seguinte (o servidor aceita ±1 passo). */
const totp = (secret: string, stepOffset = 0) => authenticator.clone({ epoch: Date.now() + stepOffset * 30_000 }).generate(secret);

const upload = (token: string, file: string, type = "image/jpeg") => {
  const fd = new FormData();
  fd.append("file", new Blob([readFileSync(join(FIX, file))], { type }), file);
  return call(token, "POST", "/documents/scan", fd);
};

async function main() {
  rmSync(OUTBOX, { recursive: true, force: true });
  mkdirSync(OUTBOX, { recursive: true });
  const run = Date.now().toString(36);
  const ana = `ana.${run}@example.pt`, rui = `rui.${run}@example.pt`;
  const PW = "UmaPasswordForte!1";

  // ============ Onboarding
  check("registo com password fraca → 422", (await call(null, "POST", "/auth/register", { name: "Ana", email: ana, password: "curta", clientId: "web" })).status === 422);
  const reg = await call(null, "POST", "/auth/register", { name: "Ana", email: ana, password: PW, clientId: "web", householdName: "Casa Ana & Rui" });
  check("registo cria agregado e sessão", reg.status === 201 && !!reg.body.accessToken && !!reg.body.refreshToken, reg);
  check("email duplicado → 409", (await call(null, "POST", "/auth/register", { name: "X", email: ana, password: PW, clientId: "web" })).status === 409);
  let anaWeb = reg.body.accessToken as string;
  const cats = (await call(anaWeb, "GET", "/categories")).body as any[];
  const sub = (slug: string) => cats.flatMap((c) => [c, ...c.children]).find((c: any) => c.slug === slug);
  check("categorias PT criadas no registo", !!sub("restaurantes") && !!sub("salario") && cats.length >= 15, cats.length);

  check("convite enviado", (await call(anaWeb, "POST", "/auth/invites", { email: rui })).status === 201);
  const inviteToken = lastMailToken(rui, "convite");
  check("email de convite com link", !!inviteToken);
  const acc = await call(null, "POST", "/auth/invites/accept", { token: inviteToken, name: "Rui", password: PW, clientId: "mobile" });
  check("parceiro aceita convite", acc.status === 201, acc);
  check("convite não reutilizável", (await call(null, "POST", "/auth/invites/accept", { token: inviteToken, name: "Rui", password: PW, clientId: "mobile" })).status === 400);
  check("terceiro membro recusado → 409", (await call(anaWeb, "POST", "/auth/invites", { email: `z.${run}@example.pt` })).status === 409);
  const ruiMobile = acc.body.accessToken as string;
  const me = (await call(ruiMobile, "GET", "/me")).body;
  check("ambos no mesmo agregado", me.partner?.name === "Ana" && me.me.name === "Rui", me);
  const ANA = me.partner.id, RUI = me.me.id;

  // ============ Sessões: refresh rotativo + deteção de reutilização
  const login1 = (await call(null, "POST", "/auth/login", { email: ana, password: PW, clientId: "mobile", deviceName: "iPhone da Ana" })).body;
  const r1 = await call(null, "POST", "/auth/refresh", { refreshToken: login1.refreshToken });
  check("refresh devolve novos tokens", r1.status === 201 && r1.body.refreshToken !== login1.refreshToken, r1);
  const sessions = (await call(r1.body.accessToken, "GET", "/auth/sessions")).body;
  check("sessões listadas com dispositivo", sessions.some((s: any) => s.deviceName === "iPhone da Ana"), sessions);
  // Pedidos paralelos do browser: reutilização dentro da janela de tolerância é aceite
  const grace = await call(null, "POST", "/auth/refresh", { refreshToken: login1.refreshToken });
  check("reutilização imediata (pedidos paralelos) é tolerada", grace.status === 201, grace);
  await sleep(Number(process.env.REFRESH_REUSE_GRACE_S ?? 10) * 1000 + 500);
  const reuse = await call(null, "POST", "/auth/refresh", { refreshToken: login1.refreshToken });
  check("reutilizar refresh antigo fora da janela → 401", reuse.status === 401);
  check("…e revoga a família (o token novo também deixa de servir)", (await call(null, "POST", "/auth/refresh", { refreshToken: r1.body.refreshToken })).status === 401);
  const login2 = (await call(null, "POST", "/auth/login", { email: ana, password: PW, clientId: "web" })).body;
  await call(null, "POST", "/auth/logout", { refreshToken: login2.refreshToken });
  check("logout revoga a sessão", (await call(null, "POST", "/auth/refresh", { refreshToken: login2.refreshToken })).status === 401);

  // ============ Recuperação de password
  const ruiLogin = (await call(null, "POST", "/auth/login", { email: rui, password: PW, clientId: "mobile" })).body;
  check("forgot com email desconhecido responde igual", (await call(null, "POST", "/auth/password/forgot", { email: `ninguem.${run}@example.pt` })).status === 201);
  await call(null, "POST", "/auth/password/forgot", { email: rui });
  const resetToken = lastMailToken(rui, "recuperar");
  check("email de recuperação com link", !!resetToken);
  const NEWPW = "NovaPassword!2026";
  check("reset de password", (await call(null, "POST", "/auth/password/reset", { token: resetToken, password: NEWPW })).status === 201);
  check("link de reset é de uso único", (await call(null, "POST", "/auth/password/reset", { token: resetToken, password: NEWPW })).status === 400);
  check("reset revoga sessões antigas", (await call(null, "POST", "/auth/refresh", { refreshToken: ruiLogin.refreshToken })).status === 401);
  check("password antiga deixa de funcionar", (await call(null, "POST", "/auth/login", { email: rui, password: PW, clientId: "mobile" })).status === 401);
  check("password nova funciona", (await call(null, "POST", "/auth/login", { email: rui, password: NEWPW, clientId: "mobile" })).status === 201);

  // ============ MFA + edição mútua
  check("edição mútua sem 2FA → 403", (await call(anaWeb, "PATCH", "/household/settings", { allowMutualEdit: true })).status === 403);
  const enroll = (await call(anaWeb, "POST", "/auth/mfa/enroll")).body;
  check("enroll devolve otpauth URL", enroll.otpauthUrl?.startsWith("otpauth://totp/"), enroll);
  check("ativar com código errado → 400", (await call(anaWeb, "POST", "/auth/mfa/activate", { code: "000000" })).status === 400);
  const act = await call(anaWeb, "POST", "/auth/mfa/activate", { code: totp(enroll.secret) });
  check("ativar MFA devolve 10 códigos de recuperação", act.body.recoveryCodes?.length === 10, act);
  const l = (await call(null, "POST", "/auth/login", { email: ana, password: PW, clientId: "web" })).body;
  check("login passa a pedir MFA", l.mfaRequired === true && !l.accessToken);
  check("código TOTP já usado (replay) → 401", (await call(null, "POST", "/auth/mfa/verify", { mfaToken: l.mfaToken, code: totp(enroll.secret) })).status === 401);
  const nextCode = totp(enroll.secret, 1);
  const v = await call(null, "POST", "/auth/mfa/verify", { mfaToken: l.mfaToken, code: nextCode });
  check("verify com TOTP do passo seguinte", v.status === 201 && !!v.body.accessToken, v);
  anaWeb = v.body.accessToken;
  const l2 = (await call(null, "POST", "/auth/login", { email: ana, password: PW, clientId: "web" })).body;
  check("o mesmo TOTP não serve duas vezes", (await call(null, "POST", "/auth/mfa/verify", { mfaToken: l2.mfaToken, code: nextCode })).status === 401);
  const rc = act.body.recoveryCodes[0];
  check("código de recuperação funciona", (await call(null, "POST", "/auth/mfa/verify", { mfaToken: l2.mfaToken, code: rc })).status === 201);
  const l3 = (await call(null, "POST", "/auth/login", { email: ana, password: PW, clientId: "web" })).body;
  check("código de recuperação é de uso único", (await call(null, "POST", "/auth/mfa/verify", { mfaToken: l3.mfaToken, code: rc })).status === 401);
  check("edição mútua com sessão 2FA → 200", (await call(anaWeb, "PATCH", "/household/settings", { allowMutualEdit: true })).status === 200);
  await call(anaWeb, "PATCH", "/household/settings", { allowMutualEdit: false });

  // ============ Contas e categorias
  const conta = await call(anaWeb, "POST", "/accounts", { type: "BANK", name: "Conta CGD", institution: "CGD", iban: "PT50000201231234567890154", initialBalance: 2500 });
  check("criar conta (IBAN encriptado, só últimos 4)", conta.status === 201 && conta.body.ibanLast4 === "0154" && !("ibanEnc" in conta.body), conta);
  check("editar a própria conta", (await call(anaWeb, "PATCH", `/accounts/${conta.body.id}`, { name: "CGD Ordenado" })).body.name === "CGD Ordenado");
  check("parceiro (mobile) não edita a conta → 403", (await call(ruiMobile, "PATCH", `/accounts/${conta.body.id}`, { name: "x" })).status === 403);
  const contas = (await call(ruiMobile, "GET", "/accounts")).body;
  check("listagem nunca expõe IBAN", contas.every((c: any) => !("ibanEnc" in c)));

  check("mobile não cria categorias → 403", (await call(ruiMobile, "POST", "/categories", { kind: "EXPENSE", name: "Animais" })).status === 403);
  const animais = await call(anaWeb, "POST", "/categories", { kind: "EXPENSE", name: "Animais", color: "#10B981" });
  const vet = await call(anaWeb, "POST", "/categories", { kind: "EXPENSE", name: "Veterinário", parentId: animais.body.id });
  check("criar categoria e subcategoria", animais.status === 201 && vet.body.parentId === animais.body.id);
  check("não permite 3 níveis", (await call(anaWeb, "PATCH", `/categories/${animais.body.id}`, { parentId: vet.body.id })).status === 400);
  check("renomear categoria", (await call(anaWeb, "PATCH", `/categories/${vet.body.id}`, { name: "Veterinária" })).body.slug === "veterinaria");
  const today = new Date().toISOString().slice(0, 10);
  await call(ruiMobile, "POST", "/transactions", { type: "EXPENSE", amount: 45, date: today, categoryId: vet.body.id, merchantName: "Clínica Vet" });
  check("arquivar categoria com movimentos sem destino → 400", (await call(anaWeb, "DELETE", `/categories/${animais.body.id}`)).status === 400);
  const arch = await call(anaWeb, "DELETE", `/categories/${animais.body.id}?reassignTo=${sub("outros-despesa").id}`);
  check("arquivar com reatribuição move os movimentos", arch.status === 200 && arch.body.moved === 1, arch);

  // ============ Movimentos: edição de partilhadas
  const jantar = (await call(ruiMobile, "POST", "/transactions", { type: "EXPENSE", amount: 100, date: today, categoryId: sub("restaurantes").id, split: { [RUI]: 70, [ANA]: 30 } })).body;
  const ed = (await call(ruiMobile, "PATCH", `/transactions/${jantar.id}`, { amount: 120 })).body;
  const parts = Object.fromEntries(ed.splits.map((s: any) => [s.userId, Number(s.amount)]));
  check("alterar valor recalcula a divisão 70/30 (84 / 36)", parts[RUI] === 84 && parts[ANA] === 36, ed.splits);
  const un = (await call(ruiMobile, "PATCH", `/transactions/${jantar.id}`, { shared: false })).body;
  check("deixar de partilhar remove a divisão", un.isShared === false && un.splits.length === 0, un);
  const one = await call(anaWeb, "GET", `/transactions/${jantar.id}`);
  check("detalhe do movimento do parceiro é só leitura", one.status === 200 && one.body.editable === false);

  // ============ Orçamento + alertas
  const now = new Date();
  const budget = await call(anaWeb, "POST", "/budgets", { name: "Mês corrente", period: "MONTHLY", year: now.getFullYear(), month: now.getMonth() + 1, lines: [{ categoryId: sub("supermercado").id, planned: 100 }] });
  check("criar orçamento", budget.status === 201, budget);
  check("registar push token Expo", (await call(ruiMobile, "POST", "/devices/push-token", { token: "ExponentPushToken[abc123]", platform: "ios" })).status === 201);
  check("push token inválido → 422", (await call(ruiMobile, "POST", "/devices/push-token", { token: "lixo", platform: "ios" })).status === 422);
  await call(ruiMobile, "POST", "/transactions", { type: "EXPENSE", amount: 85, date: today, categoryId: sub("supermercado").id });
  await sleep(700);
  let nAna = (await call(anaWeb, "GET", "/notifications?unread=true")).body;
  let nRui = (await call(ruiMobile, "GET", "/notifications?unread=true")).body;
  check("alerta 80% para ambos (orçamento conjunto)", nAna.some((n: any) => n.data?.threshold === 80) && nRui.some((n: any) => n.data?.threshold === 80), { nAna, nRui });
  check("texto do alerta em PT", /Supermercado: orçamento chegou a 80%/.test(nAna[0]?.title) && /85,00\s€ de 100,00\s€/.test(nAna[0]?.body), nAna[0]);
  await call(ruiMobile, "POST", "/transactions", { type: "EXPENSE", amount: 1, date: today, categoryId: sub("supermercado").id });
  await sleep(700);
  nAna = (await call(anaWeb, "GET", "/notifications")).body;
  check("sem alertas duplicados para o mesmo limiar", nAna.filter((n: any) => n.kind === "budget.threshold").length === 1, nAna.length);
  await call(ruiMobile, "POST", "/transactions", { type: "EXPENSE", amount: 20, date: today, categoryId: sub("supermercado").id });
  await sleep(700);
  nAna = (await call(anaWeb, "GET", "/notifications")).body;
  check("ultrapassar 100% gera novo alerta", nAna.some((n: any) => n.data?.threshold === 100 && /foi atingido/.test(n.title)), nAna.map((n: any) => n.title));
  await call(anaWeb, "POST", "/notifications/read-all");
  check("marcar todas como lidas", (await call(anaWeb, "GET", "/notifications?unread=true")).body.length === 0);
  const copy = await call(anaWeb, "POST", `/budgets/${budget.body.id}/copy`, {});
  check("copiar orçamento para o mês seguinte", copy.status === 201 && copy.body.lines.length === 1, copy);
  check("copiar outra vez → 409", (await call(anaWeb, "POST", `/budgets/${budget.body.id}/copy`, {})).status === 409);

  // ============ OCR + arquivo
  const scan = await upload(ruiMobile, "talao.jpg");
  check("fotografar fatura: OCR Azure → rascunho", scan.status === 201 && scan.body.draft?.amount === 53.82 && scan.body.draft?.merchantName === "Continente" && scan.body.draft?.categoryName === "Supermercado", scan.body);
  check("campos fiscais PT (ATCUD, NIF) extraídos do texto", scan.body.document?.atcud === "JFQ7H2K9-45678" && scan.body.document?.merchantNif === "502011475", scan.body.document);
  const fromDraft = await call(ruiMobile, "POST", "/transactions", { ...scan.body.draft, categoryName: undefined, amount: 53.82 });
  check("criar movimento a partir do rascunho, com fatura anexada", fromDraft.status === 201 && fromDraft.body.documents.length === 1 && fromDraft.body.source === "OCR", fromDraft);
  check("mesma fotografia outra vez → duplicado", (await upload(ruiMobile, "talao.jpg")).body.duplicate === true);
  const low = await upload(ruiMobile, "talao-lowconf.jpg");
  check("baixa confiança → segunda opinião GPT Vision", low.body.document?.ocrProvider === "azure-docintel+gpt-vision" && low.body.draft?.amount === 53.82, low.body.document);
  check("formato não suportado → 415", (await upload(ruiMobile, "talao.jpg", "text/plain")).status === 415);
  const search = (await call(anaWeb, "GET", "/documents?text=continente")).body;
  check("pesquisa no arquivo por comerciante", search.length >= 2 && search.some((d: any) => d.transactions.length === 1), search.length);
  const byAmount = (await call(anaWeb, "GET", "/documents?minAmount=50&maxAmount=60")).body;
  check("pesquisa no arquivo por valor", byAmount.length >= 2);
  const sas = (await call(anaWeb, "GET", `/documents/${scan.body.document.id}/url`)).body;
  const blob = await fetch(sas.url);
  const bytes = Buffer.from(await blob.arrayBuffer());
  check("URL temporária (SAS) devolve a fotografia original", blob.ok && bytes.equals(readFileSync(join(FIX, "talao.jpg"))), sas);
  check("blob não é acessível sem SAS", (await fetch(sas.url.split("?")[0])).status >= 400);
  const outra = (await call(anaWeb, "POST", "/transactions", { type: "EXPENSE", amount: 53.82, date: today, categoryId: sub("supermercado").id })).body;
  check("parceiro (mobile) não anexa a movimento alheio → 403", (await call(ruiMobile, "POST", `/transactions/${outra.id}/documents`, { documentIds: [low.body.document.id] })).status === 403);
  const att = await call(anaWeb, "POST", `/transactions/${outra.id}/documents`, { documentIds: [low.body.document.id] });
  check("anexar documento a movimento existente", att.status === 201 && att.body.documents.length === 1, att);

  console.log(failures ? `\n${failures} verificação(ões) falharam` : "\nTodas as verificações passaram");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
