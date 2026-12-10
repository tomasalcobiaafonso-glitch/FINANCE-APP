# 7. Testes, backups, escalabilidade e segurança

## 7.1 Estratégia de testes

| Nível | Ferramenta | O quê | Estado |
|---|---|---|---|
| Unitários de domínio | Vitest | acertos, divisão ao cêntimo, orçamentos, objetivos, KPIs, XIRR/CAGR/drawdown, permissões, parser OCR | ✅ 19 testes (`packages/domain/test`) |
| E2E API — smoke | `apps/api/test/e2e.smoke.ts` contra PostgreSQL real com role sem privilégios (RLS ativo) | login, divisões, acertos, matriz de permissões mobile/web/edição mútua, orçamentos, dashboards, exportação, auditoria append-only | ✅ 28 verificações |
| E2E API — fase 1 | `apps/api/test/e2e.fase1.ts` + Azurite + *fakes* do Azure Document Intelligence e OpenAI (`test/fakes`) + caixa de correio em ficheiros | registo, convite, refresh (rotação, reutilização, tolerância), logout, recuperação de password, 2FA (anti-replay, códigos de recuperação), CRUD contas/categorias, OCR (Azure, fallback Vision, falha), arquivo + SAS, alertas de orçamento, notificações, push tokens | ✅ 69 verificações |
| Cliente mobile | Vitest (`apps/mobile/lib`) contra a API | agrupamento por dia, renovação única com 5 pedidos paralelos, saída em revogação, mensagens 403 PT | ✅ 6 testes |
| E2E Web | Playwright (`apps/web/e2e/web.e2e.ts`), API com tokens de **5 s** | registo, 2FA (QR → ativar → login com código), edição mútua com/sem 2FA, contas, movimentos (criar/editar/pesquisar/filtrar/apagar), orçamentos (criar/copiar), renovação de token no middleware com pedidos paralelos, convite + só-leitura do parceiro, recuperação de password, logout, sem erros JS | ✅ 30 verificações |
| Contrato | OpenAPI gerado + `openapi-typescript` nos clientes | quebra de contrato falha a CI | fase 2 |
| E2E Mobile | Maestro | registo < 10 s (cronometrado), fluxo de fotografia com imagem de teste | fase 2 (precisa de simulador/dispositivo) |
| OCR | dataset de 200 talões PT reais anonimizados | precisão por campo (total ≥ 98%, data ≥ 95%, comerciante ≥ 90%) | quando houver talões reais do casal |
| Copiloto | suite de avaliação com as perguntas do enunciado + respostas esperadas sobre dados seed | ≥ 80% exatas, 0 valores inventados | fase 3 |
| Segurança | `pnpm audit`, CodeQL, OWASP ZAP baseline em staging, testes de RLS | | CI |
| Carga | k6: 200 req/s em `/transactions` e dashboards | p95 < 200 ms | fase 2 |

## 7.2 Backups e recuperação

| Camada | Mecanismo | Retenção | RPO / RTO |
|---|---|---|---|
| PostgreSQL | Azure Flexible Server: backups automáticos + **PITR** | 35 dias | RPO ≤ 5 min · RTO < 1 h |
| PostgreSQL (longo prazo) | `pg_dump` diário encriptado (age) → Blob *immutable* (WORM) noutra região (Sweden Central) | 1 ano diário, 7 anos mensal | RPO 24 h |
| Documentos | Blob GRS + soft delete 30 dias + versioning + política imutável | indefinida | RPO ~15 min (replicação) |
| Segredos | Key Vault soft delete + purge protection | 90 dias | — |
| Exportação do utilizador | botão "Exportar tudo" (JSON + CSV + ZIP de documentos) | — | portabilidade RGPD |

**Testes de restauro**: mensalmente, job da CI restaura o último dump para uma BD temporária, corre migrações + E2E smoke e destrói. Um backup não testado não conta.

## 7.3 Escalabilidade

* **Hoje (1 casal)**: Container Apps escala 0–2 réplicas, PostgreSQL Burstable B1ms, Redis Basic → **≈ 35–60 €/mês**.
* **API sem estado**: JWT, sem sessões em memória → escala horizontal imediata.
* **Leitura**: vista materializada `monthly_totals`, cache Redis por agregado (invalidada por evento), `revalidate` de 30 s nas páginas RSC.
* **Escrita pesada fora do pedido**: OCR, PDFs, snapshots e alertas no worker (BullMQ), com retries e DLQ.
* **Dados**: índices por `householdId`; > 10 M movimentos → particionar `Transaction` por hash de `householdId`; réplica de leitura para dashboards/copiloto.
* **Multi-tenant pronto**: RLS + `householdId` em tudo; nada assume "um só casal".
* **Observabilidade**: OpenTelemetry → App Insights; SLOs: disponibilidade 99,9%, p95 API < 250 ms, OCR p95 < 6 s.

## 7.4 Segurança

| Requisito | Implementação |
|---|---|
| Login seguro | argon2id, rate-limit 5/min, verificação em tempo constante, bloqueio progressivo |
| MFA | TOTP (otplib, ±1 passo) com proteção contra reutilização do mesmo código (`mfaLastStep`) + 10 códigos de recuperação (hash SHA-256, uso único); sessão com 2FA (`amr=mfa`) obrigatória para ativar a edição mútua |
| Biometria móvel | `expo-local-authentication` ao abrir e após 2 min em background; tokens no Keychain/Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) |
| AES-256 | Em repouso: PostgreSQL e Blob com encriptação AES-256 (gerida pela Azure, opcional CMK no Key Vault). Campos sensíveis (IBAN, segredo MFA) com AES-256-GCM na aplicação. Em trânsito: TLS 1.2+ e HSTS |
| Logs de auditoria | `AuditLog` append-only com ator, plataforma, IP, user-agent, antes/depois (campos sensíveis redigidos) |
| Recuperação de password | token de uso único (hash), 30 min, email via Azure Communication Services; invalida todas as sessões |
| Autorização | JWT 15 min + refresh rotativo por família com deteção de reutilização (revoga a família) e tolerância de 10 s a pedidos paralelos; RLS; 404 para recursos de outro agregado |
| Sessão Web | tokens da API apenas no cookie de sessão Auth.js (JWE, httpOnly, `__Secure-` em HTTPS) — nunca no objeto de sessão do browser; renovação no middleware |
| Uploads | tipos permitidos, 15 MB, SHA-256, blobs privados, SAS de leitura 5 min |
| Aplicação | Helmet, CORS restrito, CSP na Web, proteção contra CSV injection nas exportações, Zod em todas as entradas |
| IA | ferramentas só de leitura, sem SQL gerado, sem IBAN no contexto, Azure OpenAI na UE sem retenção para treino |
| RGPD | dados na UE, exportação e eliminação de conta, registo de tratamento |
