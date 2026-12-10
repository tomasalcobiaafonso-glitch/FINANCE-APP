# 8. Deploy — Azure (staging/prod) e lojas (TestFlight / Play interno)

Tudo é código: `infra/main.bicep` (+ `infra/params/*.bicepparam`), `infra/Dockerfile.api`, `infra/Dockerfile.web`,
`.github/workflows/ci.yml` (testes → staging em cada push para `main`, produção em cada tag `v*` com aprovação)
e `.github/workflows/mobile.yml` (builds EAS manuais). O que se segue só é feito **uma vez por ambiente**, com as vossas contas.

## 8.1 Azure — preparação (uma vez)

```bash
ENV=staging                                    # depois repetir com ENV=prod
RG=rg-fincasal-$ENV
az group create -n $RG -l westeurope

# 1.º deploy da infraestrutura (cria Key Vault, ACR, PostgreSQL, Storage, Doc Intelligence, ACS, Container Apps com imagem de exemplo)
PG_ADMIN_PASSWORD='<gerar: openssl rand -base64 24>' \
  az deployment group create -g $RG -f infra/main.bicep -p infra/params/$ENV.bicepparam
```

### Identidade do GitHub Actions (OIDC, sem segredos de longa duração)
1. `az ad app create --display-name gh-fincasal-$ENV` → criar *federated credential* para `repo:<org>/<repo>:environment:<staging|production>`.
2. Dar-lhe **Contributor** no resource group, **AcrPush** no ACR e **User Access Administrator** limitado ao RG (o Bicep cria atribuições de papéis).
3. No GitHub, ambientes `staging` e `production` (este com *required reviewers*):
   * segredos: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `PG_ADMIN_PASSWORD`
   * variáveis: `RESOURCE_GROUP`, `ACR_LOGIN_SERVER` (output `acrLoginServer` do deploy)

### Base de dados
```bash
PG=<nome>-pg.postgres.database.azure.com
# role da aplicação com password forte ANTES da 1.ª migração (o script do repo só a cria se não existir)
psql "host=$PG dbname=financas user=fcadmin sslmode=require" \
  -c "CREATE ROLE fc_app LOGIN PASSWORD '<forte>' NOSUPERUSER NOBYPASSRLS"
```

### Segredos no Key Vault (lidos pelas Container Apps via identidade gerida)
| Segredo | Valor |
|---|---|
| `database-url` | `postgresql://fc_app:<pw>@$PG:5432/financas?sslmode=require` (**sem** BYPASSRLS → RLS sempre ativo) |
| `database-admin-url` | `postgresql://fcadmin:<pw>@$PG:5432/financas?sslmode=require` (só o job de migrações) |
| `api-auth-secret` | `openssl rand -base64 48` (assina os JWT da API) |
| `web-auth-secret` | `openssl rand -base64 48` (encripta o cookie de sessão da Web) — **diferente** do anterior |
| `field-encryption-key` | `openssl rand -base64 32` (AES-256-GCM de IBAN e segredos 2FA — guardar cópia offline; perdê-la torna estes campos ilegíveis) |
| `storage-connection-string` | `az storage account show-connection-string -n <compact>docs` |
| `docintel-key` | `az cognitiveservices account keys list -n <nome>-docintel` |
| `openai-key` | chave Azure OpenAI (recurso na UE, *Sweden Central*/*France Central*) ou OpenAI |
| `acs-connection-string` | `az communication list-key -n <nome>-acs` |

```bash
KV=$(az deployment group show -g $RG -n main --query properties.outputs.keyVaultName.value -o tsv)
az role assignment create --assignee <o-vosso-utilizador> --role "Key Vault Secrets Officer" --scope $(az keyvault show -n $KV --query id -o tsv)
az keyvault secret set --vault-name $KV -n api-auth-secret --value "$(openssl rand -base64 48)"
# … idem para os restantes
```

Depois: `git push` para `main` → a CI testa, publica imagens, corre as migrações (job `migrate`) **antes** da nova revisão e faz o smoke `GET /api/v1/health`.
Produção: `git tag v1.0.0 && git push --tags` → aprovação no ambiente `production`.

**Domínio próprio** (opcional): `az containerapp hostname add` + certificado gerido; depois `param webDomain` no `prod.bicepparam`.

**Endurecimento recomendado para prod** (não incluído para manter custos baixos): VNet + *private endpoints* para PostgreSQL/Storage/Key Vault, Front Door com WAF, `highAvailability: ZoneRedundant`.

## 8.2 Mobile — TestFlight e Google Play (teste interno)

Pré-requisitos (com as vossas contas): Apple Developer Program (99 USD/ano), Google Play Console (25 USD, uma vez), conta Expo.

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init                      # cria o projeto e devolve o projectId → variável EAS_PROJECT_ID no GitHub
```
1. Em `eas.json`, substituir `STAGING_DOMAIN` / `PROD_DOMAIN` pelos FQDN da API e `PREENCHER_APP_STORE_CONNECT_APP_ID` pelo *Apple ID* das apps.
2. App Store Connect: criar as apps `pt.financascasal.app` e `pt.financascasal.app.staging`. O EAS gere certificados e perfis.
3. Play Console: criar as apps com os mesmos *package names*; o **1.º AAB tem de ser carregado à mão** (limitação da Google); criar conta de serviço com acesso à Play Console → segredo `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`.
4. Segredo `EXPO_TOKEN` (expo.dev → Access tokens).
5. GitHub → Actions → **Mobile (EAS)** → perfil `staging`, plataforma `all`, *submit* ✔ → aparece no TestFlight e no teste interno do Play.

A variante `staging` (`APP_VARIANT=staging`, ver `app.config.ts`) instala-se ao lado da de produção, com nome "Finanças Casal (staging)".

**Push em produção**: no `eas credentials` configurar a chave APNs (iOS) e o FCM v1 (Android); a API usa o Expo Push Service, sem chaves no servidor.

## 8.3 Custos estimados (staging + prod, uso de um casal)
| Recurso | ≈ €/mês |
|---|---|
| PostgreSQL Flexible B1ms (staging) + B2s (prod) | 13 + 26 |
| Container Apps (consumo; prod com 1 réplica mínima) | 0–15 |
| Storage, Key Vault, ACR Basic ×2, Log Analytics | ≈ 15 |
| Doc Intelligence (≈ 0,01 €/página) + OpenAI (fallback) | < 5 |
| **Total** | **≈ 60–75** (staging pode ser desligado: `az postgres flexible-server stop`) |
