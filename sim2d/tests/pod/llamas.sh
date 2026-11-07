# The pod's model servers for sims (7 Nov): n llama-servers (llama.sh, the one Ollama carries), one per sim, each with a few
# slots, so a sim's calls are written side by side, under CUDA's MPS daemon, so the servers' work shares the card at once instead
# of taking turns. Measured on an A5000, the four l10 villages, 20 min (talks done): Ollama's 4 servers (servers.sh) 193, 192;
# 4 llama-servers x 4 slots 224, 225, 230, 230; the same under MPS 269, 288 (+45% on Ollama). Lost: one server of 16 slots for
# all four 178 (its one loop the bottleneck), 2 x 8 slots 208, 4 x 8 slots 215 (270 under MPS). Ports 11441..; a sim on the k-th:
# births-headless --llama=http://127.0.0.1:$((11440+k)) --llm-parallel=4 (the embedder stays on setup.sh's Ollama, 11434).
# Run ON the pod after setup.sh:  bash llamas.sh [n=4] [slots=4] [context a slot=8192]   (NOMPS=1: without the daemon)
N=${1:-4}; NP=${2:-4}; CTX=${3:-8192}; D=$(dirname "$0")
# (the sims' environment needs nothing: MPS is the servers' business; the pipe directory must match between daemon and servers)
if [ -z "$NOMPS" ]; then export CUDA_MPS_PIPE_DIRECTORY=/tmp/mps CUDA_MPS_LOG_DIRECTORY=/tmp/mps-log; mkdir -p /tmp/mps /tmp/mps-log
  echo get_server_list | nvidia-cuda-mps-control > /dev/null 2>&1 || nvidia-cuda-mps-control -d || { echo "MPS failed"; exit 1; }; fi
for k in $(seq 1 $N); do THREADS=${THREADS:-1} bash $D/llama.sh $NP $CTX $((11440 + k)) || exit 1; done
