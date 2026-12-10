# Finanças Casal

App privada para duas pessoas registarem e acompanharem o dinheiro da casa.
**Não é um banco**: não faz pagamentos. Regista, organiza e mostra.

* **Registo rápido**: botão **+** em qualquer ecrã → valor, loja (a categoria é sugerida), *Guardar*. "Guardar e outra", "Anular".
* **Faturas**: fotografia ou PDF guardado como cópia digital, ligado ao movimento e pesquisável (sem leitura automática).
* **Orçamentos** por mês com avisos aos 80 / 90 / 100 % (notificação no telemóvel) e **objetivos** com contribuições de um toque.
* App **instalável no Android** (PWA) — sem lojas. Corre num computador de casa e só é acessível pela VPN **Tailscale**.

<p>
  <img src="docs/img/app-inicio.png" width="240" alt="Início">
  <img src="docs/img/app-novo-movimento.png" width="240" alt="Novo movimento">
  <img src="docs/img/app-objetivos.png" width="240" alt="Objetivos">
</p>

## Instalar em casa

Guia completo: **[docs/08-instalacao-casa.md](docs/08-instalacao-casa.md)**. Em resumo:

```bash
git clone … financas-casal && cd financas-casal
./scripts/instalar.sh          # cria .env com segredos, constrói e arranca (Docker)
tailscale serve --bg 3000      # HTTPS dentro da VPN → https://<computador>.<tailnet>.ts.net
```

No Android: Tailscale ligado → Chrome → endereço acima → ⋮ → **Instalar app**.
A primeira pessoa cria a conta em */registar*; a segunda recebe um convite (Definições). O registo fecha depois da primeira conta.

## Estrutura

```
financas-casal/
├── apps/
│   ├── api/                 NestJS — REST /api/v1 (auth + 2FA, movimentos, faturas em disco, orçamentos, objetivos, Web Push)
│   │   └── test/            e2e.smoke.ts · e2e.fase1.ts · fixtures
│   └── web/                 Next.js 15 (PWA): manifest, service worker, ecrãs móveis; e2e/ Playwright num Pixel emulado
├── packages/
│   ├── domain/              regras de negócio puras (Vitest)
│   └── db/                  Prisma schema, migrações (com RLS), seed de demonstração
├── infra/                   Dockerfiles, migrate.sh, backup.sh, role SQL da aplicação (sem BYPASSRLS)
├── scripts/                 instalar.sh · start-api-test.sh
├── docker-compose.yml       db + migrate + api + web + backup
└── docs/
```

## Desenvolvimento

```bash
pnpm install
# PostgreSQL 16 local (ou: docker compose up -d db)
export SETUP_DATABASE_URL=postgresql://fc:fc@localhost:5432/financas APP_DATABASE_URL=postgresql://fc_app:fc_app@localhost:5432/financas
DATABASE_URL=$SETUP_DATABASE_URL pnpm --filter @fc/db exec prisma migrate deploy
DATABASE_URL=$SETUP_DATABASE_URL pnpm --filter @fc/db seed      # casal demo: tomas@example.pt / parceira@example.pt — Password!123
psql "$SETUP_DATABASE_URL" -f infra/db-app-role.sql

pnpm --filter @fc/api build && MAIL_OUTBOX_DIR=.outbox scripts/start-api-test.sh     # API em :4000
AUTH_SECRET=dev-web API_URL=http://localhost:4000/api/v1 pnpm --filter @fc/web dev   # app em :3000
```

## Testes

```bash
pnpm --filter @fc/domain test                                              # unitários do domínio
API_URL=http://localhost:4000/api/v1 pnpm --filter @fc/api e2e:smoke       # RLS, permissões, orçamentos
API_URL=http://localhost:4000/api/v1 MAIL_OUTBOX_DIR=.outbox pnpm --filter @fc/api e2e:fase1   # auth, 2FA, faturas, alertas, push
WEB_URL=http://localhost:3000 MAIL_OUTBOX_DIR=.outbox pnpm --filter @fc/web e2e                # a app num telemóvel emulado
```

A CI (`.github/workflows/ci.yml`) corre tudo isto e constrói as imagens Docker.

> Os documentos `docs/01`–`07` descrevem o desenho original, mais amplo (Azure, app nativa, OCR, acertos, património).
> A versão instalada é a simplificada descrita acima; as tabelas e APIs dessas funcionalidades continuam na base de dados, mas sem ecrãs.
