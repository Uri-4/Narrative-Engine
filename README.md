# Narrative Engine: Ashwick

**The project is in [`sim2d/`](sim2d/). Start with [`sim2d/README.md`](sim2d/README.md).**

Ashwick is a medieval village of about 40 people that makes its own story. Nothing in it is scripted: no quests, no
plot beats, no list of events. A small local language model voices the villagers' talk; everything else is rules.
A sentence said at a well can spread, be taken up as a goal, gather a plot, turn into a deed, and come back as news
that the village argues over.

## Quick start

    git clone https://github.com/Uri-4/Narrative-Engine.git
    cd Narrative-Engine/sim2d
    node doctor.mjs        # what this machine has and lacks
    npm test               # the offline tests: no model, no network, about 10 seconds
    python3 serve.py       # the lab: open http://localhost:8765/?seed=4&days=3

To play it with villagers who talk (needs [Ollama](https://ollama.com), about 4 GB of models, ideally a 6 GB GPU):

    ollama pull qwen3.5:4b && ollama pull mxbai-embed-large
    ./lab.sh               # the lab with voiced villagers; prints the address to open
    ./demo.sh              # or a 15-minute headless village run: tail -f runs/demo/s5.log

No GPU? [`sim2d/sample/s5.log`](sim2d/sample/s5.log) is a recorded run of `./demo.sh`.

Needs Node 18.19+ and Python 3. Every model call is local.

## The rest of this folder

The files at the top level (`engine.html`, `core.js`, `world.js`, `examples/` and the rest) are an earlier 3D
prototype, kept for reference. `NARRATIVE_LAYER_BRIEF.md` is the design brief the village grew from, and
`CLAUDE.md` holds the design principles the work follows.
