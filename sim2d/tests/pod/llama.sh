# One llama-server for the sims (6 Nov night): the one Ollama carries, started as Ollama starts it for qwen3.5:4b (read off its
# process: q8_0 cache, flash attention, -b/-ub 512, the vision part, chatml) but with many slots, so it writes many answers at
# once (Ollama gives qwen3.5 one). Sims reach it with births-headless --llama=http://127.0.0.1:<port>; the embedder stays on
# Ollama (11434). LLAMA_EXTRA: more flags (speculative decoding). Run ON the pod after setup.sh (or locally: W=<log dir> OLLAMA_DIR=<Ollama's models>):  bash llama.sh [slots=16] [context a slot=16384] [port=11440]
# (7 Nov: a shared opening is reused, even after another prompt between: 2,440 tokens cold 1.33 s, a new ending 0.33 s, as on
# Ollama; checkpoints come every 512-token batch, so ~512 are read again. The prompt cache keeps up to 8 GB of host RAM a server
# by default: on a 16 GB laptop pass LLAMA_EXTRA="--cache-ram 1024", the same reuse in the probe.)
W=${W:-/workspace}; O=${OLLAMA_DIR:-$W/ollama}; NP=${1:-16}; CTX=${2:-16384}; P=${3:-11440}; L=/usr/local/lib/ollama; M=$(ls $O/manifests-v2/ollama.com/library/qwen3.5/4b $O/manifests/registry.ollama.ai/library/qwen3.5/4b 2>/dev/null | head -1)   # (Ollama 0.40 keeps them in manifests-v2)
# (the projector by its own name when the manifest lost it: setup.sh's ollama create, for num_thread, keeps only the model layer)
blob() { python3 -c "import json,sys;m=json.load(open('$M'));d=[l['digest'] for l in m['layers'] if l['mediaType'].endswith('$1')];print(d[0].replace(':','-') if d else 'sha256-e56a899b1540860385465756dd308c84417410b94dbc1c380adffd20a921ca60')"; }
CU=$(ls -d $L/cuda_v13 2>/dev/null || ls -d $L/cuda_v12)
(GGML_BACKEND_PATH=$CU/libggml-cuda.so LD_LIBRARY_PATH=$L:$CU nohup $L/llama-server --model $O/blobs/$(blob model) --mmproj $O/blobs/$(blob projector) \
  --port $P --host 127.0.0.1 --no-webui -ngl 99 -np $NP -c $((CTX * NP)) --cache-type-k q8_0 --cache-type-v q8_0 --flash-attn on -b 512 -ub 512 \
  --no-jinja --chat-template chatml -t ${THREADS:-4} $LLAMA_EXTRA > $W/llama-$P.log 2>&1 &)
for i in $(seq 1 120); do curl -s -m 2 127.0.0.1:$P/health | grep -q ok && { echo "llama-server $P up, $NP slots"; exit 0; }; sleep 1; done
echo "llama-server $P DOWN: $W/llama-$P.log"; tail -5 $W/llama-$P.log; exit 1
