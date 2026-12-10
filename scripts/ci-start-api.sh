#!/usr/bin/env bash
# Arranca (ou reinicia) a API compilada para os testes E2E. Variáveis extra podem ser passadas no ambiente
# (ex.: ACCESS_TOKEN_TTL=5s para obrigar a Web a renovar tokens a cada pedido).
set -euo pipefail
pkill -f "dist/apps/api/src/main.js" 2>/dev/null || true
cd "$(dirname "$0")/../apps/api"
export DATABASE_URL="${APP_DATABASE_URL:?}" PORT="${PORT:-4000}" AUTH_SECRET="${AUTH_SECRET:-ci-secret}" \
  AZURE_STORAGE_CONNECTION_STRING="UseDevelopmentStorage=true" STORAGE_AUTO_CREATE=1 \
  AZURE_DOCINTEL_ENDPOINT=http://localhost:4300 AZURE_DOCINTEL_KEY=test-key \
  OPENAI_API_KEY=test OPENAI_BASE_URL=http://localhost:4301/v1 \
  PUSH_DISABLED=1 AUTH_RATE_LIMIT=1000 RATE_LIMIT=100000 REFRESH_REUSE_GRACE_S=2 \
  APP_URL="${APP_URL:-http://localhost:3000}" ACCESS_TOKEN_TTL="${ACCESS_TOKEN_TTL:-15m}"
nohup node --require tsx/cjs dist/apps/api/src/main.js > /tmp/api.log 2>&1 &
npx wait-on -t 60000 "http://localhost:${PORT}/api/v1/health"
