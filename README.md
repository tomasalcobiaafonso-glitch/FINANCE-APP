# Finanças Casal

Plataforma de gestão financeira pessoal e patrimonial para um casal em Portugal.
**Não é um banco**: não faz pagamentos nem transferências. Regista, organiza, analisa e visualiza.

![Dashboard Web](docs/img/dashboard-web.png)

## Documentação

| # | Documento |
|---|---|
| 1 | [Arquitetura da solução](docs/01-arquitetura.md) — componentes, fluxos (OCR, acertos, copiloto), permissões, decisões |
| 2 | [Modelo de dados](docs/02-modelo-dados.md) — ER, regras, índices · [schema.prisma](packages/db/prisma/schema.prisma) · [SQL](packages/db/prisma/migrations) |
| 3 | [APIs REST](docs/03-api.md) |
| 4 | [Design System](docs/04-design-system.md) |
| 5 | [Wireframes](docs/05-wireframes.md) |
| 6 | [Plano de desenvolvimento e roadmap](docs/06-roadmap.md) |
| 7 | [Testes, backups, escalabilidade e segurança](docs/07-qualidade-operacao.md) |
| 8 | [Deploy Azure + TestFlight/Play](docs/08-deploy.md) |

## Estrutura

```
financas-casal/
├── apps/
│   ├── api/                 NestJS — REST /api/v1
│   │   ├── src/auth/        registo, convite, login argon2id, 2FA TOTP, refresh rotativo, recuperação de password
│   │   ├── src/common/      PolicyService (permissões), auditoria, erros Zod
│   │   ├── src/security/    AES-256-GCM para campos sensíveis
│   │   ├── src/transactions/  receitas, despesas, transferências, divisões
│   │   ├── src/settlements/   acertos entre o casal
│   │   ├── src/budgets/ goals/ networth/ investments/ dashboards/
│   │   ├── src/documents/   upload Blob + OCR (Azure Document Intelligence → GPT-5 Vision)
│   │   ├── src/copilot/     copiloto IA com ferramentas só de leitura
│   │   ├── src/exports/     CSV / Excel
│   │   ├── src/notifications/ mail/ health/   alertas + push Expo, email (ACS), sonda
│   │   └── test/            e2e.smoke.ts (28) · e2e.fase1.ts (69) · fakes de OCR/LLM · fixtures
│   ├── web/                 Next.js 15 + Tailwind v4 + componentes estilo shadcn + Auth.js (e2e/ Playwright)
│   └── mobile/              Expo (React Native) — registo rápido, Fotografar Fatura, biometria, push (eas.json)
├── packages/
│   ├── domain/              regras de negócio puras + 19 testes (Vitest)
│   └── db/                  Prisma schema, migrações (incl. RLS), seed PT-PT
├── infra/                   Bicep (staging/prod), Dockerfiles API/Web, role SQL da aplicação
├── scripts/                 ci-start-api.sh
├── docs/
└── .github/workflows/       ci.yml (testes + deploy) · mobile.yml (EAS)
```

## Arrancar localmente

```bash
pnpm install                               # node-linker=hoisted (exigido pelo Expo/Metro); React 19 na raiz, React 18 em apps/mobile
docker compose up -d                       # PostgreSQL 16, Azurite (Blob), Redis
cp .env.example .env
pnpm --filter @fc/db exec prisma migrate deploy
pnpm --filter @fc/db seed                  # casal demo + categorias PT
psql "$DATABASE_URL" -f infra/db-app-role.sql   # role sem BYPASSRLS para a API

# API (porta 4000) — usar a role fc_app para que o RLS se aplique
pnpm --filter @fc/api build
DATABASE_URL=postgresql://fc_app:fc_app@localhost:5432/financas node --require tsx/cjs apps/api/dist/apps/api/src/main.js

# Web (porta 3000) — login real contra a API; DEMO=1 mostra a UI com dados de exemplo, sem backend
AUTH_SECRET=dev-web API_URL=http://localhost:4000/api/v1 pnpm --filter @fc/web dev
# Utilizadores do seed: tomas@example.pt / parceira@example.pt — password Password!123

# Mobile
EXPO_PUBLIC_API_URL=http://<ip-local>:4000/api/v1 pnpm --filter @fc/mobile dev
```

## Testes

```bash
pnpm --filter @fc/domain test                       # unitários do domínio (19)
# E2E — com Azurite, os fakes de OCR/LLM e a API a correr (ver scripts/ci-start-api.sh e a CI):
pnpm --filter @fc/api fakes &                       # Azure Document Intelligence (4300) e OpenAI (4301) simulados
API_URL=http://localhost:4000/api/v1 SETUP_DATABASE_URL=$DATABASE_URL pnpm --filter @fc/api e2e:smoke   # 28
API_URL=http://localhost:4000/api/v1 SETUP_DATABASE_URL=$DATABASE_URL MAIL_OUTBOX_DIR=.outbox pnpm --filter @fc/api e2e:fase1   # 69
MOBILE_IT_API_URL=http://localhost:4000/api/v1 pnpm --filter @fc/mobile test   # 6
WEB_URL=http://localhost:3000 MAIL_OUTBOX_DIR=.outbox pnpm --filter @fc/web e2e   # 30 (Playwright)
```

## Estado

* **Fase 0** (fundações) e **fase 1** (MVP diário) concluídas no código — ver [roadmap](docs/06-roadmap.md).
* Falta, por depender das vossas contas: primeiro deploy Azure e builds TestFlight/Play — passo a passo em [08-deploy.md](docs/08-deploy.md).
* Próximo: fase 2 (património, investimentos, recorrências, relatórios PDF, dashboards configuráveis). Ecrãs Web *Objetivos, Património, Investimentos* continuam especificados nos wireframes (as APIs existem).
