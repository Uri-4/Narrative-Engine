#!/usr/bin/env bash
# Several small sims at once on one shared model server (Uri, 14 Dec: the one-sim rule lifted for small 4b-only runs).
#   tests/small/batch.sh <minutes> <file of arms>      each line of the file: <name> <seed> [flags...]   (# comments skipped)
# Run it under ashwick-gpu, so the batch holds the card as one job:
#   ashwick-gpu run claude "small batch" -- nice ionice -c3 timeout 2400 tests/small/batch.sh 15 tests/small/arms/r1.txt
# Watch: python3 livemap.py 8791, one window per run: http://localhost:8791/?run=engine-recruit-small_<name>.json
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
MIN=$1 ARMS=$2; mapfile -t LINES < <(grep -v '^\s*#' "$ARMS" | grep -v '^\s*$'); N=${#LINES[@]}
mkdir -p runs/small
STORE=${OLLAMA_MODELS:-}; [ -z "$STORE" ] && [ -d /usr/share/ollama/.ollama/models ] && STORE=/usr/share/ollama/.ollama/models
[ -n "$STORE" ] && export OLLAMA_MODELS="$STORE"
export SMALL_URL=http://127.0.0.1:11500
if node -e "fetch('$SMALL_URL/api/tags').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null; then
  echo "using the model server already on :11500 (tests/small/lab.sh)"    # the lab's, shared
else
  OLLAMA_HOST=127.0.0.1:11500 OLLAMA_NOPRUNE=1 OLLAMA_NUM_PARALLEL=$((2 * N)) OLLAMA_FLASH_ATTENTION=1 \
    OLLAMA_KV_CACHE_TYPE=q8_0 LLAMA_ARG_CACHE_RAM=256 ollama serve > runs/small/model-server.log 2>&1 &
  SERVER=$!; trap 'kill $SERVER 2>/dev/null' EXIT
fi
for _ in $(seq 1 40); do node -e "fetch('$SMALL_URL/api/tags').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null && break; sleep 0.5; done
echo "batch of $N, $MIN min each, model server $SMALL_URL"
PIDS=()
for l in "${LINES[@]}"; do read -r name seed rest <<< "$l"; tests/small/run.sh "$name" "$MIN" "$seed" $rest > /dev/null 2>&1 & PIDS+=($!); echo "  $name (seed $seed) $rest → pid ${PIDS[-1]}"; sleep 3; done
for p in "${PIDS[@]}"; do wait "$p"; done
echo; node tests/small/board.mjs
