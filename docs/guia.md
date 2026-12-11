# Guia — instalar e usar

Não precisam de instalar nada no computador nem de ter um PC ligado. A app é um site; os dados ficam guardados **dentro do browser** de cada aparelho.

Endereços desta instalação:
* **Telemóvel:** https://tomasalcobiaafonso-glitch.github.io/FINANCE-APP/telemovel/
* **PC:** https://tomasalcobiaafonso-glitch.github.io/FINANCE-APP/pc/

(Já está publicada — pode saltar o passo 1.)

## 1. Pôr a app online (uma vez, ~5 minutos)

A app é publicada de graça no **GitHub Pages**. O que fica público é só o *programa* (os ficheiros da app) — **os vossos dados nunca vão para lá**.

1. Crie uma conta em github.com (se ainda não tiver).
2. Crie um repositório novo (ex.: `financas`) e envie para lá este código (ramo `main`).
   * No plano gratuito, o GitHub Pages exige que o repositório seja **público**. Não há problema: o código não tem dados nem senhas. Se preferir um repositório privado, precisa do GitHub Pro (ou de outro serviço de sites estáticos, como o Cloudflare Pages, que aceita repositórios privados de graça).
3. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Em **Actions**, espere que o "Publicar" fique verde (1–2 minutos). O endereço aparece lá, algo como
   `https://<o-seu-utilizador>.github.io/financas/`

Guardem este endereço. **Não o mudem depois**: os dados ficam associados ao endereço (se mudar, a app abre vazia — teriam de restaurar a partir do último ficheiro exportado).

## 2. No telemóvel de cada um (Android)

1. Abra no **Chrome**: https://tomasalcobiaafonso-glitch.github.io/FINANCE-APP/telemovel/
2. Menu **⋮ → Instalar app** (ou "Adicionar ao ecrã principal").
3. Abra a app pelo ícone, escreva o seu nome e **Começar**.

A partir daqui funciona **sem internet**.

**Registar:** botão **+** → valor → loja → (a categoria aparece sugerida) → **Guardar**.
Use **Fotografar fatura** ou 📎 para guardar a fatura. Para corrigir, toque no movimento. Para apagar, arraste-o para a esquerda (aparece **Anular** durante uns segundos).

Atalho: carregue sem largar no ícone da app → **Nova despesa**.

**QR da fatura:** no registo, toque em **QR** e aponte a câmara para o quadrado no fim do talão: o valor e a data ficam preenchidos. Também funciona com a fotografia da fatura. O QR não traz o nome da loja (só o NIF): escreva-o da primeira vez e a app passa a sabê-lo.

**Despesas e receitas fixas** (renda, ordenado, ginásio…): em **Mais → Despesas e receitas fixas → Nova**, ou ligue **Repetir todos os meses** ao registar. No dia certo aparece no início *"Renda 750 € — registar?"*: **Registar** (um toque), **Outro valor** ou **Este mês não**.

**Pintinho dos dias seguidos 🐥:** cada dia com pelo menos um registo conta. Se não gastou nada, toque em **Hoje não gastei nada**. Há festa aos 3, 7, 14, 30, 50, 100… dias. Pode desligá-lo em Personalizar.

**Payday 🤑:** sempre que regista o ordenado (categoria *Salário*) há festa no ecrã. Para ver como é: **Mais → Personalizar → Experimentar a festa do Payday**.

**Personalizar** (em **Mais**, e no PC no menu do lado): tema claro ou escuro, cor, imagem de fundo (fica só nesse aparelho), estilo dos emojis, animações (exageradas, normais ou poucas), cantos, tamanho do texto e logótipos das lojas.

## 3. No PC

Abra no Chrome (ou Edge): https://tomasalcobiaafonso-glitch.github.io/FINANCE-APP/pc/ — e guarde nos favoritos.

## 4. Passar os dados do telemóvel para o PC

Façam isto quando quiserem ver números atualizados (sugestão: uma vez por semana — a app lembra-vos ao fim de 7 dias).

1. **No telemóvel:** separador **Exportar** → **Exportar e enviar** → escolha **Gmail** → envie para si próprio(a).
2. **No PC:** abra o email e **arraste o anexo `.zip` para a janela da app** (ou carregue em *Importar ficheiro do telemóvel*). Não é preciso descomprimir.
   * Se o PC já descomprimiu o ficheiro, use o botão **Pasta** e escolha a pasta.
3. Aparece um resumo (*novos, alterados, apagados, faturas novas*) → **Adicionar** / **Atualizar**.

Repitam com o outro telemóvel. Aparece um separador para cada um e o separador **Juntos** com os dois.

Cada ficheiro leva sempre **todos** os movimentos de quem o exportou (o PC substitui os dessa pessoa) e só as **faturas novas**. Por isso:
* importar duas vezes o mesmo ficheiro não duplica nada;
* se o PC avisar **"faltam faturas"** (por exemplo, perderam um email ou mudaram de PC), no telemóvel liguem **Incluir todas as faturas** e exportem de novo;
* se importarem por engano um ficheiro **mais antigo**, o PC avisa antes.

Se o ficheiro chegar danificado ou incompleto, o PC recusa-o e **não altera nada** — basta exportar de novo.

## 5. Orçamentos e objetivos (no PC)

* **Orçamentos:** escolham o separador (Juntos = da casa, ou o de cada um) e o mês → *Adicionar categoria* e o valor previsto. Os alertas aparecem aos 80 %, 90 % e 100 %. No mês seguinte: **Copiar de …** ou **Sugerir pelos últimos 3 meses**.
* **Objetivos:** *Novo objetivo* → nome, valor, prazo (opcional) e de quem é. Depois é só escrever um valor e **Juntar** (indicando quem juntou). A app diz quanto é preciso por mês para chegar a tempo.

Orçamentos, objetivos e personalizações (nomes, cores, categorias) só existem no PC.

### Indicadores, calendário, simulador e Wrapped

* **Indicadores:** escolham o mês e o período (*Mês*, *3/6/12 meses*, *Ano*). Estão em grupos: ritmo (média diária, previsão do fim do mês, dias até ao ordenado), hábitos (compras, valor médio, dias úteis vs. fim de semana, dia mais caro, lojas frequentes, efeito café < 5 €, delivery), estrutura (fixas vs. variáveis, essenciais vs. supérfluas, regra 50/30/20, peso da casa), tendência (vs. médias de 3/6/12 meses, categoria que mais subiu, inflação pessoal), casal (quem pagou, contribuições para objetivos), metas (ritmo do orçamento, categorias em risco, previsão dos objetivos, fundo de emergência em meses) e faturas. O **ⓘ** explica cada um. Em **Essenciais e supérfluas** escolhem a classe de cada categoria.
* **Calendário:** cada quadrado é um dia, mais escuro = gastou-se mais. Passar o rato mostra o total e as maiores compras; clicar abre os movimentos desse dia. O ponto verde marca os dias de "Hoje não gastei nada".
* **Simulador:** escolham uma regra pronta (60/20/20, 50/30/20, 70/20/10, 80/20) ou criem a vossa (nomes, percentagens e tipo de cada balde; têm de somar 100 %). Veem a regra vs. o que fizeram nos últimos 3 meses, a previsão até ao fim do ano e a poupança daqui a 1, 2, 3, 5 e 10 anos (ao ritmo atual vs. seguindo a regra, com o juro que indicarem). Para o fundo de emergência, criem um objetivo com "Emergência" no nome, ou indiquem o valor em *Já poupado*. As regras ficam guardadas (e vão na cópia de segurança).
* **Wrapped 🎁:** o do mês abre no último dia do mês e o do ano a 30 de dezembro; aparece um aviso no Resumo. Passa sozinho; clicar à direita avança, à esquerda volta, espaço pausa, Esc fecha. Os anteriores ficam sempre na secção *Wrapped*.
* As **despesas fixas** e os dias sem gastos vêm do telemóvel em cada importação (é preciso a versão nova da app no telemóvel).

## 6. Cópias de segurança — importante

Os dados vivem dentro do browser. Se limparem os dados do Chrome ou perderem o aparelho, perdem o que lá estava. Portanto:

* **Telemóvel:** os ficheiros que exportam por email **são** a vossa cópia. Num telemóvel novo: instalar a app → *Já usava a app? Restaurar de um ficheiro* → escolher o último `.zip` (com *Incluir todas as faturas*, para trazer também as faturas antigas).
* **PC:** **Definições → Criar cópia** de vez em quando e guardem o ficheiro (ex.: no Google Drive). Num PC novo: **Definições → Restaurar cópia**.

## Perguntas rápidas

**Os dados vão para a internet?** Não. O site só entrega a app; tudo o que escrevem fica no aparelho. O único caminho para fora é o `.zip` que vocês enviam.

**Funciona no iPhone?** Não foi testado — foi feito para Android + Chrome.

**Atualizações da app?** Quando houver uma versão nova, o telemóvel mostra *"Há uma versão nova da app — Atualizar"*. Os dados mantêm-se.

**Podemos usar a mesma app do PC em dois computadores?** Sim, mas cada computador tem os seus dados: importem os ficheiros nos dois, ou passem a cópia de segurança de um para o outro.
