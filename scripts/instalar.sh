#!/usr/bin/env bash
# Primeira instalação no computador de casa (Linux, macOS ou Windows com WSL2), com Docker e Tailscale.
#   ./scripts/instalar.sh
# Gera .env com segredos aleatórios (só se ainda não existir), constrói as imagens e arranca tudo.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v docker >/dev/null || { echo "Instale primeiro o Docker (https://docs.docker.com/get-docker/)"; exit 1; }
rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "${1:-40}"; }

if [ ! -f .env ]; then
  host=""
  if command -v tailscale >/dev/null; then
    host=$(tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -1)
  fi
  read -r -p "Endereço da app no Tailscale [${host:-casa.exemplo.ts.net}]: " answer
  host=${answer:-${host:-casa.exemplo.ts.net}}
  cat > .env <<ENV
# Gerado por scripts/instalar.sh em $(date +%F). NÃO partilhar este ficheiro.
APP_URL=https://${host}
WEB_PORT=3000
DB_ADMIN_PASSWORD=$(rand)
DB_APP_PASSWORD=$(rand)
API_AUTH_SECRET=$(rand 64)
WEB_AUTH_SECRET=$(rand 64)
FIELD_ENCRYPTION_KEY=$(openssl rand -base64 32)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:admin@${host}
# Email (opcional, para recuperar a password): ex. smtps://utilizador:password-de-app@smtp.gmail.com:465
SMTP_URL=
MAIL_FROM=
BACKUP_KEEP_DAYS=30
# Pôr a 1 só se precisarem de criar outra conta sem convite
ALLOW_REGISTRATION=0
ENV
  chmod 600 .env
  echo "✔ .env criado"
fi

docker compose build

# Chaves das notificações (Web Push), geradas uma única vez
if grep -q '^VAPID_PUBLIC_KEY=$' .env; then
  keys=$(docker compose run --rm --no-deps -T -w /app/apps/api --entrypoint node api -e 'const k=require("web-push").generateVAPIDKeys();console.log(k.publicKey+" "+k.privateKey)')
  pub=${keys% *}; priv=${keys#* }
  sed -i.bak -e "s|^VAPID_PUBLIC_KEY=.*|VAPID_PUBLIC_KEY=${pub}|" -e "s|^VAPID_PRIVATE_KEY=.*|VAPID_PRIVATE_KEY=${priv}|" .env && rm -f .env.bak
  echo "✔ chaves de notificações geradas"
fi

mkdir -p backups
docker compose up -d
echo
echo "A app está a arrancar em http://localhost:3000 (só neste computador)."
echo "Para a abrir nos telemóveis pela VPN:  tailscale serve --bg 3000"
echo "Depois, no Chrome do Android: $(grep ^APP_URL .env | cut -d= -f2)  →  menu ⋮ → Instalar app"
