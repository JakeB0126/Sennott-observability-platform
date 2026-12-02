#!/bin/bash
# Loopback-only handoff preview using the existing Mac preview databases.
set -eu
cd "$(dirname "$0")/../.."
python_bin="${SENNOTT_PYTHON:-python3}"
export POSTGRES_HOST="${POSTGRES_HOST:-$HOME/Library/Application Support/Sennott Observatory}"
export POSTGRES_DB="${POSTGRES_DB:-sennott_pass1}" POSTGRES_PORT="${POSTGRES_PORT:-56481}"
export POSTGRES_USER="${POSTGRES_USER:-$(id -un)}" POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-}"
export SENNOTT_AZURE_IDENTITY="${SENNOTT_AZURE_IDENTITY:-$HOME/.ssh/id_ed25519_azure}"
export SENNOTT_API_ORIGIN=http://127.0.0.1:18481 SENNOTT_REPLAY_DEMO=1
API_KEY="$("$python_bin" -c 'import secrets; print(secrets.token_hex(32))')"
export API_KEY
"$python_bin" -m uvicorn server.main:app --host 127.0.0.1 --port 18481 --no-access-log &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true' EXIT
cd frontend
npm run preview -- --host 127.0.0.1 --port 18482 --strictPort
