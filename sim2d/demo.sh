#!/usr/bin/env bash
# A short whole-village run on your own machine: every model call is local (Ollama), nothing leaves it.
#   ./demo.sh [minutes] [seed]     default 15 minutes of wall time, seed 5
# Writes runs/demo/s<seed>.log (the talk, the claims born of it, the news and the deeds, as they happen),
# s<seed>.json (the whole run) and s<seed>-plans.jsonl (every planning prompt and answer). Read the log as it grows:
#   tail -f runs/demo/s5.log
#
# It starts its own Ollama server on port 11500 for the length of the run, and stops it after. Why not the one you have
# running: Ollama's runner (llama-server) keeps answered prompts in host RAM, up to 8 GB by default (--cache-ram), and this
# sim makes thousands of calls with different prompts; on a 16 GB laptop the runner was killed for memory three minutes in.
# The server started here caps that at 256 MB (LLAMA_ARG_CACHE_RAM), and the runner then holds steady near 0.7 GB.
# OWN_SERVER=0 ./demo.sh uses the server already at $OLLAMA_URL (default http://localhost:11434) as it is.
set -euo pipefail
cd "$(dirname "$0")"
MIN=${1:-15}; SEED=${2:-5}; URL=${OLLAMA_URL:-http://localhost:11434}; SERVER=
stop() { [ -n "$SERVER" ] && kill "$SERVER" 2>/dev/null || true; }
trap stop EXIT
if [ "${OWN_SERVER:-1}" = 1 ]; then
  command -v ollama >/dev/null || { echo "ollama is not installed: https://ollama.com (or OWN_SERVER=0 with OLLAMA_URL set)"; exit 1; }
  for m in qwen3.5:4b mxbai-embed-large; do ollama stop "$m" >/dev/null 2>&1 || true; done    # free the card, if your own server holds them
  STORE=${OLLAMA_MODELS:-}; [ -z "$STORE" ] && [ -d /usr/share/ollama/.ollama/models ] && STORE=/usr/share/ollama/.ollama/models
  mkdir -p runs/demo
  [ -n "$STORE" ] && export OLLAMA_MODELS="$STORE"    # (a system install keeps its models there; else Ollama's own default)
  OLLAMA_HOST=127.0.0.1:11500 OLLAMA_NOPRUNE=1 OLLAMA_NUM_PARALLEL=2 OLLAMA_FLASH_ATTENTION=1 \
    OLLAMA_KV_CACHE_TYPE=q8_0 LLAMA_ARG_CACHE_RAM=256 ollama serve > runs/demo/model-server.log 2>&1 &
  SERVER=$!; URL=http://127.0.0.1:11500
  for _ in $(seq 1 40); do node -e "fetch('$URL/api/tags').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null && break; sleep 0.5; done
  kill -0 "$SERVER" 2>/dev/null || { echo "the model server did not start: see runs/demo/model-server.log"; exit 1; }
fi
OLLAMA_URL="$URL" node doctor.mjs --models
mkdir -p runs/demo
echo; echo "running seed $SEED for $MIN minutes → runs/demo/s$SEED.log"
code=0
PLANNER=qwen3.5:4b node births-headless.js --seed="$SEED" --days=10 --wall="$MIN" --out="demo/s$SEED" \
  --model=qwen3.5:4b --voice-model=qwen3.5:4b --llm-url="$URL/api/chat" \
  --adults=3 --lore --hearsay --thoughts --hear-said --director --salience=2 --minds --world --food \
  --plan-log --timing --live=false --dissonance=0 > "runs/demo/s$SEED.log" 2>&1 || code=$?
node tests/digest.mjs "runs/demo/s$SEED" || true
[ "$code" = 0 ] || { echo; echo "the run stopped early (exit $code): see the lines marked ✗ in runs/demo/s$SEED.log"; exit "$code"; }
