# 6. Plano de desenvolvimento e roadmap

Equipa de referência: 1 full-stack sénior (ou 2 em part-time). Sprints de 2 semanas.

| Fase | Duração | Entregáveis | Critério de saída |
|---|---|---|---|
| **0 — Fundações** ✅ *(este repositório)* | 2 sem | monorepo, schema + migrações + RLS, domínio testado, API base (auth, movimentos, acertos, orçamentos, objetivos, património, KPIs, OCR, copiloto, exportações), Web demo, Mobile base, CI | testes verdes, E2E de permissões verde |
| **1 — MVP diário** | 6 sem | refresh tokens + recuperação de password, MFA no onboarding, CRUD completo de contas/categorias, lista de movimentos mobile (FlashList), edição, OCR em produção (Azure), arquivo, orçamento mensal + alertas push, deploy Azure (staging/prod), TestFlight/Play interno | o casal usa diariamente durante 2 semanas; registo médio < 10 s |
| **2 — Património e casal** | 6 sem | ativos/passivos, crédito habitação, investimentos (cotações diárias), snapshots mensais, dashboard de casal completo, despesas recorrentes, worker BullMQ, relatórios PDF, dashboards configuráveis (drag & drop) | substituição total das folhas Excel |
| **3 — Inteligência** | 4 sem | copiloto com memória por conversa, deteção de subscrições e anomalias, previsões (média móvel + sazonalidade), regras de automação, importação de extratos CSV/OFX dos bancos PT | ≥ 80% das perguntas do enunciado respondidas corretamente (suite de avaliação) |
| **4 — Polimento premium** | 4 sem | modo escuro, widgets iOS/Android ("gastos de hoje"), atalhos Siri/Shortcuts, offline-first (fila local), animações, onboarding guiado, acessibilidade AA | NPS do casal ≥ 9 |

## Roadmap de produto (pós-v1)
* **v1.x** — e-Fatura: importação das faturas da AT (com NIF) para reconciliação; cálculo de deduções IRS (saúde, educação, habitação).
* **v2** — Open Banking (agregação PSD2 via fornecedor licenciado — ex.: agregador AISP) para importar movimentos automaticamente; continua sem iniciar pagamentos.
* **v2** — Planeamento: simulador FIRE, cenários de compra de casa (LTV, taxa de esforço), comparação de créditos.
* **v3** — Multi-agregado comercial: planos, faturação, onboarding self-service, partilha com contabilista (só leitura).

## Riscos principais
| Risco | Mitigação |
|---|---|
| OCR falha em talões térmicos gastos | 2.º passo GPT Vision + edição rápida; métricas de correção por comerciante |
| Custos de IA | Doc Intelligence primeiro (≈ 0,01 €/página), Vision só em fallback; limites por utilizador |
| Disciplina de registo | < 10 s, OCR, recorrências automáticas, widget, lembrete diário opcional |
| Dados sensíveis | RLS, encriptação, MFA, biometria, auditoria, dados na UE, backups encriptados |
