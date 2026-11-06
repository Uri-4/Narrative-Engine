# How many model servers a pod card carries (6 Nov): N servers (servers.sh), each sent the aims test's 60 asks at once, one
# stream each; total asks a second. Run ON the pod, nothing else on the card:  bash bench.sh 1 2 4 6
cd /workspace/ash/sim2d; C="runs/pod/aims/aims-s5-cases.jsonl runs/pod/aims/aims-s7-cases.jsonl runs/pod/aims/aims-s13-cases.jsonl"
for N in "$@"; do bash /workspace/ash/sim2d/tests/pod/servers.sh $N > /dev/null
  for i in $(seq 1 $N); do curl -s localhost:$((11434+i))/api/generate -d '{"model":"qwen3.5:4b","prompt":"hi","stream":false,"think":false,"options":{"num_predict":1}}' > /dev/null; done
  t=$(date +%s.%N); for i in $(seq 1 $N); do LLM_URL=http://localhost:$((11434+i))/api/chat node tests/fair/aims.mjs qwen3.5:4b base $C --tag=bench-$N-$i > /dev/null & done; wait
  s=$(echo "$(date +%s.%N) - $t" | bc); echo "$N servers: $((60*N)) asks in ${s} s, $(echo "scale=2; 60*$N/$s" | bc) asks a second"
done
