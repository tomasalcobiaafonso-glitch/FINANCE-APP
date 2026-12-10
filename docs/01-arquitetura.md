# 1. Arquitetura da solução

## 1.1 Princípios

| Princípio | Decisão |
|---|---|
| **Não é um banco** | Nenhuma integração de pagamentos. Só leitura/registo. Reduz âmbito regulatório (sem PSD2/AISP na v1). |
| **Backend decide permissões** | Matriz única em `packages/domain/src/permissions.ts`, usada pela API (guard) e pelas UIs (esconder ações). |
| **Defesa em profundidade** | Permissões na API + Row-Level Security no PostgreSQL por agregado + auditoria append-only. |
| **Dinheiro em Decimal/cêntimos** | `Decimal(14,2)` na BD, inteiros (cêntimos) no domínio. Nunca `float`. |
| **Domínio partilhado** | Regras de negócio (acertos, orçamentos, KPIs, XIRR, OCR) em TypeScript puro, testadas, usadas por API, Web e Mobile. |
| **Mobile = registo rápido; Web = administração** | A plataforma vem do `client_id` do token, não de um header livre. |
| **Dados na UE** | Todos os recursos Azure em *West Europe* / *Sweden Central* (RGPD). |

## 1.2 Visão geral

```mermaid
flowchart LR
  subgraph Clientes
    M[App Mobile<br/>Expo / React Native]
    W[Web App<br/>Next.js 15 + Auth.js]
  end
  subgraph Azure["Azure — West Europe"]
    FD[Front Door + WAF]
    API[API NestJS<br/>Container Apps]
    WK[Worker<br/>jobs: OCR, snapshots, alertas, relatórios PDF]
    PG[(PostgreSQL Flexible Server<br/>RLS + PITR)]
    RD[(Azure Cache for Redis<br/>filas BullMQ + cache)]
    BL[(Blob Storage<br/>faturas — privado, SAS 5 min)]
    DI[Document Intelligence<br/>prebuilt-receipt]
    AOAI[Azure OpenAI<br/>GPT-5 Vision + Copiloto]
    KV[Key Vault<br/>segredos + chave AES]
    MON[App Insights + Log Analytics]
  end
  M -->|HTTPS JWT client=mobile| FD
  W -->|SSR + Server Actions| FD
  FD --> API
  FD --> W
  API --> PG & RD & BL
  API -->|enfileira| RD --> WK
  WK --> DI & AOAI & PG & BL
  API --> AOAI
  API & WK -.-> KV & MON
```

## 1.3 Componentes

| Componente | Tecnologia | Responsabilidade |
|---|---|---|
| `apps/mobile` | Expo SDK 52, Expo Router, TanStack Query, SecureStore, LocalAuthentication, Camera | Registo rápido, OCR, consulta, biometria |
| `apps/web` | Next.js 15 (App Router, RSC), Tailwind v4, componentes estilo shadcn, Recharts, Auth.js v5 | Dashboards, configuração, relatórios, copiloto |
| `apps/api` | NestJS 10, Zod, Prisma 6, jose (JWT), argon2id, otplib (TOTP) | REST `/api/v1`, permissões, auditoria |
| `apps/worker` *(fase 2)* | NestJS + BullMQ | OCR assíncrono, snapshots mensais de património, alertas de orçamento, recorrências, PDFs |
| `packages/domain` | TypeScript puro + Vitest | Regras de negócio partilhadas |
| `packages/db` | Prisma schema, migrações SQL, seed | Modelo de dados |

## 1.4 Fluxos críticos

### Registo de despesa (< 10 s)
1. Toque no **+** (ou no botão central de câmara).
2. Teclado numérico grande → valor.
3. Toque numa categoria (chips ordenados por frequência de uso; comerciante conhecido pré-seleciona).
4. *Guardar* → `POST /transactions` com atualização otimista. Conta, data e divisão vêm das predefinições.

### Fotografar Fatura
```mermaid
sequenceDiagram
  participant U as Utilizador
  participant M as Mobile
  participant A as API
  participant B as Blob
  participant D as Doc Intelligence
  participant G as GPT-5 Vision
  U->>M: Fotografa
  M->>M: Redimensiona 1600px, JPEG 75%
  M->>A: POST /documents/scan (multipart)
  A->>A: SHA-256 → deteta duplicados
  A->>B: upload privado households/{hid}/users/{uid}/aaaa/mm/uuid.jpg
  A->>D: prebuilt-receipt (locale pt-PT)
  alt confiança < 0.8 ou campos em falta
    A->>G: imagem + texto OCR → JSON estrito
  end
  A->>A: categoria sugerida (histórico do casal → dicionário PT)
  A-->>M: rascunho {valor, data, comerciante, IVA, categoria}
  U->>M: valida / corrige
  M->>A: POST /transactions {documentIds:[...], source: OCR}
```
Em produção o OCR corre no worker (resposta imediata com `ocrStatus=PROCESSING` + push quando pronto) se demorar > 4 s.

### Acertos entre o casal
`net(u) = Σ pago(u) − Σ parte(u) + acertos enviados − acertos recebidos`. O algoritmo guloso produz a lista mínima de transferências ("A Parceira deve 200 € ao Tomás"). Registar um acerto **não move dinheiro**: cria um `Settlement`.

### Copiloto IA
O LLM **nunca gera SQL nem escreve dados**. Escolhe ferramentas só de leitura (`sum_transactions`, `list_transactions`, `monthly_summary`, `goal_status`, `net_worth_growth`, `subscriptions`, `spending_anomalies`) com argumentos validados; a API aplica permissões e RLS. As chamadas ficam registadas em `AiMessage.toolCalls` para auditoria. Dados enviados ao modelo: só agregados/linhas necessárias, nunca IBAN.

## 1.5 Permissões

| Ação | Próprios dados | Dados do parceiro (Mobile) | Dados do parceiro (Web) |
|---|---|---|---|
| Ver | ✅ | ✅ | ✅ |
| Criar/editar/apagar | ✅ | ❌ sempre | ❌ por defeito · ✅ com "Permitir edição mútua" |
| Configurar (categorias, KPIs, layouts, automações, orçamentos, metas) | Web apenas | — | — |
| Contribuir para objetivo conjunto | ✅ | ✅ | ✅ |

Implementação: `can()` no domínio → `PolicyService.assert()` na API → `@WebOnly()` para configuração → RLS na BD. Testado em `apps/api/test/e2e.smoke.ts`.

## 1.6 Decisões e alternativas

| Tema | Escolha | Porquê |
|---|---|---|
| Auth | Auth.js (Web) + tokens próprios da API (Mobile) | Auth.js é orientado a browser; o mobile precisa de JWT curto (15 min) + refresh rotativo no Keychain. |
| Multi-tenant | `householdId` em todas as tabelas + RLS | Preparado para vender a outros casais sem reescrita. |
| Filas | BullMQ/Redis | Simples, observável; Service Bus se escala exigir. |
| Hosting | Azure Container Apps | Escala a zero em staging, revisões blue/green, sem gerir K8s. |
| PDF | Playwright no worker a imprimir a página de relatório da Web | Um só template (React) para ecrã e PDF. |
