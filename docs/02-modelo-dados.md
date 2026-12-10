# 2. Modelo de dados

Esquema completo: [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma) · SQL gerado: [`migrations/0001_init`](../packages/db/prisma/migrations/0001_init/migration.sql) · RLS, auditoria, pesquisa: [`0002_rls_audit_search`](../packages/db/prisma/migrations/0002_rls_audit_search/migration.sql).

## 2.1 Diagrama entidade-relação (simplificado)

```mermaid
erDiagram
  Household ||--|{ User : membros
  Household ||--o{ Category : tem
  User ||--o{ FinancialAccount : possui
  User ||--o{ Transaction : regista
  Transaction }o--|| Category : classificada
  Transaction }o--o| FinancialAccount : conta
  Transaction }o--o| Merchant : comerciante
  Transaction ||--o{ TransactionSplit : divisao
  Transaction ||--o{ TransactionDocument : anexos
  Document ||--o{ TransactionDocument : ""
  Household ||--o{ Settlement : acertos
  Budget ||--|{ BudgetLine : linhas
  BudgetLine }o--|| Category : ""
  Goal ||--o{ GoalContribution : contribuicoes
  User ||--o{ Asset : ativos
  User ||--o{ Liability : passivos
  Liability }o--o| Asset : garantia
  User ||--o{ InvestmentHolding : posicoes
  InvestmentHolding ||--o{ InvestmentTransaction : operacoes
  Household ||--o{ NetWorthSnapshot : historico
  Household ||--o{ AuditLog : auditoria
  User ||--o{ AiThread : copiloto
```

## 2.2 Regras transversais

* **Propriedade**: todas as entidades de domínio têm `ownerId`, `householdId`, `createdAt`, `updatedAt`. Entidades financeiras têm `deletedAt` (soft delete, purga após 30 dias).
* **Valores**: `amount` sempre positivo; o sinal vem de `type`. `amountBase` = valor na moeda base (EUR) para agregações.
* **Partilha**: `isShared=true` ⇒ `TransactionSplit` com percentagens que somam 100 (trigger diferido na BD). `paidById` = quem pagou; `splits` = quem beneficiou.
* **Subcategorias**: `Category.parentId` (2 níveis). Orçamentos numa categoria-pai incluem as filhas.
* **Comerciantes**: `Merchant.normalizedName` único por agregado; `defaultCategoryId` aprende com a última escolha → sugestões OCR.
* **Património conjunto**: `ownershipPct` em ativos/passivos (ex.: casa 50/50). `NetWorthSnapshot.ownerId = null` ⇒ snapshot do casal.
* **Encriptação de campos**: `ibanEnc`, `mfaSecretEnc` com AES-256-GCM (`v1.iv.tag.ct`), chave no Key Vault.
* **Auditoria**: `AuditLog` append-only (trigger bloqueia UPDATE/DELETE + `REVOKE` à role da app).

## 2.3 Índices principais

| Consulta | Índice |
|---|---|
| Lista de movimentos recentes | `(householdId, date DESC)`, `(householdId, ownerId, date DESC)` |
| Orçamento por categoria/mês | `(householdId, categoryId, date)` |
| Pesquisa comerciante/OCR | GIN trigram em `Merchant.normalizedName`, `Document.searchText`, `Document.merchantName`, `Transaction.description` |
| Dashboards | vista materializada `monthly_totals` (refresh concorrente a cada 5 min ou por evento) |

## 2.4 Volumetria esperada
Um casal: ~3 000 movimentos/ano, ~1 500 documentos/ano (~450 MB/ano em blobs). 20 anos ≈ 60 k linhas: trivial para PostgreSQL. O desenho aguenta 100 k agregados (~300 M movimentos) com particionamento por `householdId` hash se necessário.
