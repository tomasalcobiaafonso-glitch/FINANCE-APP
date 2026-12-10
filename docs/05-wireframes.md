# 5. Wireframes

> Os ecrãs Web *Visão geral*, *Movimentos*, *Acertos*, *Copiloto* e *Definições* estão implementados em `apps/web` (correr com `DEMO=1`). Abaixo, a estrutura de todos os ecrãs.

## 5.1 Mobile

```
┌───────── Início ─────────┐  ┌──── Novo movimento ─────┐  ┌──── Fotografar ─────────┐
│ Olá, Tomás               │  │          53,82 €         │  │ ✕                       │
│ [ Eu | Parceira | Conj.] │  │ [Comerciante (opcional)] │  │  ┌───────────────────┐  │
│                          │  │ (Supermercado)(Restaur.) │  │  │                   │  │
│ Saldo atual              │  │ (Combustível)(Farmácia)→ │  │  │   guia de         │  │
│ 18 420,55 €              │  │ Partilhada        [ ON ] │  │  │   enquadramento   │  │
│ Hoje −23,40 € · +0,00 €  │  │ [50/50][60/40][70/30]    │  │  │                   │  │
│ ┌────────┐ ┌────────┐    │  │   1    2    3            │  │  └───────────────────┘  │
│ │Receitas│ │Despesas│    │  │   4    5    6            │  │ Enquadre a fatura…      │
│ │5 850 € │ │3 210 € │    │  │   7    8    9            │  │          ( ◉ )          │
│ └────────┘ └────────┘    │  │   ,    0    ⌫            │  └─────────────────────────┘
│ ┌ Acertos ─────────────┐ │  │ [        Guardar       ] │  ┌──── Confirmar fatura ───┐
│ │Parceira deve 200 € … │ │  └──────────────────────────┘  │ Continente · 08/12/2026 │
│ └──────────────────────┘ │                                │ (mesmo ecrã de registo, │
│ ⚠ Restaurantes a 92%     │                                │  pré-preenchido; aviso  │
│                     (+)  │                                │  se confiança < 80%)    │
├──────────────────────────┤                                └─────────────────────────┘
│ Início Movim. (📷) Obj. Casal │  ← botão câmara central SEMPRE visível
└──────────────────────────┘
```

**Movimentos**: pesquisa fixa no topo, chips de filtro (Este mês · Despesas · Partilhadas · Com fatura), lista agrupada por dia com total diário; swipe ← apagar / → editar só nos próprios (nos do parceiro aparece 🔒).
**Objetivos**: cartões com anel de progresso, valor em falta, data prevista, botão "Contribuir".
**Casal**: acertos (pago/beneficiou/saldo), património conjunto, orçamento conjunto (barras), KPIs conjuntos.
**Mais**: património, investimentos (só consulta), arquivo, copiloto, definições (biometria, notificações, sair).

## 5.2 Web

```
┌──────────┬──────────────────────────────────────────────────────────────────────┐
│ € Fin.C. │ Dezembro 2026                     [Pessoal|Parceira·leitura|Conjunta] [📷 Novo] │
│          │ Olá, Tomás                                                          │
│ Visão    │ ┌ Património líquido ─┐ ┌ Receitas ──┐ ┌ Despesas ──┐                 │
│ Movim.   │ │ 142 300 €  ↗18,4%   │ │ 5 850,00 € │ │ 3 210,40 € │                 │
│ Acertos  │ │ ╱‾‾‾‾ área 12m      │ ├ Poupança ──┤ ├ Investido ─┤                 │
│ Orçam.   │ └─────────────────────┘ └────────────┘ └────────────┘                 │
│ Objet.   │ ┌ Receitas e despesas por mês (barras) ────────┐ ┌ Acertos ────────┐  │
│ Patrim.  │ │ ▇▅ ▇▅ ▇▅ ▇▅ ▇▅ ▇▅ █▅ ▇█ ▇▅ ▇▅ ▇▅ ▇▅           │ │ Parceira deve…  │  │
│ Invest.  │ └──────────────────────────────────────────────┘ ├ Alertas ────────┤  │
│ Arquivo  │ ┌ Orçamento ────┐ ┌ Objetivos ─────┐ ┌ Indicadores ──┐               │
│ Copiloto │ │ Super  ▇▇▇▇░ 82% │ Casa ▇▇░░ 31% │ │ Poup. 38% FIRE 13% │          │
│ Relat.   │ └───────────────┘ └───────────────┘ └───────────────┘               │
│ Defin.   │                                                                     │
└──────────┴──────────────────────────────────────────────────────────────────────┘
```

| Ecrã Web | Conteúdo |
|---|---|
| Movimentos | tabela virtualizada, filtros (data, categoria, comerciante, valor, documento, partilhada), edição inline, ações em massa (recategorizar), importação CSV bancário |
| Acertos | saldo, decomposição por pessoa, histórico de acertos, lista de partilhadas do período |
| Orçamentos | grelha categoria × mês (planeado/real/desvio), copiar mês anterior, alertas 80/90/100 configuráveis |
| Objetivos | cartões + simulador ("se pouparmos 800 €/mês → atingimos em …") |
| Património | ativos / passivos, evolução mensal e anual, detalhe de crédito habitação (Euribor + spread, amortização) |
| Investimentos | posições, alocação (barra segmentada), rentabilidade, CAGR, XIRR, drawdown, dividendos |
| Arquivo | grelha de miniaturas, pesquisa por data/categoria/comerciante/valor/texto OCR, garantias a expirar |
| Copiloto | chat + sugestões + "mostrar dados" (tabela por trás de cada resposta) |
| Relatórios | mensal/trimestral/anual → PDF, CSV, Excel |
| Definições | edição mútua ON/OFF, categorias (drag & drop), KPIs e metas, layouts de dashboard, automações (regras), MFA, sessões ativas, exportar todos os dados (RGPD) |
