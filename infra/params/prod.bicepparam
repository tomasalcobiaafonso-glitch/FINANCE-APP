using '../main.bicep'

param environment = 'prod'
param pgAdminPassword = readEnvironmentVariable('PG_ADMIN_PASSWORD')
param apiImage = readEnvironmentVariable('API_IMAGE', 'mcr.microsoft.com/k8se/quickstart:latest')
param webImage = readEnvironmentVariable('WEB_IMAGE', 'mcr.microsoft.com/k8se/quickstart:latest')
// param webDomain = 'app.financascasal.pt'  // ativar depois de configurar o domínio e o certificado gerido
