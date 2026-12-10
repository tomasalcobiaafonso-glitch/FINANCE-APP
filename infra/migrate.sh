#!/bin/sh
# Corre dentro da imagem da API (serviço "migrate" do docker-compose).
set -eu
cd /app
(cd packages/db && ./node_modules/.bin/prisma migrate deploy)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f infra/db-app-role.sql
# A password da role da aplicação vem do .env (a do ficheiro SQL é só para desenvolvimento)
echo "ALTER ROLE fc_app PASSWORD :'pw';" | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v pw="$APP_DB_PASSWORD"
echo "Base de dados pronta."
