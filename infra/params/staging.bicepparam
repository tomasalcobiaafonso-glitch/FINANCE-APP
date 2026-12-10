using '../main.bicep'

param environment = 'staging'
// Password de admin do PostgreSQL: vem do pipeline (segredo do ambiente GitHub "staging"), nunca do repositório
param pgAdminPassword = readEnvironmentVariable('PG_ADMIN_PASSWORD')
param apiImage = readEnvironmentVariable('API_IMAGE', 'mcr.microsoft.com/k8se/quickstart:latest')
param webImage = readEnvironmentVariable('WEB_IMAGE', 'mcr.microsoft.com/k8se/quickstart:latest')
