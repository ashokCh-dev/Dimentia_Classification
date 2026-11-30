#!/usr/bin/env bash
# Starts PostgreSQL (Docker), the FastAPI backend and the Vite frontend for testing.
# Usage: scripts/start-stack.sh        (logs go to ./logs)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PYTHON:-$ROOT/.venv/bin/python}"
export DATABASE_URL="${DATABASE_URL:-postgresql://cognicare:cognicare@localhost:5433/cognicare}"
mkdir -p "$ROOT/logs"

if ! docker ps --format '{{.Names}}' | grep -q '^cognicare-pg$'; then
  docker start cognicare-pg 2>/dev/null || docker run -d --name cognicare-pg \
    -e POSTGRES_USER=cognicare -e POSTGRES_PASSWORD=cognicare -e POSTGRES_DB=cognicare \
    -p 5433:5432 postgres:16-alpine
fi
until docker exec cognicare-pg pg_isready -U cognicare >/dev/null 2>&1; do sleep 1; done
echo "PostgreSQL ready on :5433"

if ! curl -sf localhost:8000/health >/dev/null; then
  (cd "$ROOT/backend" && nohup "$PY" -m uvicorn main:app --port 8000 > "$ROOT/logs/backend.log" 2>&1 &)
  until curl -sf localhost:8000/health >/dev/null; do sleep 1; done
fi
echo "Backend ready on :8000"

if ! curl -sf localhost:5173/ >/dev/null; then
  (cd "$ROOT/frontend" && nohup npx vite --port 5173 --strictPort --host 127.0.0.1 ${VITE_ARGS:-} > "$ROOT/logs/frontend.log" 2>&1 &)
  until curl -sf localhost:5173/ >/dev/null; do sleep 1; done
fi
echo "Frontend ready on :5173"
