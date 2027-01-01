# Narrative Engine

A village that writes its own story.

**Ashwick** is a medieval village of about 40 people. There are no quests, no scripted events and no plot. The villagers
live by simple rules: they work, eat, pay rent, meet, and talk. A small language model, running on your own machine,
gives them their words. Everything that happens after that comes from what they say to each other.

A rumour at the well can spread through the village, become someone's grudge, turn into a plan that others join or
resist, end in a deed, and come back as news that starts the next argument. Nobody wrote that story in advance.

You can watch it happen, or walk into the village yourself and take part.

## Try it

Everything lives in [`sim2d/`](sim2d/). You need [Node 18.19+](https://nodejs.org) and Python 3.

```sh
git clone https://github.com/Uri-4/Narrative-Engine.git
cd Narrative-Engine/sim2d
python3 serve.py          # open http://localhost:8765/?seed=4&days=3
```

That gives you the village on a map, with no model needed. To hear the villagers talk, install
[Ollama](https://ollama.com) and the two models (about 4 GB; a 6 GB graphics card is ideal):

```sh
ollama pull qwen3.5:4b && ollama pull mxbai-embed-large
./lab.sh                  # prints the address to open
```

No graphics card? Read a recorded run. [`sim2d/sample/s13.log`](sim2d/sample/s13.log) is the best so far: a scolding
before dawn becomes a plot, an attack and a wish for revenge within two days. The
[guide](sim2d/README.md#a-run-worth-reading) shows where to look.

The full guide, with controls, how it works and what's still rough, is in **[`sim2d/README.md`](sim2d/README.md)**.

## Also here

- [`NARRATIVE_LAYER_BRIEF.md`](NARRATIVE_LAYER_BRIEF.md): the original design brief the village grew from.
- [`CLAUDE.md`](CLAUDE.md): the design principles the project follows, written for the AI assistant that helps build it.
