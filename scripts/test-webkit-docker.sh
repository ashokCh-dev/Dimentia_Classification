#!/usr/bin/env bash
# Runs the WebKit (Safari engine) tests inside the official Playwright Docker image,
# which already contains WebKit's system libraries (no sudo needed on the host).
# The app stack must already be running (scripts/start-stack.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm --network host --ipc=host \
  -u "$(id -u):$(id -g)" -e HOME=/tmp -e RUN_NAME="${RUN_NAME:-webkit}" ${COVERAGE:+-e COVERAGE=$COVERAGE} \
  -v "$ROOT":/repo -w /repo/e2e \
  mcr.microsoft.com/playwright:v1.49.1-noble \
  npx playwright test --project=webkit "$@"
