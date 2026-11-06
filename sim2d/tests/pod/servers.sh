# More model servers on one pod card (6 Nov): qwen3.5 answers one request at a time per server ("model architecture does not
# currently support parallel requests"), so sims sharing one server wait on each other and miss its prompt cache. Measured on a
# 3090: a second server ran 0.5 s an ask while six sims kept the first busy. Starts servers on ports 11435.. (11434, setup.sh's,
# keeps the embedder for all: births-headless --embed-url). Run ON the pod after setup.sh:  bash servers.sh <n> [context]
W=/workspace; N=${1:-4}; CTX=${2:-16384}   # (6 Nov: Ollama cut any prompt past half the context, "limit=2050" at 4096 even with one slot, and the 4B talk prompt reaches 4,000+ tokens)
for i in $(seq 1 $N); do P=$((11434 + i))
  curl -s -m 2 localhost:$P/api/version >/dev/null && continue
  (OLLAMA_MODELS=$W/ollama OLLAMA_HOST=127.0.0.1:$P OLLAMA_CONTEXT_LENGTH=$CTX OLLAMA_KEEP_ALIVE=6h OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=q8_0 \
    OLLAMA_MAX_LOADED_MODELS=1 nohup ollama serve > $W/ollama-$P.log 2>&1 &)
done
sleep 4; for i in $(seq 1 $N); do P=$((11434 + i)); curl -s -m 5 localhost:$P/api/version >/dev/null && echo "server $P up" || echo "server $P DOWN"; done
