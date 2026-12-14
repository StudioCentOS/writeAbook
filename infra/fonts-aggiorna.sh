#!/usr/bin/env bash
# Aggiorna i font auto-ospitati in public/fonts pescando da Google Fonts
# l'istanza LATIN di ogni peso dichiarato in app/layout.tsx.
#
# Perche' questo script: scaricando il CSS senza il peso si ottiene lo STESSO
# font variabile per tutti i pesi (i file risultano byte a byte identici), e il
# sito poggia sul pin dell'asse wght fatto dal browser. Qui si scarica
# un'istanza statica per ogni peso, cosi' ogni file e' il peso che dichiara.
#
# Uso: bash infra/fonts-aggiorna.sh   (da una copia aggiornata del repo)
# Prova dopo l'uso: sha256sum public/fonts/*.woff2 deve dare 12 impronte diverse.
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="public/fonts"
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

fetch() { # query-family nome-file
  local q="$1" out="$2"
  local css url
  css=$(curl -sS -m 20 -A "$UA" "https://fonts.googleapis.com/css2?family=${q}&display=swap")
  url=$(printf '%s' "$css" | awk '/^\/\* latin \*\//{f=1} f && /url\(/{if (match($0, /https:[^)]*\.woff2/)) {print substr($0, RSTART, RLENGTH); exit}}')
  if [ -z "$url" ]; then echo "NESSUN URL latin per $q" >&2; return 1; fi
  curl -sS -m 30 -o "$DEST/$out" "$url"
  echo "$q -> $out"
}

fetch "Cormorant+Garamond:wght@400" cormorant-garamond-400-latin.woff2
fetch "Cormorant+Garamond:wght@500" cormorant-garamond-500-latin.woff2
fetch "Cormorant+Garamond:wght@600" cormorant-garamond-600-latin.woff2
fetch "Cormorant+Garamond:wght@700" cormorant-garamond-700-latin.woff2
fetch "Cormorant+Garamond:ital,wght@1,400" cormorant-garamond-italic-400-latin.woff2
fetch "Cormorant+Garamond:ital,wght@1,500" cormorant-garamond-italic-500-latin.woff2
fetch "Plus+Jakarta+Sans:wght@400" plus-jakarta-sans-400-latin.woff2
fetch "Plus+Jakarta+Sans:wght@500" plus-jakarta-sans-500-latin.woff2
fetch "Plus+Jakarta+Sans:wght@600" plus-jakarta-sans-600-latin.woff2
fetch "Plus+Jakarta+Sans:wght@700" plus-jakarta-sans-700-latin.woff2
fetch "JetBrains+Mono:wght@400" jetbrains-mono-400-latin.woff2
fetch "JetBrains+Mono:wght@500" jetbrains-mono-500-latin.woff2

impronte=$(sha256sum "$DEST"/*.woff2 | awk '{print $1}' | sort -u | wc -l)
if [ "$impronte" -ne 12 ]; then
  echo "ATTENZIONE: $impronte impronte diverse su 12 file: alcuni pesi sono lo stesso font" >&2
  exit 1
fi
echo "ok: 12 istanze diverse, una per peso"