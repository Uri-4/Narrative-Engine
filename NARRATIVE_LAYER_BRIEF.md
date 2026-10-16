# Narrative Engine — Emergent Narrative Layer

**Handoff brief for Claude Code**
**Status: DRAFT — every architectural choice below is tentative.**

---

## 0. How to read this document (read this first)

This is not a specification. It is a snapshot of current thinking about one layer of a
larger project, written down so you and I share context — not so you can implement it
wholesale.

Concretely:

- **Nothing here is decided.** Where I name a data structure, an algorithm, or a
  boundary, treat it as *the current leading candidate*, not a committed decision. The
  phrase "we use X" everywhere in this doc means "X is where my thinking currently
  points, pending a reason to change."
- **Open forks must stay open.** Several places below flag an unresolved fork
  (e.g. single vs. mixture Gaussians). Do not silently pick one and build past it.
  Surface it, sketch both if cheap, and let me choose.
- **When a task touches meaning, stop and ask.** See §7 (mechanism/meaning split).
  You own mechanism. I own meaning. If a task requires deciding what a belief *is* or
  how narrative weight is *assigned*, that's mine — flag it rather than guessing.

If any instinct you have conflicts with the above, say so. Push back. The draft is
supposed to move.

--
## 1. What the narrative layer is (the premise)

The narrative layer is the part of the world that produces *meaning over time*: who
believes what, which factions cohere, which stories spread, which figures accrue enough
significance to reshape the world around them. It is the machinery that lets background
plot, gods, rivalries, and reputations **emerge** from local interactions rather than be
authored.

The guiding claim (tentative, but it's the spine of the whole thing): *specificity
emerges from history, and history emerges from the system running.* An NPC feels
specific not because someone wrote them, but because they are the accumulated product of
a specific chain of events or memetic/belief drift (if history is based on gaussian poropagation then history is what is believed). The layer's job is to make that accumulation happen cheaply
and legibly.

---

## 2. Core objects (current hypothesis)

These are working definitions. Names and fields are placeholders to argue against.

**NPC / biography.** An agent carrying accumulated state: origin, faction membership, a
belief set, a relationship web, key past events ("threshold events" they lived through),
a current affective state, and a relationship to the player. The biography is the *self*.
Dialogue and behavior are read off it. A compressed form of the biography (a few hundred
tokens) is what gets handed to the LLM at dialogue time — the full record stays in state.

**Belief.** A stance an NPC holds about something (a person, a god, a faction, an event).
Beliefs have *strength/conviction* and propagate between NPCs through interaction. **How
a belief is represented mathematically is an open fork — see §4.**

**Faction.** Not a placed entity — an emergent cluster of NPCs whose beliefs point at the
same attractor. Factions should fall out of the belief layer, not be declared.

**Narrative weight.** A scalar (or vector — undecided) capturing how much narrative
significance is concentrated on an entity. Crossing weight thresholds is what promotes
things: a priest into a prophet, a rumor into consensus, a believed-in god into a
world-affecting entity. **What actually determines weight is the deepest unsolved design
problem in the whole system — do not paper over it.** It needs to be computable enough to
run, loose enough to still surprise.

**Threshold event.** A discrete promotion that fires when accumulated state crosses a
line: a god becomes "real," a faction crystallizes, an NPC gets promoted to a richer
dialogue model. These are the moments where quantitative drift becomes qualitative
change.

**Latent / underground state.** When beliefs or factions lose, they do **not** delete.
They compress into latent pressure and wait — resurfacing if conditions shift (hardship,
a charismatic figure, another threshold event). Defeated states persisting as latent
pressure is a design requirement, not an optimization. Any model of belief that makes
"losing" equal "gone" is wrong for this project.

---

## 3. Belief propagation — the central mechanism

The gossip/belief-spread system is the heart of the narrative layer. Beliefs move between
NPCs through interaction and settle toward local consensus, while conflicting beliefs
contest rather than cleanly overwrite.

**Current leading candidate: Gaussian Belief Propagation (GBP).** It gives a principled,
local, incremental way for beliefs to propagate and for confidence to accumulate, which
fits a chunked world where computation should stay local.

**⚠ OPEN FORK — do not resolve unilaterally:**

- **Single Gaussian per belief** — simpler, cheaper. But it collapses conflict: an NPC
  can't genuinely hold two contested beliefs, only a blurred average.
- **Mixture of Gaussians per belief** — lets an NPC carry real internal contradiction and
  lets the "underground/latent" requirement (§3) express naturally as a suppressed mode.
  More expensive, more moving parts.

This fork changes what the belief layer can *represent*, so it changes everything
downstream. If you build a probe, ideally make it swappable between the two so I can feel
the difference on the same scenario. Flag, don't choose.

**Also undecided:** how narrative weight (§3) hooks into propagation — whether weight is
an input that biases spread, an output that accumulates from it, or both.

---

## 4. Dialogue generation

NPCs don't have scripted lines; they speak from their biography.

Current sketch (tentative): a dialogue turn is a local LLM call (Ollama) whose context is
the biography. Cost/latency is managed by **tiering**
(cheap model for background NPCs, capable model only for narratively promoted ones),
**aggressive caching** (an NPC you haven't engaged recently updates via cheap state
numbers, not fresh generations)(chunking for a large simulation wherein unloaded npcs run as simple algorithmic state machines), and a **consistency-filter pass** that checks generated
dialogue against world state (checking knowledge clearance level against tiered world information document) and regenerates or falls back on failure so the player never
sees the seam.

dialogue can be flagged and the results of a dialogue or even a player action can change the npc biography.

Jailbreak posture: the NPC is a *constrained character*, not an open assistant — tight
system prompt, no real-world knowledge in context, nothing sensitive to extract. This
shrinks the attack surface but does **not** make it immune; the realistic failure is a
character breaking frame or being used to generate content the world shouldn't host.
Treat jailbreak-resistance as a real, ongoing concern, not a solved one. Character instructions and keyword filters.

All of this is a sketch. If the tiering or the filter feels wrong once you touch it, say
so.

---

## 5. Narrative-state persistence

Narrative state persists across sessions (`localStorage`-style baseline). The
narrative-layer version of chunk compression applies: regions/NPCs not currently "loaded"
should keep evolving as cheap macro numbers (belief aggregates, faction weights) and only
"develop" back into detailed individual state when attention returns. The world keeps
living everywhere at low resolution, high resolution only where the player is looking.

This is a target property, not a built system. How compression/expansion actually works
for beliefs is unspecified and open.

---

## 6. The mechanism/meaning split (delegation boundary)

This is how I want to divide work between us. It is the most important operational part of
this document.

**You (Claude Code) build mechanism.** The parts that are "make the numbers move
correctly": state plumbing, persistence,
caching, the dialogue-call pipeline, compression/expansion machinery, test harnesses,
probes, game physics and simulation logic. Build these, propose designs, refactor, optimize. Ensure i understand the concepts.

**I own meaning.** The parts that are "what the numbers *mean*": what a belief is, how
narrative weight is assigned, what counts as a threshold, what promotion should feel like,
what an emergent god or faction *is*, the core mechanisms, the propagation system,  the soul of the project.

**The rule:** when a task can't be completed without making a meaning decision, stop and
surface it rather than choosing a plausible default. A silent meaning-choice buried in
mechanism code is a failure mode I'm trying to prevent. It's expected to
say "I can build the mechanism, but it needs a decision about X."

---

## 7. Consolidated open questions

None of these should be closed without me:

1. **Single vs. mixture Gaussians vs other system options** for belief propagation (§4) — the big one.
2. **Narrative weight**: what determines it; scalar vs. vector; how it couples to
   propagation (§3, §4).
3. **Threshold semantics**: what promotions exist, what triggers them, what they produce
   (§3).
4. **Latent-state mechanics**: how defeated beliefs compress, persist, and resurface (§3).
5. **Chunk compression for beliefs**: how narrative state compresses and re-expands (§6).
6. **Dialogue tiering & consistency-filter**: whether the sketched pipeline survives
   contact (§5).
---

