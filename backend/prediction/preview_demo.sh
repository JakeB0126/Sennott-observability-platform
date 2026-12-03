#!/bin/bash
# Loopback-only handoff preview using the existing Mac preview databases.
set -eu
cd "$(dirname "$0")/../.."
python_bin="${SENNOTT_PYTHON:-python3}"
export POSTGRES_HOST="${POSTGRES_HOST:-$HOME/Library/Application Support/Sennott Observatory}"
export POSTGRES_DB="${POSTGRES_DB:-sennott_pass1}" POSTGRES_PORT="${POSTGRES_PORT:-56481}"
export POSTGRES_USER="${POSTGRES_USER:-$(id -un)}" POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-}"
export SENNOTT_AZURE_IDENTITY="${SENNOTT_AZURE_IDENTITY:-$HOME/.ssh/id_ed25519_azure}"
api_port=18481
ui_port=18482
dist=dist
floor=false
case "${1:-}" in
  --floor)
    floor=true
    api_port=18483
    ui_port=18484
    dist="${TMPDIR:-/tmp}/sennott-floor-preview-dist"
    case "$POSTGRES_HOST" in /*) ;; *) echo 'Use a local PostgreSQL socket for the floor preview.' >&2; exit 1 ;; esac
    export SENNOTT_BOUNDS_FILE='' SENNOTT_PRIORITIES_TEST_VIEW=0
    npm --prefix frontend run build -- --outDir "$dist"
    ;;
  '') ;;
  *) echo 'Usage: preview_demo.sh [--floor]' >&2; exit 2 ;;
esac
export SENNOTT_API_ORIGIN="http://127.0.0.1:$api_port" SENNOTT_REPLAY_DEMO=1
API_KEY="$("$python_bin" -c 'import secrets; print(secrets.token_hex(32))')"
export API_KEY
pids=()
stop_preview() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap stop_preview EXIT
trap 'exit 130' INT TERM
"$python_bin" -m uvicorn server.main:app --host 127.0.0.1 --port "$api_port" --no-access-log &
pids+=($!)
if "$floor"; then
  SENNOTT_LIVE_PRIORITIES=1 "$python_bin" -m backend.live_priorities --azure &
  pids+=($!)
fi
(cd frontend && exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$ui_port" --strictPort --outDir "$dist") &
ui_pid=$!
pids+=("$ui_pid")
wait "$ui_pid"
