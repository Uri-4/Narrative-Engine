// Factions (Uri, 22 Oct): the larger movements of the village ("not day to day plots, like 'the lord's men'"), a meme tier close
// to the setting: everyone knows which factions there are (they're in the setting, world() in births.js), and each member is
// told what is taken as true among them. Variable: factions form, grow, change leaders, split and fade. No model calls.
// Nothing here decides what a faction is about or does: the beliefs are the villagers', the leader is whoever scores highest,
// and the plans are theirs (a nudge, as for any belief).
//  - forming (a belief faction): a charged belief held firmly by a fifth of the adults (FACTION.minShare), short of what everyone
//    says, for FACTION.days days running (lasting, not a passing matter: measured as the communal tier is, no model asked);
//    or a plot grown that big for as long, which lives on after the plot ends while they still hold what started it
//  - standing factions (scenario lore, FACTION.standing: "the lord's men"): an allegiance, not a belief; its members by household,
//    role and loyalty; its creed whatever its members come to share
//  - the creed: the core, and what most members also hold (charged, not a known passing matter): "taken as true among them"
//  - the leader's word (Uri): the leader's own charged beliefs are pressed on the members, sticking by the leader's sway and each
//    member's credulity and loyalty (variably sticky)
//  - joining: holding the core firmly (or, for a standing faction, the allegiance), and only if it suits one's temperament
//    (appeal.js: Uri, "only in factions that agree with his character"); or made to at bladepoint (authority.js threaten, a
//    demand to join), held only while fear holds them (the threat's own sum at every look, no timer), or until they come round
//  - in two at once: allowed (cross loyalties)
//  - a leader (Uri; TO REVIEW, flagged): the member who talks its memes up most (each telling of a creed meme family, fading by
//    FACTION.saidHalf days) and leads plots toward its aims; from FACTION.leadSize members one scoring FACTION.leadAt is needed,
//    without whom it neither grows nor raises plots; kept until overtaken. A standing faction's head (the lord) leads while here
//  - splitting, as plots split (Uri): each leader brings a question, "Is L right to lead them?"; their plots coming to nothing
//    lend "astray"; one who holds it firmly breaks away under themselves, and others who come to follow them
//  - plots: the leader is nudged toward what its core would have done (a faction raises plots); a fellow's plan pulls harder
//  - events: forming, a new leader, a split and fading go in the ledger
//  - permeable (Uri: "make setting lore permeable too, e.g. a secret faction"): what anyone knows of a faction is what they know
//    of its events, as for any event (ledger.js): its members at once, others by hearing it told, and the setting only once enough
//    of the village knows (LEDGER.kindBar.faction). A secret faction's members keep it a secret (minds.js slips: let out in talk,
//    the listener knows). Which are secret is worked out, not set: a faction whose core turns on someone in power (the lord, a
//    power's holder, the steward, the priest) or against loyalty to those above; its members would fear it known. A standing
//    faction is known to all from the start
// PLACEHOLDER: every number, the standing factions, and the prompt wordings.
import { MIND, mindOf, remember, nudge, spreadEvent } from './minds.js';
import { record } from './ledger.js';
import { chargeOf, familyOf } from './memes.js';
import { appealFor } from './appeal.js';
import { complyChance, AUTH, holderOf } from './authority.js';
import { setFact, carry, knowsFact } from './facts.js';

export const FACTION = {
  on: true,
  minShare: 0.2,     // firm holders of one belief for a faction: this share of adults...
  min: 4,            // ...and never fewer than this
  days: 2,           // ...for this many days running (as sim.communalDays): a lasting matter, not a passing one
  maxShare: 0.8,     // ...short of this share (above it it's what everyone says: sim.communalShare)
  charge: 0.7,       // a belief this charged or more (memes.js, 0..1: its rank among known memes) can gather a faction; a mild one can't
  conviction: 0.5,   // holding the core this firmly is being of it
  fit: -0.2,         // a temperament this much against the core (appeal.js, -1..1) doesn't join of their own accord
  creedShare: 0.6,   // what this share of members hold as their main view is taken as true among them...
  creedMax: 3,       // ...up to this many (the core first)
  creedCharge: 0.5,  // ...and only what is this charged (a shared "the well water is cold" is no faction's creed)
  word: 1,           // the leader's word: a charged belief of theirs pressed on each member at up to this strength a look...
  wordMax: 1,        // ...this many of them
  leadSize: 5,       // (TO REVIEW) from this many members a faction needs a leader...
  leadAt: 2,         // ...scoring this or more (about two recent tellings of its memes, or leading one of its plots)
  leadPlot: 2,       // leading a live plot toward its aims counts as this many tellings
  leadKeep: 1,       // a challenger must beat the leader by this much to take over
  saidHalf: 2,       // days for a telling to count half
  hold: 0.3,         // each look, members hear the creed from their own at this strength: what the group says, said back
  raise: 0.2,        // the leader's nudge toward the core's aim is this much stronger
  fellow: 0.5,       // a plan put by a fellow member pulls × (1 + fellow)
  fear: 0.5,         // one made to join at bladepoint stays while the threat's sum (authority.js complyChance) is at least this
  max: 8,            // live factions at once
  secretLoyalty: -0.3,   // a core this much against loyalty to those above (appeal.js) makes a faction secret, as one naming someone in power does
  powerRoles: ['lord', 'steward', 'priest'],   // ...those in power, besides whoever holds a power (authority.js)
  // standing factions, there from the start (scenario lore, Uri's: PLACEHOLDER): an allegiance to a head, by household, role
  // and loyalty (dispositions.js)
  standing: [{ name: "the lord's men", head: 'lord', household: true, roles: ['steward'], loyalty: 0.75 }],
};

const lensOf = sim => sim.models.find(m => m.def.id === sim.lens) || sim.models[0];
const first = a => a.name.split(' ')[0];
const adults = sim => sim.agents.filter(a => !a.gone && a.role !== 'child');
const live = sim => (sim.factions || []).filter(f => f.status !== 'faded');
const ids_ = f => Object.keys(f.members).map(Number);
export const factionsOf = (sim, id) => live(sim).filter(f => f.members[id]);
export const fellows = (sim, a, b) => live(sim).some(f => f.members[a] && f.members[b]);
// a claim as part of a sentence: "that the miller cheats" (a name keeps its capital)
const labelOf = (sim, id) => (sim.baseClaims.get(id)?.label || '').replace(/\.$/, '').replace(/^(The|A|An|There|It|Some|Someone|Everyone|No one)\b/, w => w.toLowerCase());
// what they are: "those who hold that X", or a standing faction's name
const them = (sim, f) => f.name || `those who hold that ${labelOf(sim, f.core)}`;
// a faction's name follows its leader (variable, as the faction is): "Wulfric's people"; a standing one keeps its own
export const factionName = (sim, f) => f.name || (f.leader != null ? `${first(sim.agents[f.leader])}'s people` : them(sim, f));
const needed = sim => Math.max(FACTION.min, Math.ceil(FACTION.minShare * adults(sim).length));

// how firmly a villager holds a claim's meme family as their main view (0 if it isn't their main view)
function holds(sim, cat, id, claim) {
  const c = claim && sim.baseClaims.get(claim); if (!c) return 0;
  const v = lensOf(sim).inst.view(id, c.topic);
  return v.dominant != null && (v.dominant === claim || familyOf(cat, v.dominant) === claim) ? v.conviction || 0 : 0;
}
const suits = (sim, id, claim) => appealFor(sim.baseClaims.get(claim)?.appeal, sim.dispositions[id] || {}) >= FACTION.fit;
// belonging of one's own accord: holding the core (a belief faction), or the allegiance (a standing one)
// (temperament gates joining only: one already in stays while they hold it)
function belongs(sim, cat, f, id, joining = false) {
  if (!f.core && !f.standing) return !!f.members[id];   // (a splinter from a standing faction: those who went with it)
  if (!f.standing) return holds(sim, cat, id, f.core) >= FACTION.conviction && (!joining || suits(sim, id, f.core));
  const s = f.standing, a = sim.agents[id], head = sim.agents.find(x => x.role === s.head);
  return (!!head && a.id === head.id) || (s.household && head && a.family === head.family) || (s.roles || []).includes(a.role) || (sim.dispositions[id]?.loyalty ?? 0) >= s.loyalty;
}

// who talks a meme up: each telling of a meme family, fading (births.js, at every claim said in a talk)
export function noteSaid(sim, cat, by, claim) {
  const fam = familyOf(cat, claim), m = ((sim.said ||= {})[by] ||= {}), x = m[fam];
  m[fam] = { n: (x ? x.n * 0.5 ** ((sim.t - x.t) / (FACTION.saidHalf * 1440)) : 0) + 1, t: sim.t };
}
const saidOf = (sim, id, fam) => { const x = sim.said?.[id]?.[fam]; return x ? x.n * 0.5 ** ((sim.t - x.t) / (FACTION.saidHalf * 1440)) : 0; };
// the plots a member leads toward the faction's aims: its own plot, or one born of a creed meme
const plotsLed = (sim, f, id) => (sim.plots || []).filter(p => p.status !== 'over' && !p.vs && p.members[id]?.part === 'started it' && (p.id === f.plot || f.creed.includes(p.from))).length;
const leadScore = (sim, f, id) => f.creed.reduce((s, c) => s + saidOf(sim, id, c), 0) + FACTION.leadPlot * plotsLed(sim, f, id);
// a standing faction's head leads it while they are here
const headOf = (sim, f) => f.standing && sim.agents.find(x => x.role === f.standing.head && !x.gone)?.id;

// secret: its core turns on someone in power, or against loyalty to those above (PLACEHOLDER rule)
function secretOf(sim, f) {
  if (f.standing || !f.core) return false;
  const label = sim.baseClaims.get(f.core)?.label || '';
  const powerful = new Set([...sim.agents.filter(a => !a.gone && FACTION.powerRoles.includes(a.role)).map(a => a.id), ...Object.keys(AUTH.powers || {}).map(p => holderOf(sim, p)).filter(h => typeof h === 'number')]);
  return [...powerful].some(i => new RegExp(`\\b${first(sim.agents[i])}\\b|\\bthe ${sim.agents[i].role}\\b`, 'i').test(label)) || (sim.baseClaims.get(f.core)?.appeal?.loyalty ?? 0) <= FACTION.secretLoyalty;
}
function found(sim, core, ids, extra = {}) {
  const f = { id: `f${(sim.factions ||= []).length + 1}`, core, creed: core ? [core] : [], word: [], members: {}, leader: null, t: sim.t, status: 'forming', ...extra };
  for (const id of ids) f.members[id] = { t: sim.t, how: extra.plot ? 'from the plot' : extra.standing ? 'sworn to it' : 'holds it' };
  sim.factions.push(f);
  f.secret = extra.secret ?? secretOf(sim, f);
  return f;
}
// how the faction stands, as a fact (facts.js): who leads them, or that they've drifted apart. Its members know it at once (as
// a secret, for a secret faction); others learn it by coming to know an event that carries it. A standing faction's is lore
const cap = t => t[0].toUpperCase() + t.slice(1);
function stand(sim, f) {
  const key = `faction:${f.id}`, L = f.leader != null ? sim.agents[f.leader] : null;
  const text = f.status === 'faded' ? `${cap(them(sim, f))} have drifted apart` : L ? `${L.name} leads ${them(sim, f)}` : `${cap(them(sim, f))} have come together`;
  setFact(sim, key, text, { known: Object.fromEntries(ids_(f).map(k => [k, 'with them'])), secret: !!f.secret, lore: !!f.standing, ended: f.status === 'faded' });
  return key;
}
function event(sim, cat, f, kind, text, by) {
  const key = stand(sim, f);
  const e = record(sim, { kind: 'faction', level: 'goal', text, who: ids_(f),
    known: Object.fromEntries(ids_(f).map(k => [k, 'with them'])), cause: { faction: f.id, what: kind } });
  carry(sim, e, [key]);   // (whoever comes to know of it learns how they stand)
  spreadEvent(sim, cat, e, by, `What are ${factionName(sim, f)} after?`, f.core);
  // a secret faction's members keep it to themselves (minds.js: never passed on, unless it slips)
  const topic = e.claim && sim.baseClaims.get(e.claim)?.topic;
  if (f.secret && topic) for (const k of ids_(f)) { ((sim.secrets ||= {})[k] ||= {})[topic] = { entry: e.id, claim: e.claim, text: e.text, t: sim.t }; e.known[k].secret = true; }
  return e;
}
// the factions a villager (or the player, 'you') knows of: from what they know of its events, or the setting
export const factionsKnown = (sim, id) => live(sim).filter(f => f.status === 'live' && (f.members[id] || knowsFact(sim, `faction:${f.id}`, id)));
// splitting, as a plot splits (minds.js planQuestions, breakAway)
function leadQuestion(sim, cat, f) {
  if (!cat || f.leader == null || f.q?.leader === f.leader) return f.q;
  const L = sim.agents[f.leader], o = { kind: 'plan', t: sim.t, by: L.id, with: L.id, move: 'lead' }, who = them(sim, f);
  const good = cat.birth({ label: `${L.name} is right to lead ${who}`, topic: null, newTopic: `Is ${first(L)} right to lead ${who}?`, value: 0.7, from: null, origin: o });
  const bad = cat.birth({ label: `${L.name} is leading ${who} astray`, topic: good.topic, value: -0.7, from: null, origin: o });
  for (const c of [good, bad]) sim.baseClaims.get(c.id).plan = f.id;
  f.q = { leader: f.leader, topic: good.topic, good: good.id, bad: bad.id };
  for (const k of ids_(f)) sim.whisper(k, good.id, MIND.newsSelf, 'in on it');
  return f.q;
}
function breakAway(sim, cat, f, k, out) {
  const own = live(sim).find(x => x.splitFrom === f.id && ids_(x).length), L = sim.agents[f.leader], day = `day ${Math.floor(sim.t / 1440)}`;
  if (own) {
    delete f.members[k]; own.members[k] = { t: sim.t, how: `followed ${sim.agents[own.leader]?.name}` };
    remember(sim, k, `On ${day} you left ${factionName(sim, f)} and went with ${sim.agents[own.leader]?.name}.`);
    out.push({ faction: own.id, who: k, follows: own.leader }); return;
  }
  if (sim.t - (f.lastSplit ?? -1e9) < MIND.fractureGap * 1440) return;
  delete f.members[k];
  const g = found(sim, f.core, [k], { splitFrom: f.id, secret: f.secret, ...(f.standing ? { name: `those who broke from ${f.name}` } : {}) }); g.leader = k; g.status = 'live'; f.lastSplit = g.lastSplit = sim.t;
  if (!g.core) g.creed = [...f.creed];
  remember(sim, k, `On ${day} you broke with ${L?.name}: you mean to lead ${them(sim, f)} your own way.`);
  if (L) remember(sim, L.id, `On ${day} ${sim.agents[k].name} broke with you and took their own way.`);
  event(sim, cat, f, 'split', `${sim.agents[k].name} broke with ${L?.name ?? 'the others'}, among ${them(sim, f)}`, k);
  out.push({ faction: g.id, who: k, split: f.id });
}

// at every look (minds.js updateMinds): form, join, leave, lead, split, creed, the leader's word, raise plots. Returns log items
export function factionLook(sim, opts = {}) {
  if (!FACTION.on) return [];
  const cat = opts.cat || sim.cat, out = [], people = adults(sim), need = needed(sim);
  sim.factions ||= [];
  const seen = (sim.factionSeen ||= {});   // (claim or plot → since when it has been big enough)
  const lasting = (key, big) => { if (!big) { delete seen[key]; return false; } seen[key] ??= sim.t; return sim.t - seen[key] >= FACTION.days * 1440; };
  // standing factions: there from the start
  for (const s of FACTION.standing) if (!sim.factions.some(f => f.standing === s)) {
    const f = found(sim, null, [], { standing: s, name: s.name });
    for (const a of people) if (belongs(sim, cat, f, a.id, true)) f.members[a.id] = { t: sim.t, how: 'sworn to it' };
    f.leader = headOf(sim, f) ?? null; f.status = ids_(f).length >= 2 ? 'live' : 'faded';
    if (f.status === 'live') stand(sim, f);   // (lore: known to all from the start, a fact, not a belief to argue)
  }
  // from plots: a plot grown as big as a faction, for as long
  for (const p of (sim.plots || []).filter(p => !p.vs)) {
    const big = p.status !== 'over' && ids_(p).length >= need;
    if (!lasting(p.id, big) || sim.factions.some(f => f.plot === p.id)) continue;
    const core = (p.from && sim.baseClaims.get(p.from) && !sim.baseClaims.get(p.from).gone) ? p.from : p.q?.for;
    if (!core || live(sim).some(f => f.core === core)) continue;
    const lead = Number(Object.keys(p.members).find(k => p.members[k].part === 'started it') ?? Object.keys(p.members)[0]);
    const f = found(sim, core, ids_(p), { plot: p.id }); f.leader = lead;   // (leading its plot: leadPlot)
    out.push({ faction: f.id, formed: factionName(sim, f), n: ids_(f).length });
  }
  // from beliefs: a charged belief held firmly by a fifth of the village, for days
  for (const c of sim.baseClaims.byId.values()) {
    if (c.gone || c.doubt || c.dull || c.plan || familyOf(cat, c.id) !== c.id) { delete seen[c.id]; continue; }
    const holders = people.filter(a => holds(sim, cat, a.id, c.id) >= FACTION.conviction && suits(sim, a.id, c.id)).map(a => a.id);
    const big = sim.topics.find(t => t.id === c.topic)?.communal !== c.id && chargeOf(sim, c.id) >= FACTION.charge && holders.length >= need && holders.length / people.length < FACTION.maxShare;
    if (!lasting(c.id, big) || live(sim).length >= FACTION.max || sim.factions.some(f => f.core === c.id && f.status !== 'faded')) continue;
    const f = found(sim, c.id, holders);
    out.push({ faction: f.id, formed: factionName(sim, f), n: holders.length });
  }
  for (const f of live(sim)) {
    const was = f.status;
    // leave: gone, or no longer belonging of their own accord (unless held by fear, or in its running plot)
    for (const k of ids_(f)) {
      const m = f.members[k], a = sim.agents[k], held = belongs(sim, cat, f, k);
      if (m.how === 'made to' && held) m.how = 'came to hold it';   // (forced in, and came round)
      const forced = m.how === 'made to' && !sim.agents[m.by]?.gone && complyChance(sim, m.by, k) >= FACTION.fear;   // (held by fear alone, no timer)
      const inPlot = f.plot && sim.plots?.find(p => p.id === f.plot && p.status !== 'over')?.members[k];
      if (a.gone || (!held && !forced && !inPlot)) { delete f.members[k]; out.push({ faction: f.id, who: k, left: true }); if (f.leader === k) f.leader = null; }
    }
    let ids = ids_(f);
    if (ids.length < 2 && !(f.splitFrom && ids[0] === f.leader && sim.t - f.t < MIND.fractureGap * 1440)) {   // (a splinter of one has a while to draw others)
      f.status = 'faded'; f.ended = sim.t;
      if (was !== 'forming') event(sim, cat, f, 'faded', `${them(sim, f)[0].toUpperCase() + them(sim, f).slice(1)} have drifted apart`, ids[0] ?? f.leader);
      out.push({ faction: f.id, faded: true }); continue;
    }
    // a leader: a standing faction's head while here; else the best scorer clearing the bar, kept until overtaken
    const head = headOf(sim, f);
    if (head != null && f.members[head]) { if (f.leader !== head) { f.leader = head; stand(sim, f); out.push({ faction: f.id, who: head, leads: true }); } }
    else {
      const best = ids.map(k => [k, leadScore(sim, f, k)]).sort((x, y) => y[1] - x[1])[0];
      const cur = f.leader != null && f.members[f.leader] ? leadScore(sim, f, f.leader) : -1;
      if (best[0] !== f.leader && best[1] >= FACTION.leadAt && best[1] > cur + FACTION.leadKeep) {
        const old = f.leader; f.leader = best[0];
        remember(sim, best[0], `Lately ${them(sim, f)} look to you to lead them.`);
        if (was !== 'forming') event(sim, cat, f, 'leader', `${sim.agents[best[0]].name} now leads ${them(sim, f)}` + (old != null ? `, in ${first(sim.agents[old])}'s place` : ''), best[0]);
        out.push({ faction: f.id, who: best[0], leads: true });
      }
    }
    const open = ids.length < FACTION.leadSize || f.leader != null;   // too big to go on without a leader: no growing, no plots
    // the leader's question; their plots that came to nothing lend "astray"; whoever holds it firmly breaks away
    const q = leadQuestion(sim, cat, f);
    if (q) for (const p of (sim.plots || []).filter(p => p.status === 'over' && !p.ended?.met && (p.ended?.t ?? 0) > (f.looked ?? f.t) && (p.id === f.plot || f.creed.includes(p.from))))
      for (const k of ids_(f)) sim.whisper(k, q.bad, MIND.setbackDoubt, 'learned of a setback');
    f.looked = sim.t;
    const astray = k => { if (!q) return false; const v = lensOf(sim).inst.view(k, q.topic); return v.dominant === q.bad && v.conviction >= MIND.joinConviction; };
    if (q) for (const k of ids_(f)) if (k !== f.leader && astray(k)) breakAway(sim, cat, f, k, out);
    // join: those who belong of their own accord (not those who split from it, nor one who thinks its leader leads astray)
    const split = new Set(live(sim).filter(x => x !== f && (x.splitFrom === f.id || f.splitFrom === x.id)).flatMap(ids_));
    if (open) for (const a of people) {
      if (f.members[a.id] || split.has(a.id) || astray(a.id) || !belongs(sim, cat, f, a.id, true)) continue;
      f.members[a.id] = { t: sim.t, how: f.standing ? 'sworn to it' : 'holds it' }; out.push({ faction: f.id, who: a.id, joined: true });
      remember(sim, a.id, `Lately you have found yourself among ${factionName(sim, f)}.`);
    }
    ids = ids_(f);
    // the creed: the core, and what most of them hold besides (charged; not what everyone says, not plans, not a passing matter)
    const n = ids.length, tally = new Map();
    for (const k of ids) for (const t of sim.topics.filter(t => !t.open)) {
      const v = lensOf(sim).inst.view(k, t.id); if (!v.dominant) continue;
      const r = familyOf(cat, v.dominant), c = sim.baseClaims.get(r);
      if (!c || c.gone || c.plan || c.doubt || r === f.core || t.communal === r || chargeOf(sim, r) < FACTION.creedCharge) continue;
      tally.set(r, (tally.get(r) || 0) + 1);
    }
    const rest = [...tally].filter(([, x]) => x / n >= FACTION.creedShare).sort((x, y) => y[1] * chargeOf(sim, y[0]) - x[1] * chargeOf(sim, x[0])).map(([r]) => r);
    f.creed = [...(f.core ? [f.core] : []), ...rest].slice(0, FACTION.creedMax);
    // the leader's word (Uri): their own charged beliefs not yet the creed, pressed on each member; how hard it sticks is the
    // leader's sway (how much they've talked it up and led, a standing head in full) × the member's credulity and loyalty
    f.word = [];
    if (f.leader != null) {
      const L = f.leader, sway = head === L ? 1 : Math.min(1, leadScore(sim, f, L) / (2 * FACTION.leadAt));
      f.word = sim.topics.filter(t => !t.open).map(t => lensOf(sim).inst.view(L, t.id)).filter(v => v.dominant && v.conviction >= FACTION.conviction)
        .map(v => familyOf(cat, v.dominant)).filter(r => { const c = sim.baseClaims.get(r); return c && !c.gone && !c.plan && !c.doubt && !f.creed.includes(r) && chargeOf(sim, r) >= FACTION.creedCharge; })
        .sort((x, y) => chargeOf(sim, y) - chargeOf(sim, x)).slice(0, FACTION.wordMax);
      for (const k of ids) if (k !== L) { const d = sim.dispositions[k] || {};
        for (const r of f.word) sim.whisper(k, r, FACTION.word * sway * (d.credulity ?? 0.5) * (0.5 + (d.loyalty ?? 0.5)), 'the leader said so'); }
    }
    // said back among their own
    for (const k of ids) for (const c of f.creed) sim.whisper(k, c, FACTION.hold, 'among their own');
    if (f.status === 'live') stand(sim, f);   // (how they stand, kept current for its members: a new leader, the old one gone)
    // formed: an event
    if (was === 'forming' && n >= need) {
      f.status = 'live';
      event(sim, cat, f, 'formed', f.leader != null ? `${sim.agents[f.leader].name} has gathered ${them(sim, f)}` : `${n} in Ashwick have come together, holding that ${labelOf(sim, f.core)}`, f.leader ?? ids[0]);
    }
    // a faction raises plots: its leader, with no goal of their own, is nudged toward what its core would have done
    const aim = f.core && sim.threadGoals?.[f.core];
    if (open && f.leader != null && aim && !mindOf(sim, f.leader).goal)
      nudge(sim, f.leader, { aim: aim.aim, why: `You lead ${n - 1} others who hold that ${labelOf(sim, f.core)}`, event: true, from: f.core, topic: sim.baseClaims.get(f.core)?.topic, group: true, drive: (aim.drive ?? 0.5) + FACTION.raise });
  }
  return out;
}

// made to join at bladepoint (authority.js): into the threatener's faction (the one they lead, else their first)
export function coerce(sim, to, by) {
  const fs = factionsOf(sim, by); if (!fs.length) return null;
  const f = fs.find(x => x.leader === by) || fs[0];
  f.members[to] = { t: sim.t, how: 'made to', by };
  remember(sim, to, `${sim.agents[by]?.name || 'Someone'} made you side with ${factionName(sim, f)} at bladepoint.`);
  return f;
}

// what a villager's own factions add to their prompt (minds.js mindText). (Which factions there are is in the setting)
export function factionText(sim, a) {
  if (!FACTION.on) return '';
  const out = [];
  for (const f of factionsOf(sim, a.id)) {
    const n = ids_(f).length, m = f.members[a.id], L = f.leader != null ? sim.agents[f.leader] : null;
    if (m.how === 'made to') { out.push(`You were made to side with ${factionName(sim, f)} at bladepoint; you go along with them, for now.`); continue; }
    const lead = f.leader === a.id ? ' You lead them.' : L ? ` ${L.name} leads them.` : '';
    out.push((f.core ? `You are one of ${n} who hold that ${labelOf(sim, f.core)}.` : `You are one of ${f.name} (${n} of you).`) + lead +
      (f.creed.length ? ` Among you it is taken as true that: ${f.creed.map(c => labelOf(sim, c)).join('; ')}.` : '') +
      (L && f.leader !== a.id && f.word.length ? ` ${first(L)} tells you that ${f.word.map(c => labelOf(sim, c)).join(', and that ')}.` : ''));
  }
  return out.join(' ');
}

// (not in the setting as a line of its own any more: what is known of factions is what's known of their events, permeable)
export function factionsSetting(sim) {
  if (!FACTION.on) return '';
  const fs = live(sim).filter(f => f.status === 'live');
  return fs.map(f => `${factionName(sim, f)} (${ids_(f).length})` + (f.core && factionName(sim, f) !== them(sim, f) ? `, who hold that ${labelOf(sim, f.core)}` : '') + (f.leader != null && !factionName(sim, f).startsWith(first(sim.agents[f.leader])) ? `, led by ${sim.agents[f.leader].name}` : '')).join('; ');
}

// for the player and the log: each live faction
export const factionsShown = (sim, id = null) => (id == null ? live(sim).filter(f => f.status === 'live') : factionsKnown(sim, id)).map(f => ({ id: f.id, secret: !!f.secret, name: factionName(sim, f), core: f.core ? labelOf(sim, f.core) : f.name,
  creed: f.creed.filter(c => c !== f.core).map(c => labelOf(sim, c)), word: (f.word || []).map(c => labelOf(sim, c)), leader: f.leader != null ? sim.agents[f.leader].name : null,
  members: ids_(f).map(k => sim.agents[k].name), forced: Object.values(f.members).filter(m => m.how === 'made to').length, plot: f.plot || null, splitFrom: f.splitFrom || null }));
