#!/usr/bin/env bash
# Deploy di prova di writeAbook su soliso: writebook.studiocentos.com sulla porta 4070.
# Uso: bash infra/deploy-soliso.sh            (da una copia aggiornata del repo)
# Il dominio deve puntare a soliso e il certificato esistere prima della prova dall'esterno.
set -euo pipefail

cd "$(dirname "$0")/.."
REPO="$(pwd)"
TAG="$(git rev-parse --short HEAD)"

echo "== build immagine writebook:${TAG}"
docker build -t "writebook:${TAG}" -f infra/Dockerfile .

echo "== riavvio contenitore"
if docker inspect writebook-app >/dev/null 2>&1; then
  docker rm -f writebook-app >/dev/null
fi
WRITEBOOK_TAG="${TAG}" APP_PORT=4070 ENV_DIR=/etc/writeAbook \
  docker compose -p writeabook -f infra/compose.yaml up -d

echo "== attesa avvio"
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null http://127.0.0.1:4070/ ; then
    break
  fi
  sleep 1
done
curl -fsS -o /dev/null http://127.0.0.1:4070/ && echo "app su 127.0.0.1:4070: ok" || {
  echo "app su 127.0.0.1:4070: FALLITA" >&2
  docker logs --tail 30 writebook-app >&2 || true
  exit 1
}