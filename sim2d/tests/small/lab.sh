#!/usr/bin/env bash
# The lab for small sims (Uri, 14 Dec: "just run it in the lab"): one model server shared by several lab tabs, each its own
# small village, drawn live. As lab.sh, but the server takes more answers at once (one tab's calls don't queue behind another's).
#   tests/small/lab.sh [port]    then open the links it prints, one window per village
set -u
cd "$(dirname "$0")/../.." || exit 1
PORT=${1:-8765}; mkdir -p runs/small
STORE=${OLLAMA_MODELS:-}; [ -z "$STORE" ] && [ -d /usr/share/ollama/.ollama/models ] && STORE=/usr/share/ollama/.ollama/models
[ -n "$STORE" ] && export OLLAMA_MODELS="$STORE"
OLLAMA_HOST=127.0.0.1:11500 OLLAMA_NOPRUNE=1 OLLAMA_NUM_PARALLEL=6 OLLAMA_FLASH_ATTENTION=1 \
  OLLAMA_KV_CACHE_TYPE=q8_0 LLAMA_ARG_CACHE_RAM=256 ollama serve > runs/small/lab-model-server.log 2>&1 &
SERVER=$!; trap 'kill $SERVER 2>/dev/null' EXIT; URL=http://127.0.0.1:11500
for _ in $(seq 1 40); do node -e "fetch('$URL/api/tags').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null && break; sleep 0.5; done
S="http://localhost:$PORT/?model=qwen3.5:4b&households=3&adults=2&kids=0&play"
echo "small villages (6 adults, the lord, the stranger), one window each:"
echo "  $S&seed=7&name=lab-base-s7"
echo "  (name=... makes the window a test sim: keeps running in the background, saved to runs/small/lab-<name>.json, listed under Live sims)"
OLLAMA_URL="$URL" python3 serve.py "$PORT"
