# Ollama's 4 servers (the best so far) against one llama-server writing many answers at once (6 Nov night): the aims test's
# 60 asks per copy, as many copies at once as the arm has slots (servers). Asks a second. Run ON the pod after setup.sh:
#   bash llamabench.sh   (then the arms in order; nothing else on the card)
cd /workspace/ash4/sim2d; C="runs/pod/aims/aims-s5-cases.jsonl runs/pod/aims/aims-s7-cases.jsonl runs/pod/aims/aims-s13-cases.jsonl"
down() { for p in $(pgrep -x ollama) $(pgrep -x llama-server); do kill $p; done; sleep 6; }
go() { local label=$1 n=$2; shift 2; local t0=$(date +%s.%N); for i in $(seq 1 $n); do env "$@" LLAMA_I=$i timeout 1200 node tests/fair/aims.mjs qwen3.5:4b base $C --tag=lb-${label// /-}-$i > /dev/null 2>&1 & done; wait
  python3 -c "import time;s=time.time()-$t0;print(f'$label: {60*$n} asks in {s:.1f} s, {60*$n/s:.2f} asks a second')"; }
if [ -z "$SKIP_OLLAMA" ]; then   # (SKIP_OLLAMA=1: the llama arms only)
down; bash tests/pod/servers.sh 4 > /dev/null
for i in 1 2 3 4; do curl -s localhost:$((11434+i))/api/generate -d '{"model":"qwen3.5:4b","prompt":"hi","stream":false,"think":false,"options":{"num_predict":1}}' > /dev/null; done
t0=$(date +%s.%N); for i in 1 2 3 4; do LLM_URL=http://localhost:$((11434+i))/api/chat timeout 1200 node tests/fair/aims.mjs qwen3.5:4b base $C --tag=lb-oll-$i > /dev/null 2>&1 & done; wait
python3 -c "import time;s=time.time()-$t0;print(f'ollama 4 servers: 240 asks in {s:.1f} s, {240/s:.2f} asks a second')"
fi
for NP in 8 16; do down; if ! bash tests/pod/llama.sh $NP 8192 11440 > /tmp/ll.out; then echo "llama-server down, arm skipped:"; tail -3 /tmp/ll.out; continue; fi; tail -1 /tmp/ll.out; go "llama $NP slots" $NP LLAMA=http://127.0.0.1:11440; done
down; echo done
