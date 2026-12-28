#!/usr/bin/env bash
# Primer arranque: crea backend (Laravel 12) y frontend (Next.js) con Docker.
# Solo necesita Docker Desktop. Se puede volver a correr sin problema.
set -euo pipefail
cd "$(dirname "$0")"

command -v docker >/dev/null || { echo "Instala Docker Desktop primero."; exit 1; }

if [ ! -f .env ]; then
  cp .env.example .env
  echo ">> Se creó .env. Edítalo con tus claves y vuelve a correr ./setup.sh"
  exit 0
fi
set -a; . ./.env; set +a

if [ ! -f backend/artisan ]; then
  echo ">> Creando Laravel 12..."
  docker run --rm -v "$PWD":/app -w /app composer:2 \
    create-project laravel/laravel backend "12.*" --prefer-dist --no-interaction
fi

# Variables de Laravel apuntando al contenedor de MySQL
grep -vE '^#?[[:space:]]*(DB_|GUESTY_|QUEUE_CONNECTION|SESSION_DRIVER|CACHE_STORE|APP_LOCALE|APP_TIMEZONE)' backend/.env > backend/.env.tmp
cat >> backend/.env.tmp <<ENVEOF
DB_CONNECTION=mysql
DB_HOST=db
DB_PORT=3306
DB_DATABASE=${DB_DATABASE}
DB_USERNAME=${DB_USERNAME}
DB_PASSWORD=${DB_PASSWORD}
QUEUE_CONNECTION=database
SESSION_DRIVER=database
CACHE_STORE=database
APP_LOCALE=es
APP_TIMEZONE=America/Mexico_City
GUESTY_CLIENT_ID=${GUESTY_CLIENT_ID:-}
GUESTY_CLIENT_SECRET=${GUESTY_CLIENT_SECRET:-}
ENVEOF
mv backend/.env.tmp backend/.env

if [ ! -f frontend/package.json ]; then
  echo ">> Creando Next.js..."
  docker run --rm -v "$PWD":/work -w /work node:22-alpine \
    npx --yes create-next-app@latest frontend --ts --tailwind --eslint --app --src-dir \
    --import-alias "@/*" --use-npm --yes
fi

echo ">> Levantando contenedores..."
docker compose up -d --build db app web
docker compose run --rm app composer install --no-interaction
docker compose exec -T app php artisan key:generate --force
docker compose exec -T app php artisan migrate --force
docker compose up -d

echo
echo "Listo."
echo "  API:      http://localhost:8000"
echo "  Panel:    http://localhost:3000"
