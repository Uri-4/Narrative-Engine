# The pod's model servers for sims (7 Nov): n llama-servers (llama.sh, the one Ollama carries), one per sim, each with a few
# slots, so a sim's calls are written side by side. Measured on an A5000, the four l10 villages, 20 min, twice: 224 and 225
# talks against 193 and 192 on Ollama's 4 servers (servers.sh), +17%; one llama-server of 16 slots for all four lost (178), its
# one loop the bottleneck; 8 slots a server, 215; one thread a server, 230 (each server holds one core either way; the card 97-98% busy). Ports 11441..; a sim on the k-th: births-headless
# --llama=http://127.0.0.1:$((11440+k)) --llm-parallel=4 (the embedder stays on setup.sh's Ollama, 11434).
# Run ON the pod after setup.sh:  bash llamas.sh [n=4] [slots=4] [context a slot=8192]
N=${1:-4}; NP=${2:-4}; CTX=${3:-8192}; D=$(dirname "$0")
for k in $(seq 1 $N); do THREADS=${THREADS:-1} bash $D/llama.sh $NP $CTX $((11440 + k)) || exit 1; done
