# 4. Design System — "Calmo e rápido"

Inspiração: a clareza numérica da **Revolut**, a densidade informativa da **Monarch Money**, a leveza visual da **Copilot Money** e a tipografia/neutros da **Notion**. Um só sistema de tokens para Web (`apps/web/app/globals.css`) e Mobile (`apps/mobile/lib/theme.ts`).

## 4.1 Princípios
1. **O número é o herói.** Valores grandes, `tabular-nums`, sem decoração à volta.
2. **Neutros quentes, uma cor de ação.** Cinzento-pedra + índigo. A cor só aparece quando significa algo.
3. **Estado nunca só por cor.** Sempre ícone + texto ("92% · Perto do limite").
4. **Densidade progressiva.** Mobile mostra 1 número por cartão; Web permite tabelas e gráficos densos.
5. **Velocidade percebida.** Atualizações otimistas, skeletons em vez de spinners, transições ≤ 200 ms.

## 4.2 Tokens

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `bg` | `#f7f7f5` | `#0f0f10` | fundo da app |
| `surface` | `#ffffff` | `#191919` | cartões |
| `surface-2` | `#f1f1ef` | `#222222` | inputs, hover, chips |
| `border` | `#e7e5e4` | `#2e2e2e` | divisórias 1px |
| `ink` / `ink-2` / `ink-3` | `#191919` / `#666` / `#9c9c9c` | `#efefef` / `#9c9c9c` / `#6b6b6b` | texto |
| `brand` | `#4f46e5` | `#818cf8` | ação primária, foco |
| `positive` | `#0a7d32` | `#34c56a` | receitas, objetivo atingido |
| `warning` | `#b26b00` | — | orçamento 80–99% |
| `negative` | `#c62828` | `#ff6b6b` | orçamento excedido |
| `series-1..3` | `#257de0` `#f47230` `#00b894` | `#338ced` `#e76624` `#00a888` | gráficos (ordem fixa, validada para daltonismo) |

**Espaçamento**: escala de 4 px (4, 8, 12, 16, 20, 24, 32, 48). **Raio**: 8 (inputs), 12 (botões), 16 (cartões), 999 (chips). **Sombra**: só `0 1px 2px rgb(0 0 0 / .04)` nos cartões; modais `0 10px 30px rgb(0 0 0 / .12)`.

## 4.3 Tipografia (Inter / SF Pro no iOS)
| Estilo | Tamanho/peso | Uso |
|---|---|---|
| Hero | 40/700 (mobile) · 30/600 (web) | saldo, património |
| H1 | 24/600, tracking −0.01em | título de página |
| H2 | 18/600 | cartão |
| Body | 15/400 | texto |
| Small | 13/400 `ink-2` | legendas, metadados |
| Numérico | `font-variant-numeric: tabular-nums` | todos os valores |

Formatação: `Intl.NumberFormat('pt-PT', {currency:'EUR'})` → `1 234,56 €`; datas `08 dez`; percentagens `31,3%`.

## 4.4 Componentes
`Button` (primary/secondary/ghost × sm/md/lg) · `Card` · `Stat` (título, valor, delta) · `Progress` (ok/warning/danger/exceeded + texto) · `Badge` · `ViewSwitcher` (Pessoal/Parceiro·leitura/Conjunta) · `CategoryChip` · `AmountKeypad` · `TransactionRow` (ícones: 👥 partilhada, 📎 documento, 🔒 só leitura) · `EmptyState` · `Sheet` (mobile) / `Dialog` (web) · `Toast` · `ChartTooltip`.
Na Web os componentes seguem a API do shadcn/ui (`cva` + `tailwind-merge`) para se poderem substituir pelos oficiais com `npx shadcn add`.

## 4.5 Gráficos
* Receitas vs despesas: barras agrupadas, 2 séries, legenda + tooltip, raio 4 px no topo, 2 px entre barras.
* Património: área de uma série com crosshair, sem legenda.
* Alocação de ativos: barra horizontal segmentada (não donut) com rótulos diretos.
* Nunca dois eixos Y; cores atribuídas à entidade (Receitas é sempre `series-1`).

## 4.6 Movimento e háptica
Mobile: `selection` em cada tecla do teclado numérico, `success` ao guardar, `impact medium` no botão da câmara. Animações com `react-native-reanimated` (fase 2), duração 150–250 ms, easing `cubic-bezier(.2,.8,.2,1)`.

## 4.7 Acessibilidade
Contraste AA para texto; alvos de toque ≥ 44 pt; `aria-live` no copiloto; `role=progressbar` nas barras; suporte a Dynamic Type; modo escuro selecionado (não invertido).
