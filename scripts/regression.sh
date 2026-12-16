#!/usr/bin/env bash
# Regressão: os testes unitários + a fila da nuvem (claim, débito, token interno) contra um
# Postgres DESCARTÁVEL em Docker. O teste apaga tabelas, então nunca aponta para o Neon.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

npm run --silent test:unit

if ! docker info >/dev/null 2>&1; then
  echo "✖ Docker indisponível: a regressão sobe um Postgres descartável para testar a fila da nuvem." >&2
  exit 1
fi
NAME="apliquefy-regressao-$$"
URL="postgresql://postgres:test@127.0.0.1:55432/apliquefy"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=test -e POSTGRES_DB=apliquefy \
  -p 127.0.0.1:55432:5432 postgres:16-alpine >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
# -h 127.0.0.1: durante o initdb o Postgres só escuta no socket; TCP pronto = banco pronto de verdade.
for _ in $(seq 60); do docker exec "$NAME" pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 1; done

(cd packages/database && DATABASE_URL="$URL" npx --no prisma migrate deploy >/dev/null)
LOG=$(mktemp)
if ! (cd apps/web && DATABASE_URL="$URL" npm run --silent test:integration) >"$LOG" 2>&1; then
  grep -v '^prisma:query' "$LOG" | tail -40; rm -f "$LOG"; echo "✖ fila da nuvem (integração) falhou" >&2; exit 1
fi
grep -v '^prisma:query' "$LOG" | tail -3; rm -f "$LOG"
echo "✔ regressão ok"
