#!/usr/bin/env bash
# The lab with the model side set up: ./lab.sh [port]   then open the address it prints.
# Like demo.sh it starts its own Ollama server on port 11500 with the runner's prompt cache capped (see demo.sh for why),
# points the lab's server at it, and stops it when you press Ctrl-C. OWN_SERVER=0 ./lab.sh uses the server at $OLLAMA_URL.
set -u
cd "$(dirname "$0")"
PORT=${1:-8765}; URL=${OLLAMA_URL:-http://localhost:11434}; SERVER=
mkdir -p runs/demo
if [ "${OWN_SERVER:-1}" = 1 ]; then
  command -v ollama >/dev/null || { echo "ollama is not installed: https://ollama.com (the map and charts still work: python3 serve.py)"; exit 1; }
  STORE=${OLLAMA_MODELS:-}; [ -z "$STORE" ] && [ -d /usr/share/ollama/.ollama/models ] && STORE=/usr/share/ollama/.ollama/models
  [ -n "$STORE" ] && export OLLAMA_MODELS="$STORE"
  OLLAMA_HOST=127.0.0.1:11500 OLLAMA_NOPRUNE=1 OLLAMA_NUM_PARALLEL=2 OLLAMA_FLASH_ATTENTION=1 \
    OLLAMA_KV_CACHE_TYPE=q8_0 LLAMA_ARG_CACHE_RAM=256 ollama serve > runs/demo/lab-model-server.log 2>&1 &
  SERVER=$!; URL=http://127.0.0.1:11500
  trap '[ -n "$SERVER" ] && kill "$SERVER" 2>/dev/null' EXIT
  for _ in $(seq 1 40); do node -e "fetch('$URL/api/tags').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null && break; sleep 0.5; done
  kill -0 "$SERVER" 2>/dev/null || { echo "the model server did not start: see runs/demo/lab-model-server.log"; exit 1; }
fi
OLLAMA_URL="$URL" node doctor.mjs --models || exit 1
echo
echo "open  http://localhost:$PORT/?seed=5&model=qwen3.5:4b&game   (play mode: WASD walks, E talks, Space lets time run; drop &game for the lab view)"
OLLAMA_URL="$URL" python3 serve.py "$PORT"
