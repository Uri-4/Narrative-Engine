// The overhead layer: a village-wide register of every claim that exists, where it came from,
// and how widely it is held. Villagers never read it. It exists so births can be checked against
// what is already known (deduplication) and so a designer can see the village's ideas at a glance.
//
// Entry: { id, label, topic, value, origin, from, retellings, reinventions }
//   origin       { kind: 'scenario' } or { kind: 'conversation', t, by, with, excerpt, why }
//   from         the claim it grew out of (id) or null
//   reinventions how many other conversations independently arrived at the same idea
import { MIN_PER_DAY } from './village.js';
import { appealFromPeople } from './appeal.js';
import { embed } from './llm.js';

const STOP = new Set(('the a an of to and or in on at is was were be been are it its that this they them their ' +
  'he she his her we our us you your i my me for with from by as has have had not no but so if than then ' +
  'there what who will would could should may might all any some into about over our').split(' '));
const words = s => new Set(s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));

// `ignore`: words that don't tell claims apart (the topic names). Without it "Lord Garen wrongs us"
// matched "Lord Garen is just" on the name alone.
export function overlap(a, b, ignore = new Set()) {
  const A = new Set([...words(a)].filter(w => !ignore.has(w))), B = new Set([...words(b)].filter(w => !ignore.has(w)));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

// How much of a new claim's wording is already in a known one (shares of the NEW claim's words). The symmetric
// overlap() above divides by the shorter claim, so a detailed new claim that merely contains a short known one
// ("…brought the blight with their dark ways and foreign magic") counted as the same claim and its detail was lost.
export function coverage(text, known, ignore = new Set()) {
  const A = [...words(text)].filter(w => !ignore.has(w)), B = new Set([...words(known)].filter(w => !ignore.has(w)));
  return A.length ? A.filter(w => B.has(w)).length / A.length : 0;
}

// Which question (topic) a claim belongs to: the topic of the closest single text (its question, label or one of its
// claims), by share of the claim's words found there, with crude stems ("traders"/"trader", "fails"/"failed").
// Matching against single texts, not a topic's whole vocabulary, keeps a big topic from swallowing everything.
// On 43 hand-marked claims (tests/topic): 41 right at 0.1; asking the LLM to pick from the list got 24–34.
const QSTOP = new Set('what why did does how which happened happening village villagers villager being truly really just always never often says said'.split(' '));
export const stems = s => new Set([...words(s)].filter(w => !QSTOP.has(w)).map(w => w.slice(0, 5)));
// What a claim is about: its opening words, up to the first verb ("The miller's tolls are keeping…" → miller, tolls).
// A villager's name in that place ("Beatrix has seen…") says who saw it, not what it's about, so then the whole claim counts.
const VERB = /^(is|are|was|were|has|have|had|will|would|can|could|should|must|did|does|do|took|takes|take|brought|brings|keeps|keep|made|makes|never|always|seen|saw|knows|need|needs|wants|stole|steals|hid|hides|owes|got|gets)$/i;
export function subjectOf(sim, text) {
  const head = [];
  for (const w of text.replace(/[^A-Za-z' ]/g, ' ').split(/\s+/).filter(Boolean)) { if (VERB.test(w)) break; head.push(w); }
  const names = new Set([...sim.agents.flatMap(a => [...stems(a.name)]), 'stran']);   // 'stran': you, the stranger ("A stranger has seen…")
  const st = [...stems(head.join(' '))];
  return st.length && !st.every(w => names.has(w)) ? st : [...stems(text)];
}

// Subject gate (15 Oct): a question is only a candidate if the question itself shares a word with what the claim is about.
// Without it a claim joined whichever question shared any word: "the miller's tolls keep the salt cart away" went to
// the salt question, and the miller story was scattered over "crops" and "salt" (run v7). Replayed on v7's 78 claims:
// 7 questions → 17, the miller claims 11+4 under other questions → 12 under one of their own.
export function closestTopic(sim, cat, text) {
  const A = stems(text), S = subjectOf(sim, text);
  let best = null, score = 0;
  if (!A.size) return { topic: null, score: 0 };
  for (const t of sim.topics) {
    if (t.open) continue;
    const Q = stems(`${t.label} ${t.question || ''}`);
    if (BIRTH_SUBJECT.on && !S.some(w => Q.has(w))) continue;
    const texts = [t.label, t.question || '', ...cat.list().filter(e => e.topic === t.id).map(e => e.label)];
    for (const x of texts) {
      const B = stems(x);
      const s = [...A].filter(w => B.has(w)).length / A.size;
      if (s > score) { score = s; best = t.id; }
    }
  }
  return { topic: best, score };
}
export const BIRTH_SUBJECT = { on: true };   // switch for comparison (tests/topic)

// Question matching by meaning (15 Oct): each claim as an embedding, minus what all village talk has in common (the
// running mean of the setting's sentences and every claim so far), so what's left is what tells claims apart. Raw, every
// claim looked alike (at 0.7 all 78 of v7's claims made one question). A claim joins the question holding its closest
// claim, if that's at least `threshold` alike. Replayed live on v7 / v8 at 0.3: 17 / 15 questions, the miller's claims
// together (14 / 10), v8's two "salt shortage" questions merged; words + subject gave 17 / 22. (Since changed to the
// question's founding claim, below.)
// Is a new claim a meme already known, in other words? (19 Oct) mxbai embeddings, uncentred, and the two must be about
// the same one (the first villager each names): on 60 hand-labelled pairs (tests/memes) 55 right, none wrongly joined, no
// model call; on 150 real w21 pairs 136 right. nomic + the same check: 48. Returns { entry, score } or null.
// unit vectors by model and text, one store for Dups and Meaning (22 Oct sweep: each kept its own, so a new claim was embedded
// by both, the same model giving the same vector)
const UNIT = new Map();
const unitStore = model => UNIT.get(model) || UNIT.set(model, new Map()).get(model);
export class Dups {
  constructor(sim, model) { this.sim = sim; this.model = model; this.v = unitStore(model); this.who = new Map(); }
  async vectors(texts) {
    const need = [...new Set(texts.filter(t => !this.v.has(t)))];
    for (let i = 0; i < need.length; i += 64) {
      const got = await embed(need.slice(i, i + 64), this.model);
      if (!got) return null;
      need.slice(i, i + 64).forEach((t, k) => { const x = got[k], m = Math.hypot(...x); this.v.set(t, x.map(y => y / m)); });
    }
    return texts.map(t => this.v.get(t));
  }
  // the first villager a text names (the lord by his name): who it is about
  subject(text) {
    if (this.who.has(text)) return this.who.get(text);
    let best = null, at = Infinity;
    for (const a of this.sim.agents) { const n = a.name.split(' ')[0], m = new RegExp(`\\b${n}\\b`).exec(text); if (m && m.index < at) { at = m.index; best = n; } }
    this.who.set(text, best);
    return best;
  }
  async nearest(cat, text) {
    const entries = cat.list().filter(e => e.label !== text);
    const vs = await this.vectors([text, ...entries.map(e => e.label)]);
    if (!vs) return null;
    const me = vs[0], who = this.subject(text);
    let entry = null, score = -1;
    entries.forEach((e, i) => { const w = this.subject(e.label); if (who && w && who !== w) return;   // (about someone else: another meme)
      const s = vs[i + 1].reduce((a, x, k) => a + x * me[k], 0); if (s > score) { score = s; entry = e; } });
    // (named over: the new one names someone and the known one names no one; a named meme isn't merged into an anonymous one)
    return entry ? { entry, score, namedOver: !!who && !this.subject(entry.label) } : null;
  }
}

export class Meaning {
  constructor(sim) { this.sim = sim; this.model = 'mxbai-embed-large'; this.raw = unitStore(this.model); this.sum = null; this.n = 0; this.ready = false; }
  async vectors(texts) {
    const need = [...new Set(texts.filter(t => !this.raw.has(t)))];
    if (need.length) {
      const got = await embed(need, this.model);
      if (!got) return null;
      need.forEach((t, i) => { const v = got[i], m = Math.hypot(...v); this.raw.set(t, v.map(x => x / m)); });
    }
    return texts.map(t => this.raw.get(t));
  }
  add(v) { this.sum = this.sum ? this.sum.map((x, i) => x + v[i]) : [...v]; this.n++; }
  centred(v) { const w = v.map((x, i) => x - this.sum[i] / this.n), m = Math.hypot(...w); return w.map(x => x / m); }
  async start() {
    if (this.ready) return true;
    const seed = (this.sim.scenario.world || '').split(/(?<=[.;])\s+/).filter(Boolean);
    const vs = await this.vectors(seed.length ? seed : ['A village in late autumn.']);
    if (!vs) return false;
    vs.forEach(v => this.add(v));
    return (this.ready = true);
  }
  // The known claim closest in meaning: { entry, score }, or null. Embeddings miss negation ("Thomas would be stupid
  // enough…" vs "Thomas would not be foolish enough…" scored 0.63), so this only finds a candidate for the LLM's
  // same-claim check; it never decides. On v8: the 5 pairs at 0.75+ were rewordings that word overlap had missed.
  async nearestClaim(cat, text) {
    if (!(await this.start())) return null;
    const entries = cat.list().filter(e => e.label !== text);
    const vs = await this.vectors([text, ...entries.map(e => e.label)]);
    if (!vs) return null;
    const me = this.centred(vs[0]);
    let entry = null, score = -1;
    entries.forEach((e, i) => { const s = this.centred(vs[i + 1]).reduce((a, x, k) => a + x * me[k], 0); if (s > score) { score = s; entry = e; } });
    return entry ? { entry, score } : null;
  }

  // { topic, score }, or null if the embedding model can't be reached (the caller falls back to words)
  async closest(cat, text) {
    if (!(await this.start())) return null;
    const [v] = await this.vectors([text]) || [];
    if (!v) return null;
    this.add(v);
    const me = this.centred(v);
    // (19 Oct, p3: the steward's 18 memes landed on 11 questions, "Ceolwulf takes food rent unfairly" under "the dispute
    // between Wulfhere and Beorn") a claim about someone doesn't join a question that names others and not them
    const names = this.sim.agents.map(a => a.name.split(' ')[0]), named = t => names.filter(n => new RegExp(`\\b${n}\\b`).test(t));
    const mine = named(text);
    // each question's founding claim (below), their vectors asked for in one call: one at a time, a claim waited on a call per
    // question not yet held (22 Oct sweep)
    const founders = new Map();
    for (const e of cat.list()) if (e.topic != null && (!founders.has(e.topic) || (e.bornAt ?? 0) < (founders.get(e.topic).bornAt ?? 0))) founders.set(e.topic, e);
    if (founders.size && !(await this.vectors([...founders.values()].map(f => f.label)))) return null;
    let best = null, score = -1;
    for (const t of this.sim.topics) {
      if (t.open) continue;
      if (mine.length) { const theirs = named(t.label); if (theirs.length && !theirs.some(n => mine.includes(n))) continue; }
      // compared with the claim that raised the question (its earliest surviving one), not its closest claim: a question
      // with many claims always had one close enough, so after day 4 of a 12-day run (v11) no new question formed and
      // the big ones became catch-alls ("Emma's farm" took all harvest talk). Founding claim at 0.25, replayed on v11's
      // 237 claims: new questions kept forming all run (20/4/5/4 per quarter, was 17/4/1/0), biggest 15 claims (was 29).
      const founder = founders.get(t.id);
      if (!founder) continue;
      const vs = await this.vectors([founder.label]);
      if (!vs) return null;
      const s = this.centred(vs[0]).reduce((a, x, i) => a + x * me[i], 0);
      if (s > score) { score = s; best = t.id; }
    }
    return { topic: best, score };
  }
}


export class Catalogue {
  constructor(sim) {
    this.sim = sim;
    this.entries = new Map();
    this.rejected = [];     // candidates the checks turned away, kept for tuning
    this.talks = [];        // every LLM-voiced conversation, birth or not
    this.nextClaim = 1; this.nextTopic = 1;
    sim.onRetire = id => this.retire(id);
    sim.onRevive = id => this.revive(id);
    for (const c of sim.scenario.claims) {
      const first = sim.pendingEvents.filter(e => e.claim === c.id && e.day === 0).flatMap(e => e.targets);
      sim.baseClaims.get(c.id).appeal = appealFromPeople(first.map(i => sim.dispositions[i]));
      this.entries.set(c.id, { ...c, origin: { kind: 'scenario' }, from: null, reinventions: 0 });
    }
  }

  list() { return [...this.entries.values()]; }
  // the sim retired a claim: it leaves the catalogue (kept in .gone for the record)
  retire(id) { const e = this.entries.get(id); if (e) { this.entries.delete(id); (this.goneEntries ||= []).push({ ...e, goneAt: this.sim.t, latent: !!this.sim.baseClaims.get(id)?.latent }); } }
  // a latent belief come back (sim.revive): its entry as it was, the time it went and came back noted
  revive(id) {
    const k = (this.goneEntries || []).findLastIndex(e => e.id === id);
    if (k < 0) return;
    const { goneAt, latent, ...e } = this.goneEntries[k];
    this.goneEntries.splice(k, 1);
    this.entries.set(id, { ...e, back: [...(e.back || []), { gone: goneAt, t: this.sim.t }] });
  }
  topicLabel(id) { return this.sim.topics.find(t => t.id === id)?.label || id; }

  // Closest existing claim by shared content words (cheap first-pass dedupe).
  nearest(label) {
    const ignore = new Set(this.sim.topics.filter(t => !t.born).flatMap(t => [...words(t.label)]));
    let best = null, bestS = 0;
    for (const e of this.entries.values()) {
      const s = coverage(label, e.label, ignore);
      if (s > bestS) { bestS = s; best = e; }
    }
    return { entry: best, score: bestS };
  }

  // Register a born claim, opening a new topic if asked. Returns the entry.
  birth({ label, topic, newTopic, value, from, origin, about }) {
    if (!topic) {
      topic = `t${this.nextTopic++}`;
      // A born topic has one claim; its axis runs from doubting it to believing it.
      // every new question comes with a built-in "nothing to it" answer: with a single answer, everyone who heard the
      // rumour held it as their main view on the question (run v5: "Is Tom hiding something?", 28 of 28)
      this.sim.addTopic({ id: topic, label: newTopic || label, axis: ['doubts it', label], born: true, doubt: `${topic}-no` });
      this.sim.addClaim({ id: `${topic}-no`, topic, value: -0.7, label: "There's nothing to it", doubt: true });
    }
    const id = `n${this.nextClaim++}`;
    this.sim.addClaim({ id, topic, value, label, about, by: origin.by, appeal: this.sim.dispositions[origin.by] ? appealFromPeople([this.sim.dispositions[origin.by]]) : null });
    // bornAt: when it entered the catalogue (a queued conversation can be voiced well after it happened)
    const e = { id, label, topic, value, origin, from, reinventions: 0, bornAt: this.sim.t };
    this.entries.set(id, e);
    return e;
  }

  // How many villagers hold each claim, per model: dominant (it's their main view) and latent.
  holders() {
    const snap = this.sim.snapshot(), out = {};
    for (const e of this.entries.values()) {
      out[e.id] = {};
      for (const m of this.sim.models) {
        const r = snap[m.def.id][e.topic];
        // heard: anyone carrying it at all, even below the 10% that counts as holding it
        const heard = this.sim.agents.filter(a => m.inst.view(a.id, e.topic).held.some(h => h.root === e.id && h.w > 0)).length;
        out[e.id][m.def.id] = { dom: Math.round((r?.dom[e.id] || 0) * this.sim.agents.length), lat: Math.round((r?.lat[e.id] || 0) * this.sim.agents.length), heard };
      }
    }
    return out;
  }

  when(t) { return `day ${Math.floor(t / MIN_PER_DAY)} ${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }
}
