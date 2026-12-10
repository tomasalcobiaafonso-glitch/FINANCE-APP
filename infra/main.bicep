// Infraestrutura Azure (West Europe — dados na UE). Um resource group por ambiente:
//   az group create -n rg-fincasal-staging -l westeurope
//   az deployment group create -g rg-fincasal-staging -f infra/main.bicep -p infra/params/staging.bicepparam
// Os segredos da aplicação NÃO passam pelo Bicep: são escritos no Key Vault (ver docs/08-deploy.md) e lidos pelas
// Container Apps através de uma identidade gerida (sem chaves em variáveis de ambiente do pipeline).

@allowed(['staging', 'prod'])
param environment string
param location string = 'westeurope'
param prefix string = 'fincasal'
@description('Imagem da API/Web a publicar (o pipeline passa a tag do commit). Na 1.ª execução fica a imagem de exemplo.')
param apiImage string = 'mcr.microsoft.com/k8se/quickstart:latest'
param webImage string = 'mcr.microsoft.com/k8se/quickstart:latest'
@description('Domínio público da Web (ex.: app.financascasal.pt). Vazio = FQDN da Container App.')
param webDomain string = ''
@secure()
param pgAdminPassword string

var isProd = environment == 'prod'
var name = '${prefix}-${environment}'
var compact = toLower(replace('${prefix}${environment}', '-', ''))
var tags = { app: 'financas-casal', env: environment }

// ------------------------------------------------------------------ observabilidade

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${name}-logs'
  location: location
  tags: tags
  properties: { sku: { name: 'PerGB2018' }, retentionInDays: isProd ? 90 : 30 }
}

resource appi 'Microsoft.Insights/components@2020-02-02' = {
  name: '${name}-appi'
  location: location
  tags: tags
  kind: 'web'
  properties: { Application_Type: 'web', WorkspaceResourceId: logs.id }
}

// ------------------------------------------------------------------ identidade + segredos

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${name}-id'
  location: location
  tags: tags
}

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: '${compact}kv'
  location: location
  tags: tags
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    enablePurgeProtection: true
    softDeleteRetentionInDays: 90
  }
}

var roles = {
  kvSecretsUser: '4633458b-17de-408a-b874-0445c86b69e6'
  acrPull: '7f951dda-4ed3-4680-a7ca-43fe172d538d'
}

resource kvRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, uami.id, roles.kvSecretsUser)
  scope: kv
  properties: { principalId: uami.properties.principalId, principalType: 'ServicePrincipal', roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.kvSecretsUser) }
}

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: '${compact}acr'
  location: location
  tags: tags
  sku: { name: 'Basic' }
  properties: { adminUserEnabled: false }
}

resource acrRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, uami.id, roles.acrPull)
  scope: acr
  properties: { principalId: uami.properties.principalId, principalType: 'ServicePrincipal', roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.acrPull) }
}

// ------------------------------------------------------------------ dados

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: '${compact}docs'
  location: location
  tags: tags
  sku: { name: isProd ? 'Standard_GRS' : 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    encryption: { services: { blob: { enabled: true } }, keySource: 'Microsoft.Storage' }
  }
}

resource blobSvc 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    isVersioningEnabled: true
    deleteRetentionPolicy: { enabled: true, days: 30 }
    containerDeleteRetentionPolicy: { enabled: true, days: 30 }
  }
}

resource docs 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobSvc
  name: 'documentos'
  properties: { publicAccess: 'None' }
}

// Faturas antigas passam a Cool (mais barato) — continuam acessíveis de imediato
resource lifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    policy: {
      rules: [{
        name: 'documentos-cool'
        enabled: true
        type: 'Lifecycle'
        definition: {
          filters: { blobTypes: ['blockBlob'], prefixMatch: ['documentos/'] }
          actions: { baseBlob: { tierToCool: { daysAfterModificationGreaterThan: 180 } } }
        }
      }]
    }
  }
}

resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2023-12-01-preview' = {
  name: '${name}-pg'
  location: location
  tags: tags
  sku: isProd ? { name: 'Standard_B2s', tier: 'Burstable' } : { name: 'Standard_B1ms', tier: 'Burstable' }
  properties: {
    version: '16'
    administratorLogin: 'fcadmin'
    administratorLoginPassword: pgAdminPassword
    storage: { storageSizeGB: 32, autoGrow: 'Enabled' }
    backup: { backupRetentionDays: isProd ? 35 : 7, geoRedundantBackup: isProd ? 'Enabled' : 'Disabled' }
    highAvailability: { mode: 'Disabled' } // ZoneRedundant quando o volume o justificar
  }
}

resource pgDb 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2023-12-01-preview' = {
  parent: pg
  name: 'financas'
  properties: { charset: 'UTF8', collation: 'en_US.utf8' }
}

resource pgExt 'Microsoft.DBforPostgreSQL/flexibleServers/configurations@2023-12-01-preview' = {
  parent: pg
  name: 'azure.extensions'
  properties: { value: 'pg_trgm,pgcrypto', source: 'user-override' }
}

// Container Apps saem por IPs Azure partilhados; em prod recomenda-se VNet + private endpoint (ver docs)
resource pgFw 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2023-12-01-preview' = {
  parent: pg
  name: 'AllowAzureServices'
  properties: { startIpAddress: '0.0.0.0', endIpAddress: '0.0.0.0' }
}

// ------------------------------------------------------------------ IA + email

resource docintel 'Microsoft.CognitiveServices/accounts@2024-04-01-preview' = {
  name: '${name}-docintel'
  location: location
  tags: tags
  kind: 'FormRecognizer'
  sku: { name: isProd ? 'S0' : 'F0' }
  properties: { customSubDomainName: '${name}-docintel', publicNetworkAccess: 'Enabled' }
}

resource emailSvc 'Microsoft.Communication/emailServices@2023-04-01' = {
  name: '${name}-email'
  location: 'global'
  tags: tags
  properties: { dataLocation: 'Europe' }
}

resource emailDomain 'Microsoft.Communication/emailServices/domains@2023-04-01' = {
  parent: emailSvc
  name: 'AzureManagedDomain'
  location: 'global'
  properties: { domainManagement: 'AzureManaged', userEngagementTracking: 'Disabled' }
}

resource acs 'Microsoft.Communication/communicationServices@2023-04-01' = {
  name: '${name}-acs'
  location: 'global'
  tags: tags
  properties: { dataLocation: 'Europe', linkedDomains: [emailDomain.id] }
}

// ------------------------------------------------------------------ Container Apps

resource env 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${name}-env'
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: { destination: 'log-analytics', logAnalyticsConfiguration: { customerId: logs.properties.customerId, sharedKey: logs.listKeys().primarySharedKey } }
  }
}

// Segredos lidos do Key Vault pela identidade gerida (nomes dos segredos no KV = nomes abaixo)
var apiSecrets = ['database-url', 'api-auth-secret', 'field-encryption-key', 'storage-connection-string', 'docintel-key', 'openai-key', 'acs-connection-string']
var webUrl = empty(webDomain) ? 'https://web.${env.properties.defaultDomain}' : 'https://${webDomain}'
var apiUrl = 'https://api.${env.properties.defaultDomain}'

var apiEnv = [
  { name: 'NODE_ENV', value: 'production' }
  { name: 'PORT', value: '4000' }
  { name: 'APP_URL', value: webUrl }
  { name: 'CORS_ORIGINS', value: webUrl }
  { name: 'DATABASE_URL', secretRef: 'database-url' }
  { name: 'AUTH_SECRET', secretRef: 'api-auth-secret' }
  { name: 'FIELD_ENCRYPTION_KEY', secretRef: 'field-encryption-key' }
  { name: 'AZURE_STORAGE_CONNECTION_STRING', secretRef: 'storage-connection-string' }
  { name: 'AZURE_STORAGE_CONTAINER', value: 'documentos' }
  { name: 'AZURE_DOCINTEL_ENDPOINT', value: docintel.properties.endpoint }
  { name: 'AZURE_DOCINTEL_KEY', secretRef: 'docintel-key' }
  { name: 'OPENAI_API_KEY', secretRef: 'openai-key' }
  { name: 'ACS_CONNECTION_STRING', secretRef: 'acs-connection-string' }
  { name: 'MAIL_FROM', value: 'DoNotReply@${emailDomain.properties.mailFromSenderDomain}' }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appi.properties.ConnectionString }
]

resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'api'
  location: location
  tags: tags
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uami.id}': {} } }
  dependsOn: [kvRole, acrRole]
  properties: {
    managedEnvironmentId: env.id
    configuration: {
      ingress: { external: true, targetPort: 4000, transport: 'auto', allowInsecure: false }
      registries: [{ server: acr.properties.loginServer, identity: uami.id }]
      secrets: [for s in apiSecrets: { name: s, keyVaultUrl: '${kv.properties.vaultUri}secrets/${s}', identity: uami.id }]
      activeRevisionsMode: 'Single'
    }
    template: {
      containers: [{
        name: 'api'
        image: apiImage
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: apiEnv
        probes: [
          { type: 'Liveness', httpGet: { path: '/api/v1/health', port: 4000 }, periodSeconds: 30 }
          { type: 'Readiness', httpGet: { path: '/api/v1/health', port: 4000 }, periodSeconds: 10 }
        ]
      }]
      scale: { minReplicas: isProd ? 1 : 0, maxReplicas: isProd ? 5 : 2, rules: [{ name: 'http', http: { metadata: { concurrentRequests: '50' } } }] }
    }
  }
}

resource web 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'web'
  location: location
  tags: tags
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uami.id}': {} } }
  dependsOn: [kvRole, acrRole]
  properties: {
    managedEnvironmentId: env.id
    configuration: {
      ingress: { external: true, targetPort: 3000, transport: 'auto', allowInsecure: false }
      registries: [{ server: acr.properties.loginServer, identity: uami.id }]
      secrets: [{ name: 'web-auth-secret', keyVaultUrl: '${kv.properties.vaultUri}secrets/web-auth-secret', identity: uami.id }]
    }
    template: {
      containers: [{
        name: 'web'
        image: webImage
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: [
          { name: 'NODE_ENV', value: 'production' }
          { name: 'API_URL', value: '${apiUrl}/api/v1' }
          { name: 'AUTH_SECRET', secretRef: 'web-auth-secret' }
          { name: 'AUTH_URL', value: webUrl }
        ]
      }]
      scale: { minReplicas: isProd ? 1 : 0, maxReplicas: isProd ? 3 : 1 }
    }
  }
}

// Migrações Prisma: job manual, corre com a credencial de administrador (DATABASE_ADMIN_URL) antes de cada deploy
resource migrate 'Microsoft.App/jobs@2024-03-01' = {
  name: 'migrate'
  location: location
  tags: tags
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uami.id}': {} } }
  dependsOn: [kvRole, acrRole]
  properties: {
    environmentId: env.id
    configuration: {
      triggerType: 'Manual'
      replicaTimeout: 600
      replicaRetryLimit: 0
      manualTriggerConfig: { parallelism: 1, replicaCompletionCount: 1 }
      registries: [{ server: acr.properties.loginServer, identity: uami.id }]
      secrets: [{ name: 'database-admin-url', keyVaultUrl: '${kv.properties.vaultUri}secrets/database-admin-url', identity: uami.id }]
    }
    template: {
      containers: [{
        name: 'migrate'
        image: apiImage
        command: ['sh', '-c', 'cd packages/db && npx prisma migrate deploy && psql "$DATABASE_URL" -f /app/infra/db-app-role.sql']
        env: [{ name: 'DATABASE_URL', secretRef: 'database-admin-url' }]
        resources: { cpu: json('0.5'), memory: '1Gi' }
      }]
    }
  }
}

output acrLoginServer string = acr.properties.loginServer
output keyVaultName string = kv.name
output apiUrl string = 'https://${api.properties.configuration.ingress.fqdn}'
output webUrl string = 'https://${web.properties.configuration.ingress.fqdn}'
output identityPrincipalId string = uami.properties.principalId
