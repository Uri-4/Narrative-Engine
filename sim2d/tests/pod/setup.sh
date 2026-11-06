# A fresh RunPod pod ready for sim runs (26 Oct). Run ON the pod:  bash setup.sh
# Everything lives under /workspace (the pod's volume): a stop wipes the rest, so models, code and node stay put.
# The pod needs a volume (volumeInGb ≥ 30) for that; without one, a stop means downloading the ~10 GB of models again.
# Ollama listens on 127.0.0.1 only (the pod's port 11434 may be public).
# (6 Nov: with OLLAMA_NUM_PARALLEL=8 the context was split 8 ways for the prompt's length, and the 4B's talk prompts, up to 4,000
# tokens, were cut to their last 2,050 ("truncating input prompt" in ollama.log), though qwen3.5 serves one request at a time
# anyway. One slot a server; more servers for more at once: servers.sh)
set -e
W=/workspace; mkdir -p $W/ollama $W/ash
command -v zstd >/dev/null || { apt-get update -qq && apt-get install -y -qq zstd rsync curl >/dev/null; }
[ -x /usr/local/bin/ollama ] || curl -fsSL https://ollama.com/install.sh | OLLAMA_VERSION=0.40.7 sh   # (the laptop's version)
[ -x $W/node-v18.19.1-linux-x64/bin/node ] || curl -fsSL https://nodejs.org/dist/v18.19.1/node-v18.19.1-linux-x64.tar.xz | tar -xJ --no-same-owner -C $W
ln -sf $W/node-v18.19.1-linux-x64/bin/node /usr/local/bin/node
pgrep -x ollama >/dev/null || (OLLAMA_MODELS=$W/ollama OLLAMA_HOST=127.0.0.1:11434 OLLAMA_CONTEXT_LENGTH=4096 OLLAMA_KEEP_ALIVE=2h OLLAMA_NUM_PARALLEL=${PAR:-1} OLLAMA_MAX_LOADED_MODELS=4 \
  OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=q8_0 nohup ollama serve > $W/ollama.log 2>&1 &)
for i in $(seq 1 30); do grep -q 'inference compute' $W/ollama.log && break; sleep 1; done   # (GPU discovery takes a few seconds)
# (26 Oct: started before the installer had unpacked the CUDA libraries, it ran on the CPU all along: check, and say so)
grep -q "library=CUDA" $W/ollama.log || { echo "Ollama found no GPU: see $W/ollama.log"; exit 1; }
for m in ${MODELS:-llama3.2:3b qwen2.5:7b mxbai-embed-large qwen3.5:4b}; do ollama list | grep -q "^$m" || ollama pull $m; done
# (6 Nov, a 3090 pod: 256 host cores, 31 allowed) the runner took 128 threads, was throttled, and the 4B ran 2-4 s a call with the
# GPU at 11%: each model is given 8 threads (0.4 s a call). qwen3.5 runs one request at a time whatever OLLAMA_NUM_PARALLEL says.
for m in ${MODELS:-llama3.2:3b qwen2.5:7b mxbai-embed-large qwen3.5:4b}; do ollama show $m --modelfile | grep -q num_thread || { ollama show $m --modelfile > /tmp/mf; echo "PARAMETER num_thread ${THREADS:-8}" >> /tmp/mf; ollama create $m -f /tmp/mf >/dev/null; }; done
echo "ready (threads set): code goes to $W/ash (from the laptop: git archive <commit> sim2d | ssh ... tar -x -C $W/ash)"
