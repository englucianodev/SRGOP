#!/usr/bin/env sh
# Compila o frontend apontando para a API da VPS e coloca o resultado em deploy/www.
# Uso (dentro de deploy/):  sh build-frontend.sh
set -eu
cd "$(dirname "$0")"
[ -f .env ] || { echo "Crie deploy/.env a partir de .env.example antes."; exit 1; }
DOMAIN=$(grep -E '^DOMAIN=' .env | cut -d= -f2- | tr -d '"[:space:]')
CARTO=$(grep -E '^VITE_CARTO_API_KEY=' .env | cut -d= -f2- | tr -d '"[:space:]')
[ -n "$DOMAIN" ] || { echo "DOMAIN vazio em deploy/.env"; exit 1; }

# Copia o código para uma pasta temporária: o build não mexe em frontend/ nem em frontend/dist.
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
tar -C ../frontend --exclude=node_modules --exclude=dist --exclude=android --exclude='.env*' -cf - . | tar -C "$WORK" -xf -

# Roda com o seu usuário: assim a pasta temporária pode ser apagada no fim.
docker run --rm --user "$(id -u):$(id -g)" -v "$WORK":/app -w /app \
  -e HOME=/tmp -e npm_config_cache=/tmp/.npm \
  -e VITE_API_URL="https://$DOMAIN/api" \
  -e VITE_SOCKET_URL="https://$DOMAIN" \
  -e VITE_CARTO_API_KEY="$CARTO" \
  node:22-bookworm-slim sh -c "npm ci --no-audit --no-fund && npm run build"

# Esvazia www sem apagar a pasta: o Caddy a monta no início e continuaria lendo a pasta antiga.
mkdir -p www && find www -mindepth 1 -delete && cp -R "$WORK"/dist/. www/
echo "Frontend pronto em deploy/www para https://$DOMAIN"
