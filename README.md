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

## Estrutura

```
financas-casal/
├── apps/
│   ├── api/                 NestJS — REST /api/v1
│   │   ├── src/auth/        login argon2id, MFA TOTP, JWT, guard (plataforma WEB/MOBILE)
│   │   ├── src/common/      PolicyService (permissões), auditoria, erros Zod
│   │   ├── src/security/    AES-256-GCM para campos sensíveis
│   │   ├── src/transactions/  receitas, despesas, transferências, divisões
│   │   ├── src/settlements/   acertos entre o casal
│   │   ├── src/budgets/ goals/ networth/ investments/ dashboards/
│   │   ├── src/documents/   upload Blob + OCR (Azure Document Intelligence → GPT-5 Vision)
│   │   ├── src/copilot/     copiloto IA com ferramentas só de leitura
│   │   ├── src/exports/     CSV / Excel
│   │   └── test/e2e.smoke.ts  28 verificações E2E (permissões, acertos, RLS…)
│   ├── web/                 Next.js 15 + Tailwind v4 + componentes estilo shadcn + Auth.js
│   └── mobile/              Expo (React Native) — registo rápido, Fotografar Fatura, biometria
├── packages/
│   ├── domain/              regras de negócio puras + 19 testes (Vitest)
│   └── db/                  Prisma schema, migrações (incl. RLS), seed PT-PT
├── infra/                   Bicep (Azure), Dockerfile, role SQL da aplicação
├── docs/
└── .github/workflows/ci.yml
```

## Arrancar localmente

```bash
pnpm install
docker compose up -d                       # PostgreSQL 16, Azurite (Blob), Redis
cp .env.example .env
pnpm --filter @fc/db exec prisma migrate deploy
pnpm --filter @fc/db seed                  # casal demo + categorias PT
psql "$DATABASE_URL" -f infra/db-app-role.sql   # role sem BYPASSRLS para a API

# API (porta 4000) — usar a role fc_app para que o RLS se aplique
pnpm --filter @fc/api build
DATABASE_URL=postgresql://fc_app:fc_app@localhost:5432/financas node --require tsx/cjs apps/api/dist/apps/api/src/main.js

# Web (porta 3000) — DEMO=1 mostra a UI com dados de exemplo, sem backend
DEMO=1 AUTH_SECRET=dev pnpm --filter @fc/web dev

# Mobile
EXPO_PUBLIC_API_URL=http://<ip-local>:4000/api/v1 pnpm --filter @fc/mobile dev
```

## Testes

```bash
pnpm --filter @fc/domain test              # unitários do domínio
# E2E (com a API a correr):
API_URL=http://localhost:4000/api/v1 SETUP_DATABASE_URL=$DATABASE_URL pnpm --filter @fc/api exec tsx test/e2e.smoke.ts
```

## Estado

Fase 0 (fundações) concluída: ver [roadmap](docs/06-roadmap.md). Ecrãs Web *Orçamentos, Objetivos, Património, Investimentos, Arquivo, Relatórios* e as listas mobile estão especificados nos wireframes e são as próximas entregas (as APIs já existem).
