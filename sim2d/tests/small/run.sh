#!/usr/bin/env bash
# One small sim (Uri, 14 Dec: "spawn small sims of 4 to 6 npcs ... diy rl them with different tweaks").
#   tests/small/run.sh <name> <minutes> <seed> [extra births-headless flags...]   → runs/small/<name>.{log,json}, scored, logged
# With SMALL_URL set (batch.sh) it uses that shared model server; alone, it starts its own on :11500 (prompt cache capped, as demo.sh).
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
NAME=$1 MIN=$2 SEED=$3; shift 3
mkdir -p runs/small
URL=${SMALL_URL:-}
if [ -z "$URL" ]; then
  STORE=${OLLAMA_MODELS:-}; [ -z "$STORE" ] && [ -d /usr/share/ollama/.ollama/models ] && STORE=/usr/share/ollama/.ollama/models
  [ -n "$STORE" ] && export OLLAMA_MODELS="$STORE"
  OLLAMA_HOST=127.0.0.1:11500 OLLAMA_NOPRUNE=1 OLLAMA_NUM_PARALLEL=2 OLLAMA_FLASH_ATTENTION=1 \
    OLLAMA_KV_CACHE_TYPE=q8_0 LLAMA_ARG_CACHE_RAM=256 ollama serve > runs/small/model-server.log 2>&1 &
  SERVER=$!; trap 'kill $SERVER 2>/dev/null' EXIT; URL=http://127.0.0.1:11500
  for _ in $(seq 1 40); do node -e "fetch('$URL/api/tags').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null && break; sleep 0.5; done
fi
PLANNER=qwen3.5:4b node births-headless.js --seed="$SEED" --days=10 --wall="$MIN" --out="small/$NAME" \
  --model=qwen3.5:4b --voice-model=qwen3.5:4b --llm-url="$URL/api/chat" \
  --households=3 --adults=2 --lore --hearsay --thoughts --hear-said --director --salience=2 --minds --world --food \
  --plan-log --timing --dissonance=0 "$@" > "runs/small/$NAME.log" 2>&1
code=$?
node tests/small/score.mjs "runs/small/$NAME" --log > "runs/small/$NAME.score.txt" 2>&1; cat "runs/small/$NAME.score.txt"
exit $code
