# The sim itself as the yardstick (6 Nov night): the four l10 villages (B and (a), seeds 5 and 13) for MIN minutes on each setup,
# on the same card. How far each village got (its last talk's time, and talks), and each run's --timing table (the sims stop
# themselves at --wall, so it prints). Setups (ARMS, default all three):
#   llama   one llama-server with 16 slots, each sim 4 calls in flight
#   llama4  four llama-servers, 4 slots each, one per sim (one server's loop as the bottleneck, apart from batching)
#   llama4p8  four llama-servers, 8 slots each, each sim 8 calls in flight
#   llama4kv16  llama4 with the attention cache in f16 (Ollama's q8_0 saves memory, costs work a token)
#   llama5  five villages (b-s21 added), five servers of 4 slots
#   llamas  tests/pod/llamas.sh as it stands (MPS, 4 x 4); llamasR the same with the planner's reason sentence back (--plan-reason)
#   llamasW  llamas with BIRTH.claimPrompt 'whole' and MIND.objCompact on (8 Nov: the extractor -45% time on llama-server, objective -21% tokens)
#   llama2  two llama-servers, 8 slots each, two sims on each, 4 calls in flight a sim
#   (MPS=1: the CUDA sharing daemon runs, so the servers' work shares the card at once rather than taking turns)
#   ollama  Ollama's 4 servers, one sim each, 2 in flight, as l10 ran
# (LT: threads a llama-server, llama4 arm)
# 6 Nov night, A5000, 40 min: llama 259 talks, ollama 335. 7 Nov, A5000, 20 min: llama 178, llama2 208, llama4 224-230, llama4p8 215,
# ollama 193; MPS=1: llama4 269, 288, 279, llama4p8 270, llama4kv16 252 (each server 4.6 GB); another A5000 host: llama5 226
# (five villages, card 64% busy) against llama4 214 (78%): a fifth village barely adds. 7 Nov late, a third A5000 host:
# llamas 279 (card 89%) against llamasR 270 (97%): the launcher runs end to end; the planner without its reason sentence
# does as many talks for less card (within the 269-288 spread of llama4 under MPS, so the gain is headroom, not talks).
# Same host, later: llamas with MIND.readCompact 'names' and MIND.objLean on, 297 talks (card 90%), 78 news lines (◆) against
# 57, goals or objectives come about 14 against 7: as fast, and more of the chain from aim to news in the same 20 minutes.
# With MIND.readLean and BIRTH.agreeLean on too (the other A5000 host, bxci): 290 talks, card 90%, news 67, come about 19; that
# host's earlier llama4 214 had a stray fifth sim beside it, so no clean same-host figure there.   Run ON the pod after setup.sh:  bash simbench.sh [MIN=40]
cd /workspace/ash4/sim2d; MIN=${1:-40}; mkdir -p runs/simbench
F="--adults=3 --lore --hearsay --thoughts --hear-said --director --salience=2 --minds --world --food --plan-log --timing --live=false --dissonance=0 --model=qwen3.5:4b --voice-model=qwen3.5:4b --embed-url=http://localhost:11434/api/embed --wall=$MIN"
four=("b-s5 5 " "b-s13 13 " "a-s5 5 --talk-over-own" "a-s13 13 --talk-over-own")
# (only ours: Ollama runs its own llama-server under it, for the embedder)
down() { for p in $(pgrep -x llama-server); do tr '\0' ' ' < /proc/$p/cmdline | grep -q -- "--port 1144" && kill $p; done
  for P in 11435 11436 11437 11438; do for p in $(pgrep -x ollama); do grep -qa "127.0.0.1:$P" /proc/$p/environ 2>/dev/null && kill $p; done; done; sleep 5; }
report() { for a in "${arms[@]}"; do set -- $a; f=runs/simbench/$1-$ARM.log; echo "$ARM $1: $(grep -o '^── day [0-9]* [0-9:]*' $f | tail -1 | cut -c4-) · $(grep -c '^── day' $f) talks"; done; }
# url k: the k-th sim's model server (1-4)
sims() { local i=0 ps=(); for a in "${arms[@]}"; do set -- $a; local name=$1 seed=$2; shift 2; i=$((i+1))
  PLANNER=qwen3.5:4b timeout $((MIN*60+900)) nice node births-headless.js --seed=$seed --days=10 --out=simbench/$name-$ARM $F "$@" $(url $i) > runs/simbench/$name-$ARM.log 2>&1 & ps+=($!); done; wait "${ps[@]}"; report; }   # (only the sims: the use sampler runs on)
# (the embedder, setup.sh's Ollama on 11434, for every arm)
curl -s -m 2 localhost:11434/api/version > /dev/null || MODELS="mxbai-embed-large qwen3.5:4b" THREADS=2 bash tests/pod/setup.sh > /dev/null || exit 1
if [ -n "$MPS" ]; then export CUDA_MPS_PIPE_DIRECTORY=/tmp/mps CUDA_MPS_LOG_DIRECTORY=/tmp/mps-log; mkdir -p $CUDA_MPS_PIPE_DIRECTORY $CUDA_MPS_LOG_DIRECTORY
  nvidia-cuda-mps-control -d && sleep 2 && echo get_server_list | nvidia-cuda-mps-control > /dev/null && echo "MPS on" || { echo "MPS failed"; exit 1; }; fi
for ARM in ${ARMS:-llama llama4 ollama}; do down; arms=("${four[@]}"); case $ARM in   # (each arm its own list: llama5 adds one)
  llama)  bash tests/pod/llama.sh 16 16384 11440 > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }
          url() { echo "--llama=http://127.0.0.1:11440 --llm-parallel=4"; } ;;
  llama4) for k in 1 2 3 4; do THREADS=${LT:-2} bash tests/pod/llama.sh 4 8192 $((11440+k)) > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }; done
          url() { echo "--llama=http://127.0.0.1:$((11440+$1)) --llm-parallel=4"; } ;;
  llama4p8) for k in 1 2 3 4; do THREADS=2 bash tests/pod/llama.sh 8 8192 $((11440+k)) > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }; done
          url() { echo "--llama=http://127.0.0.1:$((11440+$1)) --llm-parallel=8"; } ;;
  llama4kv16) for k in 1 2 3 4; do LLAMA_EXTRA="--cache-type-k f16 --cache-type-v f16" THREADS=${LT:-2} bash tests/pod/llama.sh 4 8192 $((11440+k)) > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }; done
          url() { echo "--llama=http://127.0.0.1:$((11440+$1)) --llm-parallel=4"; } ;;
  llama5) arms+=("b-s21 21 ")   # (a fifth village on the same card: does the pod do more in all, or only share the same)
          for k in 1 2 3 4 5; do THREADS=${LT:-1} bash tests/pod/llama.sh 4 8192 $((11440+k)) > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }; done
          url() { echo "--llama=http://127.0.0.1:$((11440+$1)) --llm-parallel=4"; } ;;
  llamas|llamasR|llamasW) bash tests/pod/llamas.sh > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }   # (the launcher itself, MPS and all)
          R=$([ $ARM = llamasR ] && echo --plan-reason; [ $ARM = llamasW ] && echo --claim-prompt=whole --obj-compact); url() { echo "--llama=http://127.0.0.1:$((11440+$1)) --llm-parallel=4 $R"; } ;;
  llama2) for k in 1 2; do THREADS=${LT:-2} bash tests/pod/llama.sh 8 8192 $((11440+k)) > /tmp/ll.out || { tail -3 /tmp/ll.out; exit 1; }; done
          url() { echo "--llama=http://127.0.0.1:$((11440+($1+1)/2)) --llm-parallel=4"; } ;;
  ollama) bash tests/pod/servers.sh 4 > /dev/null
          url() { echo "--llm-url=http://localhost:$((11434+$1))/api/chat"; } ;;
esac
  # the card's and the CPUs' use, sampled every 30 s while the sims run
  (while sleep 30; do echo "$(nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits) $(cut -d' ' -f1 /proc/loadavg)"; done > runs/simbench/use-$ARM.txt) & U=$!
  (sleep 600; top -b -n1 -w 160 | head -30 > runs/simbench/top-$ARM.txt) &
  nvidia-smi --query-compute-apps=pid,used_memory --format=csv,noheader > runs/simbench/mem-$ARM.txt
  sims; kill $U; echo "$ARM card $(awk '{g+=$1; l+=$2} END {printf "%.0f%% busy, load %.1f", g/NR, l/NR}' runs/simbench/use-$ARM.txt)"; done
down; [ -n "$MPS" ] && echo quit | nvidia-cuda-mps-control; echo done
