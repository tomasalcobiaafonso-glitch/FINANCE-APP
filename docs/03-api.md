# 3. API REST — `/api/v1`

Autenticação: `Authorization: Bearer <JWT 15 min — ACCESS_TOKEN_TTL>` com claims `sub`, `hid` (agregado), `plt` (WEB|MOBILE), `amr` (pwd, mfa).
Erros: `401` sem token · `403` sem permissão (mensagem em PT) · `404` inexistente ou de outro agregado · `422` validação (Zod, com `issues[]`).
Paginação: cursor (`?cursor=<id>&limit=50` → `nextCursor`). Vistas: `?view=personal|partner|joint`.

| Método | Rota | Descrição | Plataforma |
|---|---|---|---|
| GET | `/health` | sonda de liveness/readiness (verifica a BD) — pública | — |
| POST | `/auth/register` | cria utilizador + agregado + categorias PT; devolve tokens | ambas |
| POST | `/auth/login` | `{email,password,clientId,deviceName?}` → tokens ou `{mfaRequired, mfaToken}` | ambas |
| POST | `/auth/mfa/verify` | `{mfaToken, code}` — TOTP (±1 passo, anti-replay) ou código de recuperação | ambas |
| POST | `/auth/refresh` | `{refreshToken}` → novo par (rotação; reutilização → revoga a família, com tolerância de `REFRESH_REUSE_GRACE_S` p/ pedidos paralelos) | ambas |
| POST | `/auth/logout` | revoga a família de sessões do refresh token | ambas |
| POST | `/auth/password/forgot` · `/auth/password/reset` | link por email (30 min, uso único) · nova password (revoga todas as sessões) | ambas |
| POST | `/auth/password/change` | `{currentPassword, newPassword}` | ambas |
| POST | `/auth/mfa/enroll` · `/auth/mfa/activate` · `/auth/mfa/disable` | segredo + otpauth URL · ativa e devolve 10 códigos de recuperação · desativa (desliga edição mútua) | ambas |
| POST | `/auth/invites` · `/auth/invites/accept` | convidar parceiro(a) por email (7 dias, máx. 2 pessoas) · aceitar | Web · pública |
| GET/DELETE | `/auth/sessions` · `/auth/sessions/:familyId` | sessões ativas (uma por dispositivo) · terminar sessão | ambas |
| GET | `/me` | utilizador (com `mfaEnabled`), parceiro, agregado, `sessionMfa` | ambas |
| PATCH | `/household/settings` | `allowMutualEdit` (**ligar exige sessão com 2FA**), divisão por defeito | **Web** |
| GET/POST | `/categories` | árvore de categorias / criar (máx. 2 níveis) | GET ambas · POST **Web** |
| PATCH/DELETE | `/categories/:id` · `POST /categories/reorder` | editar · arquivar (`?reassignTo=` obrigatório se houver movimentos) · reordenar | **Web** |
| GET/POST | `/accounts` | contas (IBAN encriptado, só `ibanLast4` é devolvido) | ambas |
| PATCH/DELETE | `/accounts/:id` | editar · arquivar (se tiver movimentos) ou apagar | ambas (só dono) |
| GET | `/transactions` | filtros: `from,to,type,categoryId,merchant,minAmount,maxAmount,q,shared,hasDocument`; cursor | ambas |
| GET | `/transactions/:id` | detalhe com divisões, documentos e `editable` | ambas |
| POST | `/transactions` | criar (com `split`, `documentIds`, `location`) → dispara alertas de orçamento | ambas |
| PATCH/DELETE | `/transactions/:id` | só dono; parceiro só na Web com edição mútua. Alterar o valor recalcula as divisões; `shared:false` remove-as | ambas |
| POST/DELETE | `/transactions/:id/documents` | anexar / desanexar documentos | ambas |
| GET | `/settlements/balance` | pago / beneficiou / saldo / dívidas + frase | ambas |
| POST | `/settlements` | registar acerto efetuado | ambas |
| GET | `/budgets` · `/budgets/:id/status` | planeado, real, desvio, %, nível (`ok|warning|danger|exceeded`) | ambas |
| POST/PATCH/DELETE | `/budgets` · `/budgets/:id` | criar / editar linhas e limiares / apagar | **Web** |
| POST | `/budgets/:id/copy` | copia para o período seguinte (409 se já existir) | **Web** |
| GET | `/notifications?unread=1` | alertas (orçamento 80/90/100%, …) | ambas |
| POST | `/notifications/:id/read` · `/notifications/read-all` | marcar como lidas | ambas |
| POST/DELETE | `/devices/push-token` | registar / remover token Expo Push | mobile |
| GET | `/goals` | com `%`, valor em falta, data prevista, mensalidade necessária | ambas |
| POST | `/goals` · `/goals/:id/contributions` | criar (**Web**) · contribuir (ambas) | |
| GET | `/net-worth` · `/net-worth/history` | ativos, passivos, líquido; evolução e crescimento 12 m | ambas |
| GET | `/investments/portfolio` · `/investments/:id` | posições, rentabilidade, XIRR, drawdown, alocação | ambas |
| GET | `/dashboards/daily` · `monthly` · `kpis` · `couple` | dashboards | ambas |
| PUT | `/dashboards/layouts/:dashboard` | layout de widgets | **Web** |
| POST | `/documents/scan` | multipart `file` (JPEG/PNG/HEIC/PDF, 15 MB) → OCR (Azure DI → GPT Vision se confiança < 0,8) → rascunho; duplicados por SHA-256 | ambas |
| GET | `/documents` · `/documents/:id` · `/documents/:id/url` | pesquisa no arquivo (texto OCR, NIF, tipo, datas, valores) · detalhe · SAS de 5 min | ambas |
| POST | `/copilot/ask` | `{question, threadId?}` → resposta + ferramentas usadas (20/min) | ambas |
| GET | `/exports/transactions` | `format=csv|xlsx`, `period=month|quarter|year` | ambas |
| POST | `/exports/reports` | relatório PDF mensal/trimestral/anual (assíncrono) *(fase 2)* | Web |

Limites: rotas de autenticação 5–10/min por IP (`AUTH_RATE_LIMIT`), restantes 120/min (`RATE_LIMIT`).

### Exemplo — despesa partilhada 70/30
```http
POST /api/v1/transactions
{ "type":"EXPENSE", "amount":100, "date":"2026-12-08", "categoryId":"…restaurantes",
  "merchantName":"Tasca do Zé", "split": { "<tomas>":70, "<parceira>":30 } }
```
Resposta `201` com `splits: [{userId, percentage:70, amount:"70"}, {…30}]`.
