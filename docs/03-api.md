# 3. API REST — `/api/v1`

Autenticação: `Authorization: Bearer <JWT 15 min>` com claims `sub`, `hid` (agregado), `plt` (WEB|MOBILE), `amr` (pwd, mfa).
Erros: `401` sem token · `403` sem permissão (mensagem em PT) · `404` inexistente ou de outro agregado · `422` validação (Zod, com `issues[]`).
Paginação: cursor (`?cursor=<id>&limit=50` → `nextCursor`). Vistas: `?view=personal|partner|joint`.

| Método | Rota | Descrição | Plataforma |
|---|---|---|---|
| POST | `/auth/login` | `{email,password,clientId}` → tokens ou `{mfaRequired, mfaToken}` (5/min) | ambas |
| POST | `/auth/mfa/verify` | TOTP ou código de recuperação | ambas |
| POST | `/auth/mfa/enroll` | gera segredo TOTP + 10 códigos de recuperação | ambas |
| POST | `/auth/refresh` · `/auth/logout` · `/auth/password/forgot` · `/auth/password/reset` | *(fase 1)* | ambas |
| POST | `/auth/devices` | regista passkey/biometria do dispositivo *(fase 2)* | mobile |
| GET | `/me` | utilizador, parceiro, definições do agregado | ambas |
| PATCH | `/household/settings` | `allowMutualEdit`, divisão por defeito | **Web** |
| GET/POST | `/categories` | árvore de categorias / criar | GET ambas · POST **Web** |
| GET/POST | `/accounts` | contas (IBAN nunca devolvido em claro) | ambas |
| GET | `/transactions` | filtros: `from,to,type,categoryId,merchant,minAmount,maxAmount,q,shared,hasDocument` | ambas |
| POST | `/transactions` | criar (com `split`, `documentIds`, `location`) | ambas |
| PATCH/DELETE | `/transactions/:id` | só dono; parceiro só na Web com edição mútua | ambas |
| GET | `/settlements/balance` | pago / beneficiou / saldo / dívidas + frase | ambas |
| POST | `/settlements` | registar acerto efetuado | ambas |
| GET | `/budgets` · `/budgets/:id/status` | planeado, real, desvio, %, nível | ambas |
| POST | `/budgets` | criar orçamento mensal/anual | **Web** |
| GET | `/goals` | com `%`, valor em falta, data prevista, mensalidade necessária | ambas |
| POST | `/goals` · `/goals/:id/contributions` | criar (**Web**) · contribuir (ambas) | |
| GET | `/net-worth` · `/net-worth/history` | ativos, passivos, líquido; evolução e crescimento 12 m | ambas |
| GET | `/investments/portfolio` · `/investments/:id` | posições, rentabilidade, XIRR, drawdown, alocação | ambas |
| GET | `/dashboards/daily` · `monthly` · `kpis` · `couple` | dashboards | ambas |
| PUT | `/dashboards/layouts/:dashboard` | layout de widgets | **Web** |
| POST | `/documents/scan` | multipart `file` → OCR → rascunho | ambas |
| GET | `/documents` · `/documents/:id/url` | pesquisa no arquivo · SAS de 5 min | ambas |
| POST | `/copilot/ask` | `{question, threadId?}` → resposta + ferramentas usadas (20/min) | ambas |
| GET | `/exports/transactions` | `format=csv|xlsx`, `period=month|quarter|year` | ambas |
| POST | `/exports/reports` | relatório PDF mensal/trimestral/anual (assíncrono) *(fase 2)* | Web |

### Exemplo — despesa partilhada 70/30
```http
POST /api/v1/transactions
{ "type":"EXPENSE", "amount":100, "date":"2026-12-08", "categoryId":"…restaurantes",
  "merchantName":"Tasca do Zé", "split": { "<tomas>":70, "<parceira>":30 } }
```
Resposta `201` com `splits: [{userId, percentage:70, amount:"70"}, {…30}]`.
