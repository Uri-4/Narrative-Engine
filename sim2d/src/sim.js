// Ties the village (encounter stream) to every belief model at once.
// All models consume the identical encounters, so differences between them are the model, not luck.
import { noteTold } from './heard.js';
import { fadeFamiliar, noteMeetings } from './familiar.js';
import { makeRng, hashSeed } from './rng.js';
import { parseMap } from './map.js';
import { createVillage, MIN_PER_DAY, oeScenario, renameAll } from './village.js';
import { Claims } from './claims.js';
import { applyLore } from './lore.js';
import { createLord } from './lord.js';
import { drinkLore, tickDrink } from './drink.js';
import { reshape, noteTalk, quietDeath, MEME, chargeOf, pull, attentionOf, kin, familyOf, hungerOf, noteHeard, sameTo, branchOf, lineOf } from './memes.js';
import { onRecord, sanityDay } from './sanity.js';
import { noteFondness, fadeFondness, seekFondly } from './fondness.js';
import { MODELS } from './models/index.js';
import { makeDispositions } from './dispositions.js';
import { departed } from './minds.js';

const AWARE = 0.1;   // a claim with ≥10% of someone's belief mass counts as "held"

export function defaultParams() {
  return Object.fromEntries(MODELS.map(M => [M.id, structuredClone(M.params)]));
}

export class Sim {
  // rngSalt reshuffles only the belief models' dice (same village, same encounters) — for sensitivity tests
  // only: list of rule ids to run (default all four, for side-by-side comparison)
  constructor({ seed = 1, scenario, params = defaultParams(), rngSalt = '', only = null, pop = {} }) {
    this.onRecord = e => onRecord(this, e);   // (sanity.js: what the ledger records wears at those it touches)
    this.seed = seed;
    scenario = oeScenario(scenario);   // the setting in the village's names (village.js NAMES)
    this.scenario = scenario;
    this.params = params;
    this.map = parseMap();
    this.village = createVillage(this.map, hashSeed(seed, 'village'), scenario.pop || pop);   // (a start written for a village size brings it)
    this.agents = this.village.agents;
    if (scenario.lore) applyLore(this, scenario.loreSet || 'full'); else renameAll(this);   // (bynames: village.js; with lore, set there)   // lore by household slot, any world number
    this.dispositions = makeDispositions(this.agents, seed);
    this.topics = [...scenario.topics];   // grows when a conversation opens a new topic
    this.baseClaims = new Claims(scenario.claims);
    this.models = MODELS.filter(M => !only || only.includes(M.id)).map(M => {
      const claims = this.baseClaims.clone();
      return {
        def: M, claims,
        inst: M.create({ n: this.agents.length, topics: this.topics, claims, rng: makeRng(rngSalt ? hashSeed(seed, M.id, rngSalt) : hashSeed(seed, M.id)), p: params[M.id], disp: this.dispositions }),
      };
    });
    for (const m of this.models) m.inst.setKin?.((i, a, b) => kin(this, i, a, b), id => familyOf(this.cat, id));   // (MEME.pool)
    for (const m of this.models) m.inst.setUptake?.(i => 1 + MEME.hunger.uptake * hungerOf(this, i));   // (MEME.hunger)
    if (MEME.on && MEME.lineage.on) for (const m of this.models) m.inst.setBranch?.(id => branchOf(this.cat, id), MEME.lineage.across, MEME.lineage.dissonance || 0);   // (memes.js lineage)
    // Salience (15 Oct, overnight): people talk about what's on their minds. With salience > 0 a conversation's topic is
    // weighted by how strongly the speaker holds a view on it and how much of the village holds a real answer to it
    // (heat), instead of any topic at random; with many questions, random topics scattered talk over dead ones.
    this.salience = 0; this.openWeight = 0.5;
    this.topicRng = makeRng(hashSeed(seed, 'topics'));
    this.chooseTopic = (a, b) => {
      const m = this.models.find(x => x.def.id === this.lens) || this.models[0];
      const snap = this.history.at(-1)?.snap?.[m.def.id] || {};
      const w = this.topics.map(t => {
        if (t.open) return this.openWeight;
        const v = m.inst.view(a, t.id);
        const heat = Object.entries(snap[t.id]?.dom || {}).filter(([id]) => id !== t.doubt).reduce((s, [, x]) => s + x, 0);
        return 0.1 + this.salience * ((v.dominant ? v.conviction : 0) + MEME.heat * heat) + (this.extraPull?.(a, t.id) || 0);   // extraPull: a goal's question (minds.js)
      });
      // (memetics, world branch: charge, novelty, attention, recency, the forefront cap: memes.js)
      const w2 = reshape(this, this.agents[a], this.topics, w, tid => m.inst.view(a, tid), b != null && b >= 0 ? tid => m.inst.view(b, tid) : null, b);   // (b -1: a sermon, no one listener)
      const tid = this.topics[this.topicRng.weighted(w2)].id, dom = m.inst.view(a, tid).dominant;
      // (26 Oct) what talk goes to, by story (the root of its line of descent): the share the biggest takes
      if (dom && this.cat) { const r = lineOf(this.cat, dom).root; (this.talkFam ||= {})[r] = (this.talkFam[r] || 0) + 1; (this.famQuiet ||= {})[r] = (this.famQuiet[r] || 0) + 1; }
      return tid;
    };
    this.t = 0;
    this.log = [];
    this.history = [];
    this.marks = [];     // injections after day 0, drawn on the charts
    // Beliefs leave the sim after exitDays sim days in a row held by at most one villager under every running
    // rule (0 = never). A claim marked keep (the UI's "Keep visible") never leaves. This replaces the brief's
    // "losing never equals gone" rule: the designer's call, 2026-10-14.
    this.exitDays = 7;
    this.lowDays = new Map();
    this.gone = [];
    // Three layers: the setting (facts: real events only, never beliefs), communal beliefs (what the village as a whole
    // says), and each villager's own beliefs. A belief becomes communal once at least communalShare of villagers hold it
    // as their main view for communalDays sim days in a row, under the watched rule. Placeholder thresholds; 80% with
    // evidence doubtFirst 0.5 gave about one communal belief per 12 replayed days (v8/v9 replays, 15 Oct); 90% gave none,
    // and doubtFirst 0 made 9 of 21 questions communal.
    // (a retired claim that was communal stops being so: see retire)
    this.lens = null; this.communal = []; this.communalShare = 0.8; this.communalLose = 0.5; this.communalDays = 2; this.communalRun = new Map();
    this.minds = this.agents.map(() => []);   // per villager: { t, model, topic, from, to } when their main view changes
    this.lastMind = {};
    createLord(this);   // the lord at the manor (lord.js), in a setting with lore
    for (const a of this.agents) a.drink = this.dispositions[a.id]?.drink;   // (their evenings: village.js)
    drinkLore(this);
    this.pendingEvents = scenario.events.map((e, i) => ({ ...e, i, targets: this.resolve(e.who, i) }));
    this.fireEvents();
    this.record();
  }

  // world version: someone new in the village (born, or arrived): their own beliefs start empty; the models grow for them
  addAgent(spec) {
    const a = { id: this.agents.length, busy: 0, talkingWith: -1, loiter: 0, tavernTonight: false, wellToday: false, walkPhase: 0, goalKey: '', ...spec };
    a.px ??= a.x; a.py ??= a.y; a.goal ??= Math.round(a.y) * this.map.W + Math.round(a.x); a.anchor ??= a.goal;
    this.agents.push(a);
    this.dispositions[a.id] = spec.disposition || makeDispositions([a], hashSeed(this.seed, 'newcomer', a.id))[0];
    a.drink ??= this.dispositions[a.id].drink;
    this.minds[a.id] = [];
    return a;
  }
  // someone leaves the village's life for good: dead, driven out, gone away
  removeAgent(id, how) {
    const a = this.agents[id];
    if (!a || a.gone) return;
    a.gone = how; a.goneAt = this.t; a.busy = 0; a.talkingWith = -1; a.seek = null; a.steer = null;
    for (const o of this.agents) if (o.seek?.target === id) o.seek = null;
    departed(this, id, how);   // (their goal and plotline: minds.js)
  }
  resolve(who, salt) {
    const rng = makeRng(hashSeed(this.seed, 'who', salt));
    if (who.startsWith('family:')) return this.agents.filter(a => a.family === who.slice(7)).map(a => a.id);
    if (who.startsWith('random:')) {
      const pool = this.agents.filter(a => !a.gone && a.role !== 'child').map(a => a.id);
      const out = [];
      for (let k = Number(who.slice(7)); k > 0 && pool.length; k--) out.push(pool.splice(rng.int(pool.length), 1)[0]);
      return out;
    }
    return this.agents.filter(a => a.role === who).map(a => a.id).slice(0, 1);
  }

  // New claims and topics born mid-run go into the shared registry and every model's copy.
  addTopic(topic) { this.topics.push(topic); }
  addClaim(claim) {
    const c = this.baseClaims.add({ ...claim, root: claim.id, gen: 0 });
    for (const m of this.models) m.claims.add(c);
    return c;
  }

  whisper(agentId, claimId, strength = 1, note = 'whisper', from = null) {
    // (news hunger) what's said to them in talk lands harder on a hungry listener, and counts as heard
    if (/said|told by/.test(note)) { strength *= 1 + MEME.hunger.uptake * hungerOf(this, agentId); noteHeard(this, agentId); }
    strength *= this.whisperBoost?.(agentId, claimId) ?? 1;   // (pcname.js: beliefs about the stranger, by name, in those who know it)
    for (const m of this.models) m.inst.seed(agentId, m.claims.get(claimId), strength);
    this.pushLog({ t: this.t, kind: note, listener: agentId, claim: claimId });
    noteTold(this, agentId, claimId, note, from);   // (who told them what: heard.js)
    if (this.t > 0) this.marks.push({ t: this.t, claim: claimId, note });
  }

  fireEvents() {
    for (const e of this.pendingEvents) {
      if (e.fired || e.day * MIN_PER_DAY > this.t) continue;
      e.fired = true;
      for (const id of e.targets) this.whisper(id, e.claim, e.strength, e.note || 'seed');
    }
  }

  // Every entry gets a running number so the UI can append only what's new. Long enough to scroll back days.
  pushLog(entry) {
    entry.seq = this.logSeq = (this.logSeq || 0) + 1;
    this.log.push(entry);
    if (this.log.length > 20000) this.log.splice(0, 5000);
  }

  step() {
    this.t++;
    const events = this.village.tick(this.t, this.topics, this.salience ? this.chooseTopic : null);
    this.lastEvents = events;   // (world/world.js: sickness passes between those who meet)
    for (const e of events) {
      for (const m of this.models) {
        // a secret (minds.js keepSecret) is never passed on: its keeper doesn't speak their view on its question
        // (news hunger: what the listener heard, counted under the rule watched)
        const lens = m.def.id === (this.lens || this.models[0].def.id);
        // (heard.js: what passed, from whom, kept for the lens's own exchange; the evidence model returns the story told)
        if (!this.secrets?.[e.speaker]?.[e.topic]) { const r = m.inst.exchange(e.speaker, e.listener, e.topic); if (r && lens) { noteHeard(this, e.listener); if (typeof r === 'string') noteTold(this, e.listener, r, 'math', e.speaker); } }
        if (e.mutual && !this.secrets?.[e.listener]?.[e.topic]) { const r = m.inst.exchange(e.listener, e.speaker, e.topic); if (r && lens) { noteHeard(this, e.speaker); if (typeof r === 'string') noteTold(this, e.speaker, r, 'math', e.listener); } }
      }
      this.pushLog(e);
      this.onEncounter?.(e);
    }
    noteTalk(this, events);   // (when each question was last talked about: memes.js recency)
    noteFondness(this, events); noteMeetings(this, events);   // unmarried villagers who keep meeting may grow fond (fondness.js)
    tickDrink(this);   // (the tavern of an evening: drink.js)
    this.world?.tick(this.t);   // bodies, creatures, deeds, births and deaths (world version; off unless WORLD.on)
    for (const m of this.models) m.inst.tick();
    this.fireEvents();
    if (this.t % 60 === 0) { this.record(); seekFondly(this, this.fondRng ||= makeRng(hashSeed(this.seed, 'fond'))); }
    if (this.t % MIN_PER_DAY === 0) { this.foodDay?.(); sanityDay(this); fadeFondness(this); fadeFamiliar(this); this.noteMinds(); this.retireIdle(); this.promoteCommunal(); }
  }

  // Village-level readout per model and topic: who holds what as dominant, who holds it latently.
  snapshot() {
    const out = {};
    for (const m of this.models) {
      out[m.def.id] = {};
      for (const topic of this.topics) {
        const roots = this.baseClaims.roots(topic.id).map(c => c.id);
        const dom = Object.fromEntries(roots.map(r => [r, 0]));
        const lat = Object.fromEntries(roots.map(r => [r, 0]));
        let undecided = 0;
        const here = this.agents.filter(a => !a.gone);
        for (const a of here) {
          const v = m.inst.view(a.id, topic.id);
          if (!v.dominant) { undecided++; continue; }
          dom[v.dominant]++;
          for (const h of v.held) if (h.root !== v.dominant && h.w >= AWARE) lat[h.root]++;
        }
        const n = here.length || 1;
        for (const r of roots) { dom[r] /= n; lat[r] /= n; }
        out[m.def.id][topic.id] = { dom, lat, undecided: undecided / n };
      }
    }
    return out;
  }

  // Once a sim day: whose main view changed on which topic, under each model (for biographies).
  retireIdle() {
    if (!this.exitDays) return;
    const snap = this.snapshot(), n = this.agents.length;
    for (const c of [...this.baseClaims.byId.values()]) {
      if (c.gen !== 0 || c.gone || c.keep || c.doubt) continue;   // a question's doubt answer goes with the question
      const held = Math.max(...this.models.map(m => { const r = snap[m.def.id][c.topic]; return Math.round(((r?.dom[c.id] || 0) + (r?.lat[c.id] || 0)) * n); }));
      const low = held <= 1 ? (this.lowDays.get(c.id) || 0) + 1 : 0;
      this.lowDays.set(c.id, low);
      if (low >= this.exitDays || quietDeath(this, c, held)) { this.retire(c.id, { latent: MEME.on && MEME.latent }); this.died = (this.died || 0) + 1; }
    }
    this.liftLatent();
  }

  // (Uri, 23 Oct: latent persistence, option A "relational": "if its meme family is strong it gets boosted along with it")
  // A latent belief's lift is MEME.lift × its meme family's strength: the strongest living relative's share of the village
  // holding it as their main view, × its charge's pull and the player's attention to the family (memes.js reshape's pulls).
  // A dead family lifts nothing. Lifted, it weighs in its old holders' minds again and competes as any belief does; once it
  // is someone's main view on its question it is back, as itself (Uri: "as itself"), same id, in talk and the catalogue.
  liftLatent() {
    const cat = this.cat, snap = this.snapshot(), lens = this.models.find(m => !this.lens || m.def.id === this.lens) || this.models[0];
    for (const c of this.baseClaims.byId.values()) {
      if (!c.latent) continue;
      const fam = [...(cat?.goneEntries || [])].reverse().find(e => e.id === c.id)?.family ?? c.id;
      let strength = 0;
      for (const e of cat?.entries?.values() || []) {
        const r = this.baseClaims.get(e.id);
        if (!r || r.gone || r.gen !== 0 || r.id === c.id || (e.family ?? e.id) !== fam) continue;
        const share = snap[lens.def.id][r.topic]?.dom[r.id] || 0;   // (under the rule being watched, as promoteCommunal)
        strength = Math.max(strength, share * pull(chargeOf(this, r.id)) * (1 + MEME.attention * Math.log1p(attentionOf(this, cat, r.id))));
      }
      for (const m of this.models) m.inst.setLift?.(c.id, MEME.lift * strength);
      c.lift = MEME.lift * strength;
      if (!strength) continue;
      if (!this.topics.some(t => t.id === c.topic) && this.latentTopics?.[c.topic]) this.topics.push(this.latentTopics[c.topic]);
      const back = this.agents.some(a => !a.gone && lens.inst.view(a.id, c.topic).dominant === c.id);
      if (back) this.revive(c.id); else if (this.latentTopics?.[c.topic] && !this.baseClaims.roots(c.topic).length) this.topics.splice(this.topics.indexOf(this.latentTopics[c.topic]), 1);
    }
  }
  revive(id) {
    const c = this.baseClaims.get(id);
    c.gone = false; c.latent = false; c.returned = (c.returned || 0) + 1;
    for (const m of this.models) m.inst.revive?.(id);
    const t = this.latentTopics?.[c.topic];
    if (t && !this.topics.includes(t)) this.topics.push(t);
    this.lowDays.set(id, 0);
    this.pushLog({ t: this.t, kind: 'belief', ev: 'returned', claim: id });
    this.onRevive?.(id);
  }

  // A communal belief is very hard to shift (the rules weaken rival stories on its question: evidence `communalHold`),
  // but not impossible: if fewer than communalLose of villagers still hold it as their main view for communalDays days, it
  // stops being the village's.
  promoteCommunal() {
    const snap = this.snapshot();
    for (const c of this.baseClaims.byId.values()) {
      if (c.gone || c.doubt || c.gen !== 0) continue;
      // judged under the rule being watched (sim.lens: the lab's chosen rule, 'evidence' in headless runs); with every
      // running rule required to agree, nothing ever became communal in a headless run, which runs all four
      const judged = this.models.filter(m => !this.lens || m.def.id === this.lens);
      // (Uri, 25 Oct: one story heavy enough to become communal while its versions fight over the telling) the share holding any
      // version of its story as their main view; the version most hold speaks for it
      const fam = branchOf(this.cat, c.id), dom = m => Object.entries(snap[m.def.id][c.topic]?.dom || {}).filter(([id]) => (MEME.on && MEME.pool.on ? branchOf(this.cat, id) === fam : id === c.id));   // (one side of one story: memes.js lineage)
      // (MEME.ownJudge) the share whose main view is a version they themselves take as this story
      const own = m => { const here = this.agents.filter(a => !a.gone); return here.filter(a => { const d = m.inst.view(a.id, c.topic).dominant; return d && sameTo(this, a.id, c.id, d); }).length / (here.length || 1); };
      const share = Math.min(...(judged.length ? judged : this.models).map(m => MEME.on && MEME.ownJudge ? own(m) : dom(m).reduce((s, [, x]) => s + x, 0)));
      const topic = this.topics.find(t => t.id === c.topic);
      const isCommunal = topic?.communal === c.id;
      const lead = dom(judged[0] || this.models[0]).sort((x, y) => y[1] - x[1])[0]?.[0];
      if (!isCommunal && lead !== c.id) { this.communalRun.set(c.id, 0); continue; }
      const run = (isCommunal ? share < this.communalLose : share >= this.communalShare) ? (this.communalRun.get(c.id) || 0) + 1 : 0;
      this.communalRun.set(c.id, run);
      if (run < this.communalDays || !topic) continue;
      this.communalRun.set(c.id, 0);
      if (isCommunal) {
        topic.communal = undefined;
        this.communal = this.communal.filter(f => f.id !== c.id);
        this.pushLog({ t: this.t, kind: 'belief', ev: 'uncommunal', claim: c.id });
      } else {
        topic.communal = c.id;
        // who started it is noted, and gains influence (minds.js standingOf); the user's rule, 16 Oct
        this.communal.push({ id: c.id, label: c.label, t: this.t, by: c.by ?? null });
        if (c.by != null) (this.influence ||= {})[c.by] = (this.influence[c.by] || 0) + 0.15;
        this.pushLog({ t: this.t, kind: 'belief', ev: 'communal', claim: c.id, by: c.by ?? null });
      }
    }
  }

  // Remove a claim from every villager's memory; a topic born in conversation goes too once it has no claims left.
  // latent: kept in its holders' minds at no weight (sim.liftLatent), with its question, until its family lifts it back
  retire(id, { latent = false } = {}) {
    const c = this.baseClaims.get(id);
    c.gone = true;
    if (latent) { c.latent = true; c.latentAt = this.t; }
    this.communal = this.communal.filter(f => f.id !== id);
    for (const m of this.models) latent && m.inst.suppress ? m.inst.suppress(id) : m.inst.forget?.(id);
    const topic = this.topics.find(t => t.id === c.topic);
    // (its built-in "nothing to it" answer doesn't keep a question alive on its own)
    if (topic?.born && !this.baseClaims.roots(topic.id).some(r => !r.doubt)) {
      if (topic.doubt && !this.baseClaims.get(topic.doubt)?.gone) { this.baseClaims.get(topic.doubt).gone = true; for (const m of this.models) m.inst.forget?.(topic.doubt); }
      this.topics.splice(this.topics.indexOf(topic), 1);
      if (latent) (this.latentTopics ||= {})[topic.id] = topic;
    }
    this.gone.push({ id, t: this.t });
    this.pushLog({ t: this.t, kind: 'belief', ev: 'gone', claim: id });
    this.onRetire?.(id);
  }

  noteMinds() {
    for (const m of this.models) for (const a of this.agents.filter(a => !a.gone)) for (const topic of this.topics) {
      const key = `${m.def.id}|${a.id}|${topic.id}`, now = m.inst.view(a.id, topic.id).dominant;
      const before = this.lastMind[key] ?? null;
      if (now !== before) this.minds[a.id].push({ t: this.t, model: m.def.id, topic: topic.id, from: before, to: now });
      this.lastMind[key] = now;
    }
  }

  record() {
    this.history.push({ t: this.t, snap: this.snapshot() });
  }

  get clock() {
    const day = Math.floor(this.t / MIN_PER_DAY), min = this.t % MIN_PER_DAY;
    return { day, hour: Math.floor(min / 60), minute: min % 60, weekday: day % 7 };
  }
}
