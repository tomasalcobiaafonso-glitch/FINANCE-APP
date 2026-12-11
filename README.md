# Finanças Casal

App privada para duas pessoas registarem e acompanharem o dinheiro da casa — **sem servidor, sem contas, sem mensalidades**.

* **No telemóvel (Android):** cada um tem a sua app. Regista despesas e receitas em segundos e guarda uma fotografia ou o PDF da fatura. Funciona sem internet. Os dados ficam só nesse telemóvel.
* **No PC:** vê os números de cada um e dos dois juntos: resumo do mês, gráficos, orçamentos com alertas, objetivos de poupança e todas as faturas.
* **Passar os dados:** no telemóvel, botão **Exportar** → um ficheiro `.zip` → email para si próprio → arrastar para o PC.

<p>
  <img src="docs/img/telemovel-inicio.png" width="200" alt="Telemóvel — início">
  <img src="docs/img/telemovel-novo.png" width="200" alt="Telemóvel — novo movimento">
  <img src="docs/img/telemovel-exportar.png" width="200" alt="Telemóvel — exportar">
</p>
<p><img src="docs/img/pc-resumo-juntos.png" width="640" alt="PC — resumo dos dois"></p>

**Endereços:**
* Telemóvel: https://tomasalcobiaafonso-glitch.github.io/FINANCE-APP/telemovel/ → Chrome → ⋮ → *Instalar app*
* PC: https://tomasalcobiaafonso-glitch.github.io/FINANCE-APP/pc/

👉 **Como instalar e usar: [docs/guia.md](docs/guia.md)** (passo a passo, sem termos técnicos).

## O que faz

| Telemóvel | PC |
|---|---|
| Registo rápido: valor → loja → **Guardar** (a categoria é sugerida e aprende com o uso) | Separadores: um por pessoa + **Juntos** (criado automaticamente) |
| Várias faturas por movimento (câmara ou ficheiro), visualizador | Resumo do mês: gasto, recebido, poupança, taxa de poupança, comparação com o mês anterior |
| Pesquisa, filtros, total do mês e por categoria | Gráfico de 12 meses (empilhado por pessoa), categorias e lojas onde se gasta mais |
| Editar, apagar (arrastar para o lado) e **Anular** | Movimentos: pesquisa, filtros, faturas, exportar para Excel (CSV) |
| Categorias próprias (ex.: "Ginásio 🏋️") | **Orçamentos** por mês (da casa ou de cada um), alertas aos 80/90/100 %, copiar do mês anterior, sugestão pela média |
| **Exportar** (partilhar por Gmail, ou guardar) e lembrete se passar uma semana | **Objetivos** com contribuições de cada um, valor mensal necessário e data prevista |
| **Restaurar** num telemóvel novo a partir do último ficheiro | Personalizar nomes, cores e categorias; cópia de segurança do PC |
| **Ler o QR da fatura** (câmara ou fotografia): valor, data e loja preenchidos | Logótipos das lojas nos movimentos e gráficos |
| **Despesas e receitas fixas**: lembra no dia, regista com um toque (ou outro valor) | **Indicadores** (mês, 3/6/12 meses, ano): ritmo, hábitos, estrutura, tendência, casal, metas e faturas |
| **Pintinho dos dias seguidos** 🐥, "Hoje não gastei nada" e festas nos marcos | **Calendário de calor** com o gasto de cada dia (clique → movimentos desse dia) |
| **Festa do Payday** 🤑 sempre que regista o ordenado | **Simulador**: regras à escolha (60/20/20, 50/30/20…), regra vs. realidade, previsões até 10 anos, fundo de emergência |
| Indicadores do mês: por dia, previsão, dias até ao ordenado, compras, poupança | **Wrapped** 🎁 animado do mês (no último dia) e do ano (a 30 de dezembro) |
| **Personalizar** (nos dois): tema claro/escuro, cor, imagem de fundo, estilo dos emojis, animações, cantos, tamanho do texto, logótipos | |

Créditos: emojis [Fluent](https://github.com/microsoft/fluentui-emoji) (MIT), [Noto](https://github.com/googlefonts/noto-emoji) (Apache 2.0) e [Twemoji](https://github.com/jdecked/twemoji) (CC BY 4.0); logótipos [Simple Icons](https://simpleicons.org) (CC0) e [Arcticons](https://github.com/Arcticons-Team/Arcticons) (CC BY-SA 4.0). As marcas pertencem aos respetivos donos. Tudo vai embutido na app: nada é pedido à internet.

## Como funciona por dentro

```
apps/financas          a app (Vite + React + Tailwind), três páginas estáticas:
  index.html           página inicial com as duas ligações
  telemovel/           app do telemóvel (PWA instalável, funciona offline, dados em IndexedDB)
  pc/                  app do PC (dados em IndexedDB do browser do PC)
  e2e/app.e2e.ts       teste de ponta a ponta (2 telemóveis emulados + PC)
packages/formato       o ficheiro de exportação: criar, ler e validar o .zip (+ testes)
packages/domain        regras partilhadas: sugestão de categoria, orçamentos, objetivos
docs/formato-exportacao.md   especificação do .zip (versão 1)
```

* **Não há servidor.** O site é só ficheiros estáticos (publicados de graça no GitHub Pages). Nenhum dado financeiro sai dos vossos aparelhos, a não ser o `.zip` que vocês próprios enviam por email.
* **O ficheiro de exportação é normalizado** ([especificação](docs/formato-exportacao.md)): valores em cêntimos, datas `AAAA-MM-DD`, identificadores únicos, impressões digitais SHA-256 de tudo. O PC verifica o ficheiro inteiro antes de importar — se algo estiver danificado ou incompleto, **nada** é importado. Os testes fazem a ida e volta com acentos, emojis, aspas, `;`, quebras de linha, 1 cêntimo, 29 de fevereiro, etc.
* Cada exportação leva **todos** os movimentos dessa pessoa (o PC substitui os dela — apagados no telemóvel também saem do PC) e **só as faturas novas** (o ficheiro fica pequeno).

## Desenvolvimento

Requer Node 22 e pnpm 10.

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173  (telemóvel em /telemovel/, PC em /pc/)
pnpm test         # testes do formato e do domínio
pnpm typecheck
pnpm build        # → apps/financas/dist (site estático)
pnpm e2e          # depois do build: Playwright, 2 telemóveis Android emulados + PC
```

`SCREENSHOTS=pasta pnpm e2e` guarda capturas de ecrã. Para mudar o formato do ficheiro, siga a regra no topo da [especificação](docs/formato-exportacao.md) (subir `VERSAO_FORMATO`).
