# Formato do ficheiro de exportação (versão 1)

O botão **Exportar** da app do telemóvel gera **um único ficheiro `.zip`**. A app do PC lê esse ficheiro, tal como chega no email,
ou a pasta descomprimida. O código que escreve e lê o formato está em `packages/formato`. Os testes de ida e volta estão em
`packages/formato/test`.

> Regra: qualquer mudança neste formato obriga a subir `VERSAO_FORMATO` e a atualizar este documento.
> A app do PC continua a ler as versões anteriores.

## Conteúdo do zip

```
financas-tomas-2026-12-11.zip
├── manifesto.json      identificação, versão, contagens e impressões digitais (SHA-256)
├── dados.json          todos os movimentos e categorias pessoais dessa pessoa
├── movimentos.csv      a mesma lista para abrir no Excel (só informativo: a app não o lê)
└── faturas/<id>.jpg|png|webp|heic|pdf   só as faturas ainda não exportadas
```

Nome do ficheiro: `financas-<nome>-<AAAA-MM-DD>.zip`.

## manifesto.json

| Campo | Tipo | Notas |
|---|---|---|
| `formato` | `"financas-casal"` | identifica o ficheiro |
| `versao` | inteiro | `1` |
| `app` | `"telemovel"` | |
| `appVersao` | texto | versão da app que exportou |
| `exportadoEm` | instante ISO 8601 | |
| `pessoa` | `{ id: uuid, nome }` | o `id` é gerado no primeiro uso do telemóvel e nunca muda |
| `contagens` | `{ movimentos, faturas, faturasIncluidas }` | conferidas na leitura |
| `dadosSha256` | hex (64) | impressão digital do `dados.json` exatamente como está no zip |
| `faturas[]` | ver abaixo | **todas** as faturas referenciadas, incluídas ou não |

Cada elemento de `faturas[]`:

| Campo | Notas |
|---|---|
| `id` | uuid, igual ao usado em `movimento.faturas` |
| `ficheiro` | `faturas/<id>.<ext>` |
| `tipo` | `image/jpeg`, `image/png`, `image/webp`, `image/heic` ou `application/pdf` |
| `nomeOriginal`, `tamanho` (bytes), `sha256`, `criadaEm` | |
| `incluida` | `false` = já foi enviada numa exportação anterior; o ficheiro não vem neste zip |

## dados.json

```json
{
  "versao": 1,
  "pessoa": { "id": "…", "nome": "Tomás" },
  "movimentos": [
    {
      "id": "0b6e2c1a-…",
      "tipo": "despesa",
      "valorCentimos": 1240,
      "data": "2026-12-11",
      "loja": "Continente",
      "categoria": { "codigo": "supermercado", "nome": "Supermercado" },
      "nota": "",
      "faturas": ["7f3a…"],
      "criadoEm": "2026-12-11T18:42:10.000Z",
      "alteradoEm": "2026-12-11T18:42:10.000Z"
    }
  ],
  "categorias": [{ "codigo": "pessoal-ginasio", "nome": "Ginásio", "tipo": "despesa", "emoji": "🏋️" }]
}
```

| Regra | Porquê |
|---|---|
| `valorCentimos` inteiro > 0; o sinal vem do `tipo` | sem erros de arredondamento |
| `data` em `AAAA-MM-DD` (dia do calendário, sem hora) | o mesmo dia em qualquer fuso horário ou idioma |
| `id` uuid único por movimento | reimportar nunca duplica |
| exportação **completa** (todos os movimentos) | o PC substitui os dados dessa pessoa: um movimento apagado no telemóvel também desaparece no PC |
| `categoria.codigo` da lista de base, ou `pessoal-<nome-normalizado>` | as categorias dos dois juntam-se pelo código |
| UTF-8 | acentos, emoji, aspas e quebras de linha passam intactos |

### Campos opcionais (acrescentados depois; ficheiros sem eles continuam válidos)

```json
"recorrentes": [{
  "id": "…", "tipo": "despesa", "valorCentimos": 75000, "loja": "Senhorio",
  "categoria": { "codigo": "renda", "nome": "Renda" }, "nota": "",
  "dia": 1, "ativo": true, "ultimoMes": "2026-12",
  "criadoEm": "…", "alteradoEm": "…"
}],
"diasSemGastos": ["2026-12-03", "2026-12-07"]
```

- `recorrentes`: despesas e receitas fixas (renda, ordenado…). `dia` de 1 a 31; nos meses mais curtos conta o último dia. `ultimoMes` é o último mês já tratado (registado ou saltado). O PC usa-as nas previsões.
- `diasSemGastos`: dias marcados com "Hoje não gastei nada", que contam para os dias seguidos.

## Verificações na leitura (nada é importado se alguma falhar)

1. É um zip válido e completo, ou uma pasta com `manifesto.json`, que pode estar dentro de outra pasta.
2. `formato` correto. Uma `versao` mais recente que a suportada dá a mensagem "atualize a app do PC".
3. O manifesto e os dados cumprem o esquema: tipos, datas reais, valores inteiros.
4. O SHA-256 do `dados.json` confere com o do manifesto.
5. As contagens conferem, a pessoa é a mesma nos dois ficheiros e não há movimentos repetidos.
6. Cada fatura referenciada está no manifesto. Cada fatura `incluida` existe no zip e tem o tamanho e o SHA-256 certos.

## movimentos.csv

Feito para o Excel em português: UTF-8 com BOM, separador `;`, vírgula decimal e linhas `\r\n`.
Colunas: `data;tipo;valor;loja;categoria;nota;faturas;id`.
