#!/bin/sh
# Serviço "backup": todos os dias às 03:30 (e logo ao arrancar) guarda
#   backups/db/financas-AAAA-MM-DD.dump   (pg_dump, formato custom — restaurar com pg_restore)
#   backups/documentos/                   (espelho das faturas)
# e apaga dumps com mais de KEEP_DAYS dias.
set -eu
mkdir -p /backups/db /backups/documentos
run() {
  f="/backups/db/financas-$(date +%F).dump"
  pg_dump -h db -U fc -d financas -Fc -f "$f.tmp" && mv "$f.tmp" "$f"
  cp -a /documentos/. /backups/documentos/
  find /backups/db -name 'financas-*.dump' -mtime +"${KEEP_DAYS:-30}" -delete
  echo "$(date '+%F %T') cópia feita: $f ($(du -h "$f" | cut -f1))"
}
run
while true; do
  now=$(date +%s); next=$(date -d "$(date +%F) 03:30" +%s 2>/dev/null || echo $((now + 86400)))
  [ "$next" -le "$now" ] && next=$((next + 86400))
  sleep $((next - now))
  run || echo "$(date '+%F %T') ERRO na cópia de segurança"
done
