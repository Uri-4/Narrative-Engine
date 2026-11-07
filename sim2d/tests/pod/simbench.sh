# The sim itself as the yardstick (6 Nov night): the four l10 villages (B and (a), seeds 5 and 13) for MIN minutes on each setup,
# on the same card. How far each village got (its last talk's time, and talks), and each run's --timing table (the sims stop
# themselves at --wall, so it prints). Setups (ARMS, default all three):
#   llama   one llama-server with 16 slots, each sim 4 calls in flight
#   llama4  four llama-servers, 4 slots each, one per sim (one server's loop as the bottleneck, apart from batching)
#   ollama  Ollama's 4 servers, one sim each, 2 in flight, as l10 ran
# 6 Nov night, A5000, 40 min: llama 259 talks, ollama 335.   Run ON the pod after setup.sh:  bash simbench.sh [MIN=40]
cd /workspace/ash4/sim2d; MIN=${1:-40}; mkdir -p runs/simbench
F="--adults=3 --lore --hearsay --thoughts --hear-said --director --salience=2 --minds --world --food --plan-log --timing --live=false --dissonance=0 --model=qwen3.5:4b --voice-model=qwen3.5:4b --embed-url=http://localhost:11434/api/embed --wall=$MIN"
arms=("b-s5 5 " "b-s13 13 " "a-s5 5 --talk-over-own" "a-s13 13 --talk-over-own")
# (only ours: Ollama runs its own llama-server under it, for the embedder)
down() { for p in $(pgrep -x llama-server); do tr '\0' ' ' < /proc/$p/cmdline | grep -q -- "--port 1144" && kill $p; done
  for P in 11435 11436 11437 11438; do for p in $(pgrep -x ollama); do grep -qa "127.0.0.1:$P" /proc/$p/environ 2>/dev/null && kill $p; done; done; sleep 5; }
report() { for a in "${arms[@]}"; do set -- $a; f=runs/simbench/$1-$ARM.log; echo "$ARM $1: $(grep -o '^── day [0-9]* [0-9:]*' $f | tail -1 | cut -c4-) · $(grep -c '^── day' $f) talks"; done; }
# url k: the k-th sim's model server (1-4)
sims() { local i=0; for a in "${arms[@]}"; do set -- $a; local name=$1 seed=$2; shift 2; i=$((i+1))
  PLANNER=qwen3.5:4b timeout $((MIN*60+900)) nice node births-headless.js --seed=$seed --days=10 --out=simbench/$name-$ARM $F "$@" $(url $i) > runs/simbench/$name-$ARM.log 2>&1 & done; wait; report; }
# (the embedder, setup.sh's Ollama on 11434, for every arm)
curl -s -m 2 localhost:11434/api/version > /dev/null || MODELS="mxbai-embed-large qwen3.5:4b" THREADS=2 bash tests/pod/setup.sh > /dev/null || exit 1
for ARM in ${ARMS:-llama llama4 ollama}; do down; case $ARM in
  llama)  bash tests/pod/llama.sh 16 16384 11440 > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }
          url() { echo "--llama=http://127.0.0.1:11440 --llm-parallel=4"; } ;;
  llama4) for k in 1 2 3 4; do THREADS=2 bash tests/pod/llama.sh 4 8192 $((11440+k)) > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }; done
          url() { echo "--llama=http://127.0.0.1:$((11440+$1)) --llm-parallel=4"; } ;;
  ollama) bash tests/pod/servers.sh 4 > /dev/null
          url() { echo "--llm-url=http://localhost:$((11434+$1))/api/chat"; } ;;
esac; sims; done
down; echo done
