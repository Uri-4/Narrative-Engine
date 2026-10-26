// Factions (Uri, 22 Oct): what an ideological belief becomes once a fair part of the village holds it. Emergent: no faction is
// written in, none is paired with another, nothing decides what one is about.
//  - forming: a belief about how things should be, who should hold power, for or against a power or institution (asked once
//    per belief inside minds.js threadAim, no call of its own: sim.ideal), held as their main view by a strong thread's share of
//    the village (MIND.hotShare) for as long as a belief takes to become communal (sim.communalDays)
//  - members: whoever holds it, as their main view; they join and leave as they come to believe it or stop (no other gate). Or
//    made to at bladepoint (authority.js threaten, a demand to join), held only while fear holds them (the threat's own sum)
//  - its beliefs: the core, and the other ideological beliefs most members share (the communal share, among them): taken as
//    true among them, in each member's prompt
//  - the leader: the member most involved with its beliefs (each telling of one in talk, fading; leading a plot born of one).
//    They stay until others depose them (most members come to hold that they lead them astray: a question spread by talk, as
//    a plot's is) or they are convinced of it themselves and step down; a few who think so break away and others may follow
//  - steering (Uri: "relate it to relevant variables"): the leader's own beliefs press on each member, and their goal pulls them,
//    as hard as the leader's sway (how much more involved they are than the members, their standing) meets the member's give
//    (loyalty to those above them, credulity, and how loosely they hold any view of their own on it)
//  - secrecy: each member decides for themselves whether to keep it quiet, by their wariness and nerves (as minds.js keepSecret)
//  - knowledge: how the faction stands is a fact (facts.js), known to members, learnt by others with the news of it
// PLACEHOLDER: saidHalf, leadPlot, fear, and the prompt wordings.
import { MIND, mindOf, remember, nudge, spreadEvent, standingOf, when } from './minds.js';
import { generate } from './llm.js';
import { describeDisposition } from './dispositions.js';
import { record } from './ledger.js';
import { familyOf, branchOf, MEME } from './memes.js';
// (Uri, 25 Oct: "a strong branch with members is a faction", the egregore) under memes.js lineage, a faction gathers round one side
// of one story (a branch: its claims, deeds and news, on any question), not only an ideological belief; it has no will and no call of
// its own, only the pattern in its holders
const lineage = () => MEME.on && MEME.lineage.on;
const side = (cat, x) => lineage() ? branchOf(cat, x) : familyOf(cat, x);
import { complyChance } from './authority.js';
import { setFact, carry, knowsFact } from './facts.js';
import { makeRng, hashSeed } from './rng.js';

export const FACTION = {
  on: true,
  youDays: 3,
  // (Uri, 25 Oct, approved: factions form by RALLY, no share gate) one who holds a side firmly is asked, in character, whether to gather
  // those who think as they do (the code decides when to ask, they whether); the rally is a meme with its question, born into that
  // story's line, spread by talk; holding "for" it firmly is membership; the one who raised it leads at first. A faction is to a side
  // what a plot is to a deed. One the raiser alone still holds after rallyWait days fades. Off (false): the share gate. PLACEHOLDER
  rally: true, rallyAsk: 3, rallyWait: 3,
  // (Uri, 26 Oct, approved: recruit goals in place of the rally question) one whose own goal needs others (minds.js personalLook,
  // needs_others) raises the rally at once, no separate ask; they recruit through talk: their planner is shown those who hold the
  // same side of the story, on any question, as not with them yet, and a "convince" there is answered by the one asked, in the talk
  // (minds.js joinVerdict); a yes is holding the rally's "for" firmly, membership. Off (false): the rally question (rallies)
  recruit: true,        // (Uri, 25 Oct: the player may join) you hold what you've said in the last this many days, unless you've said otherwise since. PLACEHOLDER
  saidHalf: 2,       // days for a telling of its beliefs to count half (involvement)
  leadPlot: 2,       // leading a live plot born of its beliefs counts as this many tellings
  fear: 0.5,         // one made to join at bladepoint stays while the threat's sum (authority.js complyChance) is at least this
};

const lensOf = sim => sim.models.find(m => m.def.id === sim.lens) || sim.models[0];
const first = a => a.name.split(' ')[0];
const adults = sim => sim.agents.filter(a => !a.gone && a.role !== 'child');
const live = sim => (sim.factions || []).filter(f => f.status !== 'faded');
const ids_ = f => Object.keys(f.members).map(Number);
const cap = t => t[0].toUpperCase() + t.slice(1);
// the player in it (f.player): you hold nothing in your head, so what you hold is what you've said: the last of your words on its
// question, within FACTION.youDays, is a version of its core
const youIn = (sim, f, id) => id === 'player' && !!f.player;
export const factionsOf = (sim, id) => live(sim).filter(f => f.members[id] || youIn(sim, f, id));
export const fellows = (sim, a, b) => live(sim).some(f => (f.members[a] || youIn(sim, f, a)) && (f.members[b] || youIn(sim, f, b)));
export function youHold(sim, cat, core) {
  const c = sim.baseClaims.get(core), last = (sim.playerClaims || []).filter(x => sim.t - x.t <= FACTION.youDays * 1440 && (sim.baseClaims.get(x.id)?.topic === c?.topic || (lineage() && familyOf(cat, x.id) === familyOf(cat, core)))).at(-1);
  return !!last && (lineage() ? side(cat, last.id) === side(cat, core) : familyOf(cat, last.id) === core);
}
// a claim as part of a sentence: "that the miller cheats" (a name keeps its capital)
const labelOf = (sim, id) => (sim.baseClaims.get(id)?.label || '').replace(/\.$/, '').replace(/^(The|A|An|There|It|Some|Someone|Everyone|No one)\b/, w => w.toLowerCase());
const them = (sim, f) => `those who hold that ${labelOf(sim, f.core)}`;
// its name follows its leader: "Wulfric's people"
export const factionName = (sim, f) => f.leader != null ? `${first(sim.agents[f.leader])}'s people` : them(sim, f);

// how firmly a villager holds a claim's meme family as their main view (0 if it isn't their main view)
function holds(sim, cat, id, claim) {
  const c = claim && sim.baseClaims.get(claim); if (!c) return 0;
  if (lineage()) { const k = side(cat, claim); let best = 0;   // (on any question: one side of the story, wherever they hold it)
    for (const t of sim.topics) { if (t.open) continue; const v = lensOf(sim).inst.view(id, t.id); if (v.dominant != null && side(cat, v.dominant) === k) best = Math.max(best, v.conviction || 0); }
    return best; }
  const v = lensOf(sim).inst.view(id, c.topic);
  return v.dominant != null && (v.dominant === claim || familyOf(cat, v.dominant) === claim) ? v.conviction || 0 : 0;
}
const believes = (sim, cat, id, claim) => holds(sim, cat, id, claim) > 0;
// (FACTION.rally) holding its call: "for" it, firmly
const forRally = (sim, f, id) => { const v = lensOf(sim).inst.view(id, f.rally.topic); return v.dominant === f.rally.for && v.conviction >= MIND.joinConviction; };
const inIt = (sim, cat, f, id) => f.rally ? forRally(sim, f, id) : believes(sim, cat, id, f.core);
// who might rally whom, and whether they will: asked in character, the firmest holders of a side with no faction first, a few a look.
// ASK-AT-THRESHOLD, flagged by Uri: the code picks whom to ask (a side held at joinConviction, with no faction, the firmest first, rallyAsk a look)
const RALLY = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
async function rallies(sim, cat, people, out, ask = generate) {
  const asked = (sim.rallyAsked ||= {}), lens = lensOf(sim), cands = [];
  for (const a of people) for (const t of sim.topics) { if (t.open) continue;
    const v = lens.inst.view(a.id, t.id), c = v.dominant && sim.baseClaims.get(v.dominant);
    if (!c || c.gone || c.doubt || c.plan || v.conviction < MIND.joinConviction) continue;
    const k = side(cat, c.id); if (asked[`${a.id}|${k}`] || live(sim).some(f => side(cat, f.core) === k)) continue;
    cands.push([a, c, v.conviction, k]); }
  cands.sort((x, y) => y[2] - x[2]);
  const done = new Set();
  for (const [a, c, , k] of cands) {
    if (done.size >= FACTION.rallyAsk || done.has(k)) continue; done.add(k); asked[`${a.id}|${k}`] = sim.t;
    const r = await ask([{ role: 'user', content: `${a.name}, a villager of Ashwick. Temperament: ${describeDisposition(sim.dispositions[a.id] || {})}.\n${first(a)} holds that ${labelOf(sim, c.id)}.\n\n` +
      `answer: would ${first(a)}, being who they are, go about gathering those who think as they do, to stand together over it?` }], { format: RALLY, temperature: 0, model: MIND.planModel || undefined });   // (the planner, as the other asks in character)
    sim.rallyCalls = (sim.rallyCalls || 0) + 1;
    if (r?.answer !== 'yes' || live(sim).some(f => side(cat, f.core) === k)) continue;
    raise(sim, cat, a, c, out);
  }
}
// a rally raised by a: its question born into that story's line, a faction with them alone in it, leading
function raise(sim, cat, a, c, out) {
  {
    const o = { kind: 'plan', t: sim.t, by: a.id, with: a.id, move: 'rally' }, what = labelOf(sim, c.id);
    const yes = cat.birth({ label: `Those who hold that ${what} should stand together, with ${a.name}`, topic: null, newTopic: `Should those who hold that ${what} stand together?`, value: 0.7, from: c.id, origin: o });
    const no = cat.birth({ label: `There is no call to band together over ${what}`, topic: yes.topic, value: -0.7, from: c.id, origin: o });
    const f = { id: `f${sim.factions.length + 1}`, core: c.id, creed: [c.id], word: [], members: { [a.id]: { t: sim.t, how: 'raised it' } }, leader: a.id, t: sim.t, status: 'live', rally: { topic: yes.topic, for: yes.id, against: no.id } };
    for (const x of [yes, no]) sim.baseClaims.get(x.id).plan = f.id;   // (not a thread: no aims drawn from these)
    sim.factions.push(f); sim.whisper(a.id, yes.id, MIND.newsSelf, 'raised it');
    remember(sim, a.id, `On ${when(sim.t)} you set about gathering those who hold, as you do, that ${what}.`);
    out.push({ faction: f.id, rallied: a.id, core: c.id });
    return f;
  }
}
// (FACTION.recruit) one whose own goal needs others, with no faction yet on that side of the story, raises it; their goal carries it
// ASK-AT-THRESHOLD, flagged by Uri: the code picks whom the recruiter is shown (holders of the side, held as a main view), the one
// asked whether to join
function recruits(sim, cat, people, out) {
  for (const a of people) { const g = sim.mind?.[a.id]?.goal;
    if (!g?.group || g.part !== 'their own' || g.from == null || (g.faction && live(sim).some(f => f.id === g.faction))) continue;
    const c = sim.baseClaims.get(g.from); if (!c || c.gone) continue;
    const k = side(cat, c.id), had = live(sim).find(f => side(cat, f.core) === k);
    if (had) { if (had.members[a.id]) g.faction = had.id; continue; }   // (another's: theirs to be won into, by talk)
    g.faction = raise(sim, cat, a, c, out).id;
    sim.recruitRaised = (sim.recruitRaised || 0) + 1;
  }
}
// the recruiter's faction, if their goal carries one still live
export const recruitFaction = (sim, g) => g?.faction ? live(sim).find(f => f.id === g.faction && f.rally) || null : null;
// who holds the faction's side of the story as a main view (any question) and isn't in it: the ones a recruiter is shown
export const sideHolders = (sim, f, ids) => ids.filter(k => !f.members[k] && holds(sim, sim.cat, k, f.core) >= MIND.nudgeConviction);
// a yes to a recruiter: holding the rally's "for", as firmly as one holds what they themselves said
export function joinRecruit(sim, f, y, X) {
  sim.whisper(y, f.rally.for, MIND.newsSelf, `joined ${X.name}`);
  remember(sim, y, `On ${when(sim.t)} you agreed to stand with ${X.name}: ${labelOf(sim, f.core)}.`);
  sim.recruitJoins = (sim.recruitJoins || 0) + 1;
}

// involvement: each telling of a faction belief in talk (births.js), fading; and leading a plot born of one
export function noteSaid(sim, cat, by, claim) {
  const fam = side(cat, claim), m = ((sim.said ||= {})[by] ||= {}), x = m[fam];
  m[fam] = { n: (x ? x.n * 0.5 ** ((sim.t - x.t) / (FACTION.saidHalf * 1440)) : 0) + 1, t: sim.t };
}
const saidOf = (sim, id, fam) => { const x = sim.said?.[id]?.[fam]; return x ? x.n * 0.5 ** ((sim.t - x.t) / (FACTION.saidHalf * 1440)) : 0; };
const ofCreed = (sim, f, x) => x != null && (lineage() ? side(sim.cat, x) === side(sim.cat, f.core) : f.creed.includes(x));
const plotsLed = (sim, f, id) => (sim.plots || []).filter(p => p.status !== 'over' && !p.vs && p.members[id]?.part === 'started it' && ofCreed(sim, f, p.from)).length;
export const involvement = (sim, f, id) => [...new Set(f.creed.map(c => lineage() ? side(sim.cat, c) : c))].reduce((s, c) => s + saidOf(sim, id, c), 0) + FACTION.leadPlot * plotsLed(sim, f, id);
// the most involved (ties: who holds the core most firmly)
const mostInvolved = (sim, f, ids) => ids.map(k => [k, involvement(sim, f, k), holds(sim, sim.cat, k, f.core)]).sort((x, y) => y[1] - x[1] || y[2] - x[2])[0]?.[0] ?? null;

// the leader's sway, 0..1: their share of the members' involvement with its beliefs (one who does all the talking: 1), and their
// standing (minds.js: leading a strong plot, a following, the village taking up their beliefs), whichever is more
// (Uri, 25 Oct: relational) the standing is as member k sees the leader
function swayOf(sim, f, L, ids, k) {
  const all = ids.reduce((s, k) => s + involvement(sim, f, k), 0);
  return Math.max(all > 0 ? involvement(sim, f, L) / all * Math.min(ids.length, 4) / 4 : 0, standingOf(sim, L, k));   // (a share among few means less: ×n/4 up to 4)
}
// a member's give to the leader's word on a belief, 0..1: loyalty to those above them and credulity, less how firmly they hold a
// view of their own on that question that isn't the leader's
function giveOf(sim, k, claim) {
  const d = sim.dispositions[k] || {}, c = claim && sim.baseClaims.get(claim);
  const own = c ? lensOf(sim).inst.view(k, c.topic) : null, other = own?.dominant && (lineage() ? side(sim.cat, own.dominant) !== side(sim.cat, claim) : familyOf(sim.cat, own.dominant) !== claim) ? own.conviction || 0 : 0;
  return ((d.loyalty ?? 0.5) + (d.credulity ?? 0.5)) / 2 * (1 - other);
}
// how the faction stands, as a fact (facts.js): members know it at once (as a secret, those keeping it quiet); others learn it
// with the news of it
function stand(sim, f) {
  const key = `faction:${f.id}`, L = f.leader != null ? sim.agents[f.leader] : null, ended = f.status === 'faded';
  const text = ended ? `${cap(them(sim, f))} have drifted apart` : L ? `${L.name} leads ${them(sim, f)}` : `${cap(them(sim, f))} have come together`;
  const open = ids_(f).filter(k => !f.quiet?.[k]), kept = ids_(f).filter(k => f.quiet?.[k]);
  setFact(sim, key, text, { known: Object.fromEntries(open.map(k => [k, 'with them'])), ended });
  setFact(sim, key, text, { known: Object.fromEntries(kept.map(k => [k, 'with them'])), secret: true, ended });
  return key;
}
// each member, on joining, decides whether to keep it quiet: by wariness and nerves, their own stake full (as keepSecret)
function quiet(sim, f, k) {
  const d = sim.dispositions[k] || {}, p = 4 * MIND.secretBase * (0.5 + (d.wariness ?? 0.5)) * (0.8 + 0.4 * (d.neuroticism ?? 0.5));   // (×4: one's own stake, as keepSecret's against a bystander's)
  (f.quiet ||= {})[k] = makeRng(hashSeed(sim.seed, `faction quiet ${f.id} ${k}`)).chance(Math.min(0.9, p));
}
function event(sim, cat, f, kind, text, by) {
  const key = stand(sim, f);
  const e = record(sim, { kind: 'faction', level: 'goal', text, who: ids_(f),
    known: Object.fromEntries(ids_(f).map(k => [k, 'with them'])), cause: { faction: f.id, what: kind } });
  carry(sim, e, [key]);
  spreadEvent(sim, cat, e, by, `What are ${factionName(sim, f)} after?`, f.core);
  // those keeping it quiet don't pass the news on, unless it slips (minds.js slips)
  const topic = e.claim && sim.baseClaims.get(e.claim)?.topic;
  if (topic) for (const k of ids_(f).filter(k => f.quiet?.[k])) { ((sim.secrets ||= {})[k] ||= {})[topic] = { entry: e.id, claim: e.claim, text: e.text, t: sim.t }; e.known[k].secret = true; }
  return e;
}
export const factionsKnown = (sim, id) => live(sim).filter(f => f.members[id] || knowsFact(sim, `faction:${f.id}`, id));

// the leader's question, as a plot's: "Is L right to lead them?" Members start on right; their plots that came to nothing lend
// "astray"; talk sorts doubts onto it like any claim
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
const astrayOf = (sim, f, k) => { const q = f.q; if (!q) return false; const v = lensOf(sim).inst.view(k, q.topic); return v.dominant === q.bad && v.conviction >= MIND.joinConviction; };
function breakAway(sim, cat, f, k, out) {
  const own = live(sim).find(x => x.splitFrom === f.id && ids_(x).length), L = sim.agents[f.leader], day = when(sim.t);
  if (own) {
    delete f.members[k]; own.members[k] = { t: sim.t, how: `followed ${sim.agents[own.leader]?.name}` };
    remember(sim, k, `On ${day} you left ${factionName(sim, f)} and went with ${sim.agents[own.leader]?.name}.`);
    out.push({ faction: own.id, who: k, follows: own.leader }); return;
  }
  if (sim.t - (f.lastSplit ?? -1e9) < MIND.fractureGap * 1440) return;
  delete f.members[k];
  const g = { id: `f${sim.factions.length + 1}`, core: f.core, creed: [...f.creed], word: [], members: { [k]: { t: sim.t, how: 'broke away' } }, leader: k, t: sim.t, status: 'live', splitFrom: f.id, quiet: { [k]: !!f.quiet?.[k] } };
  sim.factions.push(g); f.lastSplit = g.lastSplit = sim.t;
  remember(sim, k, `On ${day} you broke with ${L?.name}: you mean to lead ${them(sim, f)} your own way.`);
  if (L) remember(sim, L.id, `On ${day} ${sim.agents[k].name} broke with you and took their own way.`);
  event(sim, cat, f, 'split', `${sim.agents[k].name} broke with ${L?.name ?? 'the others'}, among ${them(sim, f)}`, k);
  out.push({ faction: g.id, who: k, split: f.id });
}

// at every look (minds.js updateMinds). Returns log items
export async function factionLook(sim, opts = {}) {
  if (!FACTION.on) return [];
  const cat = opts.cat || sim.cat, out = [], people = adults(sim);
  sim.factions ||= [];
  // forming: an ideological belief held by a strong thread's share, for as long as a belief takes to become communal
  const since = (sim.factionSince ||= {});
  // (lineage: every side of every story, by the version most hold, not only the ideological; never a faction's or plot's own question)
  const cands = lineage() ? Object.fromEntries([...new Map((cat?.list?.() || []).filter(e => { const c = sim.baseClaims.get(e.id); return c && !c.gone && !c.doubt && !c.plan; })
      .map(e => [side(cat, e.id), e.id])).values()].map(id => [id, true])) : sim.ideal || {};
  if (FACTION.rally && FACTION.recruit) recruits(sim, cat, people, out);
  else if (FACTION.rally) await rallies(sim, cat, people, out, opts.generate);
  for (const [cid, ideal] of Object.entries(FACTION.rally ? {} : cands)) {
    const c = sim.baseClaims.get(cid);
    if (!ideal || !c || c.gone || live(sim).some(f => f.core === cid || (lineage() && side(cat, f.core) === side(cat, cid)))) { delete since[cid]; continue; }
    const holders = people.filter(a => believes(sim, cat, a.id, cid));
    if (holders.length < MIND.hotShare * people.length) { delete since[cid]; continue; }
    since[cid] ??= sim.t;
    if (sim.t - since[cid] < sim.communalDays * 1440) continue;
    delete since[cid];
    const f = { id: `f${sim.factions.length + 1}`, core: cid, creed: [cid], word: [], members: {}, leader: null, t: sim.t, status: 'live' };
    sim.factions.push(f);
    for (const a of holders) { f.members[a.id] = { t: sim.t, how: 'holds it' }; quiet(sim, f, a.id); }
    f.leader = mostInvolved(sim, f, ids_(f));
    event(sim, cat, f, 'formed', f.leader != null ? `${sim.agents[f.leader].name} has gathered ${them(sim, f)}` : `Many in Ashwick have come together, holding that ${labelOf(sim, f.core)}`, f.leader ?? ids_(f)[0]);
    out.push({ faction: f.id, formed: factionName(sim, f), n: ids_(f).length });
  }
  for (const f of live(sim)) {
    // members come and go as they come to hold it or stop (or as fear holds them)
    for (const k of ids_(f)) {
      const m = f.members[k], held = k === f.leader && f.rally && sim.t - f.t < 60 ? true : inIt(sim, cat, f, k);
      if (m.how === 'made to' && held) m.how = 'came to hold it';
      const forced = m.how === 'made to' && !sim.agents[m.by]?.gone && complyChance(sim, m.by, k) >= FACTION.fear;
      if (sim.agents[k].gone || (!held && !forced)) { delete f.members[k]; out.push({ faction: f.id, who: k, left: true }); if (f.leader === k) f.leader = null; }
    }
    const split = new Set(live(sim).filter(x => x !== f && (x.splitFrom === f.id || f.splitFrom === x.id)).flatMap(ids_));
    for (const a of people) if (!f.members[a.id] && !split.has(a.id) && !astrayOf(sim, f, a.id) && inIt(sim, cat, f, a.id)) {
      f.members[a.id] = { t: sim.t, how: 'holds it' }; quiet(sim, f, a.id); out.push({ faction: f.id, who: a.id, joined: true });
      remember(sim, a.id, `Lately you have found yourself among ${factionName(sim, f)}.`);
    }
    const you = youHold(sim, cat, f.core);
    if (you !== !!f.player) { f.player = you ? { t: sim.t, how: 'holds it' } : undefined; out.push({ faction: f.id, who: 'player', [you ? 'joined' : 'left']: true }); }
    let ids = ids_(f);
    // (a rally no one took up: its raiser alone still, after rallyWait days)
    if (f.rally && ids.length <= 1 && sim.t - f.t >= FACTION.rallyWait * 1440) { for (const k of ids) delete f.members[k]; ids = []; }
    if (!ids.length) { f.status = 'faded'; f.ended = sim.t; event(sim, cat, f, 'faded', `${cap(them(sim, f))} have drifted apart`, f.leader); out.push({ faction: f.id, faded: true }); continue; }
    // the leader: deposed when most members hold that they lead astray, or stepping down when convinced of it themselves
    const q = leadQuestion(sim, cat, f);
    if (q) for (const p of (sim.plots || []).filter(p => p.status === 'over' && !p.ended?.met && (p.ended?.t ?? 0) > (f.looked ?? f.t) && ofCreed(sim, f, p.from)))
      for (const k of ids) sim.whisper(k, q.bad, MIND.setbackDoubt, 'learned of a setback');
    f.looked = sim.t;
    if (f.leader != null && q) {
      const L = f.leader, against = ids.filter(k => astrayOf(sim, f, k)).length;
      const how = astrayOf(sim, f, L) ? 'stepped down' : against > ids.length / 2 ? 'was deposed' : null;
      if (how) {
        f.leader = mostInvolved(sim, f, ids.filter(k => k !== L && !astrayOf(sim, f, k)));
        remember(sim, L, how === 'stepped down' ? `You stepped down from leading ${them(sim, f)}.` : `${cap(them(sim, f))} turned you out as their leader.`);
        event(sim, cat, f, 'leader', `${sim.agents[L].name} ${how} as leader of ${them(sim, f)}` + (f.leader != null ? `; ${sim.agents[f.leader].name} leads them now` : ''), f.leader ?? L);
        out.push({ faction: f.id, who: L, [how === 'stepped down' ? 'steppedDown' : 'deposed']: true });
        if (f.leader != null) out.push({ faction: f.id, who: f.leader, leads: true });
      } else for (const k of ids) if (k !== L && astrayOf(sim, f, k)) breakAway(sim, cat, f, k, out);   // (a few: they go their own way)
    }
    if (f.leader == null) { f.leader = mostInvolved(sim, f, ids_(f)); if (f.leader != null) out.push({ faction: f.id, who: f.leader, leads: true }); }
    ids = ids_(f);
    // its beliefs: the core, and the other ideological beliefs most members share (the communal share, among them)
    const tally = new Map();
    for (const k of ids) for (const t of sim.topics.filter(t => !t.open)) {
      const v = lensOf(sim).inst.view(k, t.id); if (!v.dominant) continue;
      const r = familyOf(cat, v.dominant);
      if (r !== f.core && sim.ideal?.[r] && !sim.baseClaims.get(r)?.gone) tally.set(r, (tally.get(r) || 0) + 1);
    }
    f.creed = [f.core, ...[...tally].filter(([, x]) => x / ids.length >= sim.communalShare).sort((x, y) => y[1] - x[1]).map(([r]) => r)];
    // (lineage: its creed is its side of the story, claims, deeds and news, the ones most of its members hold first, a few)
    if (lineage()) f.creed = [...f.creed, ...(cat?.list?.() || []).filter(e => !f.creed.includes(e.id) && side(cat, e.id) === side(cat, f.core) && !sim.baseClaims.get(e.id)?.gone)
      .map(e => [e.id, ids.filter(k => lensOf(sim).inst.view(k, e.topic).dominant === e.id).length]).filter(([, n]) => n).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([id]) => id)];
    // steering: the leader's own ideological beliefs press on each member, and their goal pulls them, by sway × give
    f.word = [];
    if (f.leader != null) {
      const L = f.leader, sway = k => swayOf(sim, f, L, ids, k);
      f.word = sim.topics.filter(t => !t.open).map(t => lensOf(sim).inst.view(L, t.id)).filter(v => v.dominant).map(v => familyOf(cat, v.dominant))
        .filter(r => sim.ideal?.[r] && !f.creed.includes(r) && !sim.baseClaims.get(r)?.gone);
      const g = mindOf(sim, L).goal;
      for (const k of ids) if (k !== L) {
        for (const r of f.word) sim.whisper(k, r, sway(k) * giveOf(sim, k, r) * MIND.newsWitness, 'the leader said so');
        if (g && g.strength >= MIND.goalFloor && !mindOf(sim, k).goal)
          nudge(sim, k, { aim: g.aim, why: `${sim.agents[L].name}, who leads you, means to ${g.aim}`, event: true, from: g.from, topic: g.topic, group: true, drive: sway(k) * giveOf(sim, k, g.from) * g.strength });
      }
    }
    stand(sim, f);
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

// what a villager's own factions add to their prompt (minds.js mindText)
export function factionText(sim, a) {
  if (!FACTION.on) return '';
  const out = [];
  for (const f of factionsOf(sim, a.id)) {
    const n = ids_(f).length, m = f.members[a.id], L = f.leader != null ? sim.agents[f.leader] : null;
    if (m.how === 'made to') { out.push(`You were made to side with ${factionName(sim, f)} at bladepoint; you go along with them, for now.`); continue; }
    out.push(`You are one of ${n} who hold that ${labelOf(sim, f.core)}.` + (f.leader === a.id ? ' You lead them.' : L ? ` ${L.name} leads them.` : '') +
      (f.creed.length > 1 ? ` Among you it is taken as true that: ${f.creed.map(c => labelOf(sim, c)).join('; ')}.` : '') +
      (L && f.leader !== a.id && f.word.length ? ` ${first(L)} tells you that ${f.word.slice(0, 2).map(c => labelOf(sim, c)).join(', and that ')}.` : '') +
      (f.quiet?.[a.id] ? ' You keep it quiet that you are one of them.' : ''));
  }
  return out.join(' ');
}

// for the player and the log: each live faction (the player: those they know of)
export const factionsShown = (sim, id = null) => (id == null ? live(sim) : factionsKnown(sim, id)).map(f => ({ id: f.id, name: factionName(sim, f),
  core: labelOf(sim, f.core), creed: f.creed.filter(c => c !== f.core).map(c => labelOf(sim, c)), word: (f.word || []).map(c => labelOf(sim, c)),
  leader: f.leader != null ? sim.agents[f.leader].name : null, members: ids_(f).map(k => sim.agents[k].name), quiet: Object.values(f.quiet || {}).filter(Boolean).length,
  forced: Object.values(f.members).filter(m => m.how === 'made to').length, splitFrom: f.splitFrom || null }));
