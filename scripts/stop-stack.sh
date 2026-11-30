#!/usr/bin/env bash
# Stops the frontend (:5173), backend (:8000) and the PostgreSQL container.
for port in 5173 8000; do
  pid=$(ss -ltnp 2>/dev/null | grep ":$port " | grep -o 'pid=[0-9]*' | cut -d= -f2 | head -1)
  [ -n "$pid" ] && kill "$pid" && echo "stopped :$port"
done
docker stop cognicare-pg >/dev/null 2>&1 && echo "stopped postgres"
true
