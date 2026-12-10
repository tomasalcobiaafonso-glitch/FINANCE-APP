#!/usr/bin/env bash
# Arranca (ou reinicia) a API compilada para os testes E2E.
# Variáveis extra passam pelo ambiente (ex.: ACCESS_TOKEN_TTL=5s obriga a Web a renovar tokens a cada pedido).
set -euo pipefail
pkill -f "dist/apps/api/src/main.js" 2>/dev/null || true
cd "$(dirname "$0")/../apps/api"
export DATABASE_URL="${APP_DATABASE_URL:?defina APP_DATABASE_URL (role fc_app)}" PORT="${PORT:-4000}" AUTH_SECRET="${AUTH_SECRET:-test-secret}" \
  DOCUMENTS_DIR="${DOCUMENTS_DIR:-/tmp/fc-documentos}" PUSH_DISABLED=${PUSH_DISABLED:-1} AUTH_RATE_LIMIT=1000 RATE_LIMIT=100000 ALLOW_REGISTRATION=1 REFRESH_REUSE_GRACE_S=2 \
  APP_URL="${APP_URL:-http://localhost:3000}" ACCESS_TOKEN_TTL="${ACCESS_TOKEN_TTL:-15m}" CORS_ORIGINS="${APP_URL:-http://localhost:3000}"
nohup node --require tsx/cjs dist/apps/api/src/main.js > "${API_LOG:-/tmp/api.log}" 2>&1 &
for i in $(seq 1 60); do curl -sf -o /dev/null "http://localhost:${PORT}/api/v1/health" && exit 0; sleep 1; done
echo "API não arrancou" >&2; tail -30 "${API_LOG:-/tmp/api.log}" >&2; exit 1
