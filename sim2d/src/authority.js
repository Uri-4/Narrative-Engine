// Authority and coercion (Uri, 22 Oct, relayed: MUST). Two pieces, both deeds the planner may choose, and both open to the player.
//
// 1. At bladepoint (threaten): make someone hand over grain, keep quiet, or obey, under threat of force. They comply without
//    believing (no belief moves). It is a ledger event (who threatened whom, who saw it) and leaves a grudge that builds with
//    each threat and nudges them toward making the threatener answer for it: latent pressure that may surface later.
//    Whether they comply is a chance from the two of them (force against nerve), not a model call: chances from character
//    are the sim's own math (the emergence thesis).
// 2. Powers, not a seat: setting the hall's grain price, collecting the food-rent, judging, the tally. Each has a gatekeeper
//    who carries it out (the steward, the priest, a reeve if there is one) and subjects who obey or refuse. A power changes
//    hands when its gatekeeper takes someone's word on it (command): won by talk (the gatekeeper decides, in character) or at
//    bladepoint. The setting records only facts ("the steward sets the hall's grain price at Hereward's word", "Leofrun
//    refused to pay"); who may rightly command stays belief. The same for villagers and the player: after the lord is driven
//    out, anyone may start giving orders, and the village decides whether to obey.
// Every number here is a PLACEHOLDER (Uri owns them).
import { DEEDS, MIND, mindOf, deedDone, remember, nudge, spreadEvent, when, decide } from './minds.js';
import { setFact, carry } from './facts.js';
import { record, know } from './ledger.js';
import { makeRng, hashSeed } from './rng.js';
import { generate } from './llm.js';
import { closestTopic } from './catalogue.js';

export const AUTH = {
  on: true,
  // compliance at bladepoint: logistic(k · (force − nerve − mid)); force from the threatener's health and their plot-fellows
  // close by, nerve from the target's steadiness, grievance and health (PLACEHOLDER)
  threat: { k: 6, mid: 0.1, ally: 0.25, pcForce: 0.6, by: 'character' },   // by: who decides whether one threatened gives way: 'character' (asked, in character: giveWay) | 'dice' (the chance below, as until 12 Nov)
  grainShare: 0.5,        // of the target's store, handed over at bladepoint (PLACEHOLDER)
  grudgeDrive: 0.35,      // how hard one threat pushes the victim toward making the threatener answer; each more adds this (PLACEHOLDER)
  // obeying an order under a power held by someone who isn't the lord: logistic(k · (loyalty·w + law·w + fear − mid)) (PLACEHOLDER)
  obey: { k: 5, loyalty: 0.5, law: 0.5, fear: 0.6, agreed: 0.4, mid: 0.45 },   // (agreed: one who said they'd obey)
  // (22 Oct, PROPOSED, awaiting Uri's yes: branch authority-wiring) what being silenced, a grudge and the judging power do
  silence: true,          // one made to keep quiet at bladepoint keeps quiet as a secret is kept (minds.js): silence()
  silenceMatch: 0.3,      // ...on the question the demand's words fit this well, when the threatener has no goal's question (PLACEHOLDER)
  grudgeTold: true,       // a grudge is in its bearer's prompt, in talk and in planning, for as long as they bear it (not only its nudge's days)
  judging: true,          // the holder of judging may have someone judged before the village: the judge deed, judgeBefore()
  powers: {
    prices: { gate: 'steward', text: "the hall's grain price", carry: "sets the hall's grain price" },
    rent: { gate: 'steward', text: 'the food-rent', carry: 'collects the food-rent' },
    judge: { gate: 'priest', text: 'judging disputes', carry: 'judges disputes' },
    tally: { gate: 'reeve', text: 'the tally of the fields', carry: 'keeps the tally' },
  },
};

const name = (sim, id) => id === 'player' ? 'the stranger in the blue cloak' : sim.agents[id].name;
const first = (sim, id) => id === 'player' ? 'the stranger' : sim.agents[id].name.split(' ')[0];
const logistic = x => 1 / (1 + Math.exp(-x));
const houseOf = (sim, id) => id !== 'player' && sim.food?.houses[sim.agents[id]?.family];

// ── powers
export function setupPowers(sim) {
  const lord = sim.agents.find(a => a.role === 'lord' && !a.gone);
  sim.powers = Object.fromEntries(Object.entries(AUTH.powers).map(([k, p]) => [k, { holder: lord?.id ?? null, since: 0 }]));
}
const gatekeeper = (sim, p) => sim.agents.find(a => !a.gone && a.role === AUTH.powers[p].gate);
// who holds a power now (null if no one: the lord gone and no one has taken it)
export function holderOf(sim, p) {
  const h = sim.powers?.[p]?.holder;
  return h == null || h === 'player' ? h ?? null : sim.agents[h]?.gone ? null : h;
}
const powerIn = text => Object.keys(AUTH.powers).find(k => ({ prices: /price|sell|buy|grain from the hall/i, rent: /rent|collect|due|levy|feorm/i,
  judge: /judg|dispute|justice|verdict|punish/i, tally: /tally|count|reckon/i })[k].test(text || ''));
const lordGone = sim => !sim.agents.some(a => a.role === 'lord' && !a.gone);
// who carries out whose word is a fact (facts.js: how things stand, permeable): the two in it know at once; the change is an
// event, told as news, and whoever comes to know of it learns the fact. Until then the rest go on as they thought (the
// scenario's lore: the lord's steward, for the lord)
function powerFact(sim, p, holder, gk, how) {
  const text = holder === gk ? `${name(sim, gk)} ${AUTH.powers[p].carry} at no one's word but their own` : `${name(sim, gk)} ${AUTH.powers[p].carry} at ${name(sim, holder)}'s word${how ? ` (${how})` : ''}`;
  const there = Object.fromEntries([holder, gk].filter(x => x !== 'player').map(x => [x, 'was there']));
  const key = `power:${p}`; setFact(sim, key, text, { known: there });
  const e = record(sim, { kind: 'power', level: 'goal', text: holder === gk ? `${name(sim, gk)} took ${AUTH.powers[p].text} into their own hands` : `${name(sim, gk)} took ${name(sim, holder)}'s word on ${AUTH.powers[p].text}${how ? ` (${how})` : ''}`,
    who: [holder, gk].filter(x => x !== 'player'), known: there });
  carry(sim, e, [key]);
  spreadEvent(sim, sim.cat, e, typeof holder === 'number' ? holder : gk, `Who ${AUTH.powers[p].carry} now?`, null);
  ruleNews(sim, holder);
  return e;
}
// (Uri, 24 Oct: "become lord of Ashwick") one who comes to hold every one of the lord's powers holds what the lord held: news to
// all Ashwick, a belief like any other, on its own question; what the village makes of it is theirs. Whether that is being lord is
// Uri's (PLACEHOLDER: ruler() is the test's measure)
// (only the powers someone carries out: a village with no reeve has no tally to hold)
export const ruler = sim => { const hs = Object.keys(AUTH.powers).filter(k => gatekeeper(sim, k)).map(k => holderOf(sim, k)); return hs.length && hs.every(h => h != null && h === hs[0]) ? hs[0] : null; };
function ruleNews(sim, holder) {
  if (ruler(sim) !== holder || sim.ruledBy === holder) return;
  const lord = sim.agents.find(a => a.role === 'lord');
  if (lord && holder === lord.id) { sim.ruledBy = holder; return; }   // (the lord holding his own is how it began)
  sim.ruledBy = holder;
  const e = record(sim, { kind: 'rule', level: 'goal', text: `${name(sim, holder)} now holds all that the lord held in Ashwick: ${Object.values(AUTH.powers).map(p => p.text).join(', ')}`,
    who: [holder].filter(x => x !== 'player'), known: Object.fromEntries(sim.agents.filter(o => !o.gone && o.role !== 'child').map(o => [o.id, 'heard'])) });
  spreadEvent(sim, sim.cat, e, typeof holder === 'number' ? holder : (lord?.id ?? 0), 'Who is lord of Ashwick now?', null);
}

// ── grudges: who bears whom a grudge for being threatened; each threat adds to it and nudges them (minds.js nudge: whether
// they take it up is theirs)
function grudge(sim, victim, doer, what) {
  if (victim === 'player') return;
  const g = ((sim.grudges ||= {})[victim] ||= {})[doer] ||= { n: 0, t: sim.t };
  g.n += 1; g.t = sim.t;
  nudge(sim, victim, { aim: `make ${name(sim, doer)} answer for threatening you`, why: `${name(sim, doer)} ${what}${g.n > 1 ? `, ${g.n} times now` : ''}`,
    event: true, group: true, target: doer === 'player' ? null : name(sim, doer), drive: Math.min(1, AUTH.grudgeDrive * g.n + 0.2) });
}
export const grudgeText = (sim, id) => Object.entries(sim.grudges?.[id] || {}).map(([d, g]) => `You bear ${d === 'player' ? 'the stranger in the blue cloak' : sim.agents[d].name} a grudge: they threatened you${g.n > 1 ? ` ${g.n} times` : ''}.`).join(' ');
const nearby = (sim, x, ...not) => sim.agents.filter(o => !o.gone && o.id !== x && !not.includes(o.id) && Math.hypot(o.x - sim.agents[x].x, o.y - sim.agents[x].y) < (MIND.witnessRadius || 6)).map(o => o.id);

// ── silence (PROPOSED): one made at bladepoint to keep quiet keeps quiet as a secret is kept (minds.js keepSecret): their view on
// the matter isn't passed on in talk (sim.js), their prompt says they keep it to themselves, and it may still slip (minds.js
// slips, the more in drink). The matter is the question the threatener's goal is about, else the one the demand's words fit
// (AUTH.silenceMatch); the threat itself is kept quiet too. It holds while the threatener is in Ashwick (minds.js departed).
// Nothing rolled: what they say is theirs. Returns the questions kept quiet
const quietAbout = demand => (demand || '').replace(/^.*?\b(?:quiet|silent|silence|say nothing|tell no one|never speak|hold (?:your|their) tongue)\b\s*(?:about|of|on|over)?\s*/i, '').replace(/\.$/, '') || 'it';
export function silence(sim, to, by, e, demand) {
  if (!AUTH.silence || to === 'player') return [];
  const S = ((sim.secrets ||= {})[to] ||= {}), lens = (sim.models.find(m => m.def.id === sim.lens) || sim.models[0]).inst, kept = [], about = quietAbout(demand);
  const own = by !== 'player' && mindOf(sim, by).goal?.topic, fit = !own && sim.cat ? closestTopic(sim, sim.cat, about) : null;
  const topic = [own, fit && fit.score >= AUTH.silenceMatch ? fit.topic : null].find(t => t && sim.topics.some(x => x.id === t && !x.open));
  if (topic) { S[topic] = { entry: e?.id ?? null, claim: lens.view(to, topic).dominant || null, text: `${name(sim, by)} made you swear at bladepoint to keep quiet about ${about}`, t: sim.t, by }; kept.push(topic); }
  const tt = e?.claim && sim.baseClaims.get(e.claim)?.topic;
  if (tt && !S[tt]) { S[tt] = { entry: e.id, claim: e.claim, text: `${name(sim, by)} threatened you at bladepoint`, t: sim.t, by }; kept.push(tt); }
  if (e?.known?.[to]) e.known[to].secret = true;
  return kept;
}

// ── judging (PROPOSED): the holder of the power has the priest judge someone before the village, the verdict theirs to set. A
// public act: the whole village knows it was done (the ledger, so the setting), the news is born into those there and spreads,
// on a question of its own ("Was the judgment of X just?"): whether X did it stays belief. One judged guilty is nudged to clear
// their name (whether they try is theirs). An aim like "see X answer for it" may then be met, by the planner's own reading
// of what they know (minds.js planObjective)
export function judgeBefore(sim, by, who, about, verdict) {
  const gk = sim.agents.find(a => !a.gone && a.role === AUTH.powers.judge.gate), v = verdict === 'not guilty' ? 'not guilty' : 'guilty';
  const what = (about || 'the matter').replace(/^(on|about|for|of|over)\s+/i, '').replace(/\.$/, '');
  return { verdict: v, text: `${name(sim, gk.id)} judged ${name(sim, who)} ${v} of ${what}${by === gk.id ? '' : `, at ${name(sim, by)}'s word`}` };
}

// ── at bladepoint
function force(sim, id) {
  if (id === 'player') return AUTH.threat.pcForce;
  const a = sim.agents[id], plot = mindOf(sim, id).goal?.plot, p = plot && sim.plots?.find(x => x.id === plot);
  const near = p ? Object.keys(p.members).map(Number).filter(k => k !== id && !sim.agents[k].gone && Math.hypot(sim.agents[k].x - a.x, sim.agents[k].y - a.y) < 8).length : 0;
  return (a.hp ?? 10) / 10 * (1 + AUTH.threat.ally * near);
}
function nerve(sim, id) {
  const d = sim.dispositions[id] || {};
  return 0.5 * (1 - (d.neuroticism ?? 0.5)) + 0.3 * (d.grievance ?? 0.5) + 0.2 * (sim.agents[id].hp ?? 10) / 10;
}
export const complyChance = (sim, by, to) => logistic(AUTH.threat.k * (force(sim, by) - nerve(sim, to) - AUTH.threat.mid));
// (checked in this order: "keep quiet about the grain" is silence, "obey my word on the food-rent" is obeying)
const DEMAND = { join: /\bjoin\b|side with|stand with|one of us|follow me/i, quiet: /quiet|silent|silence|tell no one|say nothing|tongue|secret|never speak/i,
  obey: /obey|order|word|serve|answer to|command|collect|price|rent|tally|judg/i, grain: /grain|bushel|food|store|harvest/i };
const demandOf = text => Object.keys(DEMAND).find(k => DEMAND[k].test(text || '')) || 'other';

// (Uri, 24 Oct: "only adults should have access") a household's grain is in its grown members' hands: one who can't give it
// can't be made to. What a threat to a child means to their kin is theirs to make of it: a threat is a harm, which kin hear of at
// once (ledger.js), and they believe, plan and act on it as on anything else (no rule routes the demand to them)
const canGive = (sim, id) => id !== 'player' && sim.agents[id]?.role !== 'child' && (!sim.food || !!houseOf(sim, id));   // (no food in the run: no stores to check)
// (12 Nov; the thesis: "a character's choice belongs to that character... a dice roll doesn't decide it, and neither does a
// force-against-nerve formula"; Uri on threats: "the math and model together") whether one with a blade at them gives way is theirs:
// they are asked, in character (minds.js decide: their temperament, memory and mood), and the math is what they are told of the
// moment, as plain facts: how the two compare in strength, who stands near, their own hurts. Returns yes or no; null where the
// dice still stand (the stranger threatened, a child, AUTH.threat.by 'dice')
export async function giveWay(sim, by, to, demand, opts = {}) {
  const y = sim.agents[to]; if (AUTH.threat.by !== 'character' || to === 'player' || !y || y.role === 'child') return null;
  const gap = force(sim, by) - nerve(sim, to), what = demand.replace(/^(to |that )/i, '').replace(/\.$/, '');
  const plot = by !== 'player' && mindOf(sim, by).goal?.plot, pl = plot && sim.plots?.find(x => x.id === plot), a = by === 'player' ? null : sim.agents[by];
  const withThem = pl && a ? Object.keys(pl.members).map(Number).filter(k => k !== by && !sim.agents[k].gone && Math.hypot(sim.agents[k].x - a.x, sim.agents[k].y - a.y) < 8).length : 0;
  const facts = [gap > 0.25 ? 'They look much the stronger.' : gap > 0 ? 'They look the stronger.' : gap > -0.25 ? 'You look about a match for them.' : 'You think you could stand against them.',
    withThem ? `${withThem} of theirs stand${withThem === 1 ? 's' : ''} near.` : 'They are alone.', (y.hp ?? 10) < 5 ? 'You are hurt already.' : ''].filter(Boolean).join(' ');
  const d = await decide(sim, y, `${name(sim, by)} holds a blade to you and demands that you ${what}. ${facts} Do you give way and do it?`, opts);
  return d.yes;
}
// threaten: by (a villager's id or 'player') makes to comply, or not. Returns { yes, kind, text }. given: the answer of the one
// threatened (giveWay), where they were asked; else the chance decides
export function threaten(sim, by, to, demand, given = null) {
  const kind = demandOf(demand), X = name(sim, by), Y = name(sim, to), what = demand.replace(/^(to |that )/i, '').replace(/\.$/, '');
  if (kind === 'grain' && !canGive(sim, to)) { grudge(sim, to, by, `threatened you at bladepoint to ${what}`); return { yes: false, kind, text: `${X} threatened ${Y} at bladepoint to ${what}, but it was not ${Y}'s to give` }; }
  const p = complyChance(sim, by, to);
  const yes = given ?? makeRng(hashSeed(sim.seed, `threat ${by} ${to} ${sim.t}`)).chance(p);
  let text = yes ? `${X} made ${Y}, at bladepoint, ${what}` : `${Y} would not ${what}, though ${X} threatened them at bladepoint`;
  if (yes && kind === 'grain') {
    const from = houseOf(sim, to), into = by === 'player' ? null : houseOf(sim, by);
    if (from && from !== into) { const n = from.store * AUTH.grainShare; from.store -= n; if (into) into.store += n; text = `${X} made ${Y} hand over ${n.toFixed(0)} bushels of grain at bladepoint`; }
  }
  // (a 'join' at bladepoint put them in the threatener's faction until factions went, 26 Oct; now the deed and the grudge only)
  if (yes && kind === 'obey') {
    // a gatekeeper made to take the threatener's word on a power: the power changes hands, by force
    const pw = powerIn(demand) || (AUTH.powers[Object.keys(AUTH.powers).find(k => AUTH.powers[k].gate === sim.agents[to]?.role)] ? Object.keys(AUTH.powers).find(k => AUTH.powers[k].gate === sim.agents[to]?.role) : null);
    if (pw && AUTH.powers[pw].gate === sim.agents[to]?.role) { sim.powers[pw] = { holder: by, since: sim.t, how: 'at bladepoint' }; powerFact(sim, pw, by, to, 'made to, at bladepoint'); }
    else ((sim.coerced ||= {})[to] ||= {})[by] = sim.t;   // a subject made to obey: they obey this one's orders (obeyChance)
  }
  if (yes && kind === 'quiet') ((sim.silenced ||= {})[to] ||= {})[by] = { about: what, t: sim.t };
  grudge(sim, to, by, yes ? `made you, at bladepoint, ${what}` : `threatened you at bladepoint to ${what}`);
  return { yes, kind, text };
}

// would this villager obey an order under a power held by someone who isn't the lord? (the lord's orders go on as they always did)
export function obeyChance(sim, id, holder) {
  if (holder != null && holder !== 'player' && sim.agents[holder]?.role === 'lord') return 1;
  const d = sim.dispositions[id] || {}, O = AUTH.obey, fear = sim.coerced?.[id]?.[holder] != null ? O.fear : 0, gave = sim.obeyed?.[id]?.[holder] != null ? O.agreed : 0;
  return logistic(O.k * (O.loyalty * (d.loyalty ?? 0.5) + O.law * (d.law ?? 0.5) + fear + gave - O.mid));
}
export function obeys(sim, id, holder, why) {
  return makeRng(hashSeed(sim.seed, `obey ${id} ${holder} ${why} ${Math.floor(sim.t / 1440)}`)).chance(obeyChance(sim, id, holder));
}
// a subject's refusal is an event, and nudges the holder toward making them obey (enforcement is the holder's to choose)
export function refused(sim, id, holder, p) {
  const text = `${name(sim, id)} refused ${name(sim, holder)}'s order on ${AUTH.powers[p].text}`;
  const e = record(sim, { kind: 'refused order', level: 'goal', text, who: [id, holder].filter(x => x !== 'player'),
    known: { [id]: 'did it', ...(holder !== 'player' ? { [holder]: 'was there' } : {}) } });
  if (holder !== 'player') nudge(sim, holder, { aim: `make ${name(sim, id)} obey your word on ${AUTH.powers[p].text}`, why: text, event: true, group: true, target: name(sim, id) });
  remember(sim, id, `You refused ${name(sim, holder)}'s order on ${AUTH.powers[p].text}.`);
  return e;
}

// a gatekeeper who agreed, in a talk, to carry out their powers at another's word (agreements.js): each power they carry passes
export function takeWord(sim, gk, holder) {
  if (gk === 'player') return null;
  const ps = Object.keys(AUTH.powers).filter(k => AUTH.powers[k].gate === sim.agents[gk]?.role);
  if (!ps.length) return `${name(sim, gk)} carries out none of the lord's powers`;
  for (const p of ps) { sim.powers[p] = { holder, since: sim.t, how: 'agreed' }; powerFact(sim, p, holder, gk); }
  return `${name(sim, gk)} now carries out ${ps.map(p => AUTH.powers[p].text).join(' and ')} at ${name(sim, holder)}'s word`;
}
// ── the gatekeeper's choice, in character (one call, rare): take this one's word on the power?
const YES = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
async function gatekeeperTakes(sim, gk, by, p) {
  if (sim.coerced?.[gk]?.[by] != null) return true;
  if (MIND.decider) return MIND.decider(sim, sim.agents[gk], `take ${by}'s word on ${p}`).yes;   // (tests: a stand-in for the model)
  const a = sim.agents[gk], h = holderOf(sim, p), lordHere = !lordGone(sim);
  const q = `You are ${a.name}, the ${a.role} of Ashwick${a.lore?.public ? `: you ${a.lore.public}` : ''}. You carry out ${AUTH.powers[p].text}. ` +
    `${h != null ? `Until now you have done it at ${name(sim, h)}'s word.` : 'No one has given you orders on it since the lord left.'} ${lordHere ? '' : 'The lord is gone from Ashwick. '}` +
    `${name(sim, by)} orders you to carry it out at their word from now on. Do you take ${first(sim, by)}'s word on it?\nanswer: "yes" or "no".`;
  const r = await generate([{ role: 'user', content: q }], { format: YES, temperature: 0.3, seed: hashSeed(sim.seed, `gate ${gk} ${by} ${sim.t}`) });
  return r?.answer === 'yes';
}
// command: by gives to an order on a power. To its gatekeeper: take my word on it from now on (the power changes hands). To anyone
// else, a subject: obey my word on it (they obey or refuse; a gatekeeper with no one over them takes the power themselves first:
// after the lord is gone the steward may start giving orders, and the village decides whether to obey). Returns { yes, text, p }
export async function command(sim, by, gk, about) {
  const gates = id => id !== 'player' && Object.keys(AUTH.powers).filter(k => AUTH.powers[k].gate === sim.agents[id]?.role);
  const p = powerIn(about) || (gates(gk) || [])[0] || (gates(by) || [])[0];
  if (!p) return { yes: false, p: null, text: `${name(sim, by)} gave ${name(sim, gk)} an order on ${about}, but no one carries that out` };
  if (AUTH.powers[p].gate !== sim.agents[gk]?.role) return orderSubject(sim, by, gk, p);
  const yes = by === gk || await gatekeeperTakes(sim, gk, by, p);
  if (yes) { sim.powers[p] = { holder: by, since: sim.t, how: 'took their word' }; powerFact(sim, p, by, gk); }
  return { yes, p, text: by === gk ? `${name(sim, gk)} now ${AUTH.powers[p].carry} at no one's word but their own`
    : yes ? `${name(sim, gk)} took ${name(sim, by)}'s word on ${AUTH.powers[p].text}` : `${name(sim, gk)} would not take ${name(sim, by)}'s word on ${AUTH.powers[p].text}` };
}

function orderSubject(sim, by, to, p) {
  if (holderOf(sim, p) == null && by !== 'player' && AUTH.powers[p].gate === sim.agents[by]?.role) { sim.powers[p] = { holder: by, since: sim.t, how: 'took it' }; powerFact(sim, p, by, by); }
  if (holderOf(sim, p) !== by) { refused(sim, to, by, p); return { yes: false, p, text: `${name(sim, to)} would not take ${name(sim, by)}'s word on ${AUTH.powers[p].text}: it is not theirs to give` }; }
  if (!obeys(sim, to, by, p)) { refused(sim, to, by, p); return { yes: false, p, text: `${name(sim, to)} refused ${name(sim, by)}'s order on ${AUTH.powers[p].text}` }; }
  ((sim.obeyed ||= {})[to] ||= {})[by] = sim.t;
  return { yes: true, p, text: `${name(sim, to)} agreed to obey ${name(sim, by)}'s word on ${AUTH.powers[p].text}` };
}

// ── the deeds, for the planner (and so for any villager); the player reaches the same functions through play.js
export function registerAuthority(sim) {
  sim.powersHeld = id => Object.keys(sim.powers || {}).filter(k => holderOf(sim, k) === id).map(k => AUTH.powers[k].text);   // (in plain sight: minds.js, what stands in a plan's way)
  if (!AUTH.on) return;
  setupPowers(sim);
  Object.assign(DEEDS, {
    threaten: { text: 'force {person} at knifepoint to {about} (hand over grain, keep quiet, or obey you): they may give way or stand firm', target: 'person', harms: true,
      async begin(sim, id, st) {
        if (st.person == null || sim.agents[st.person]?.gone) return;
        // (6 Dec: the reader's {about} is a thing, not a verb: "demands that you the grain he holds" was put to the one threatened,
        // and "Tostig would not his rent" was the news, run goods2-s5)
        const dem = st.about ? `do as told about ${st.about}` : 'do as told', r = threaten(sim, id, st.person, dem, await giveWay(sim, id, st.person, dem, { seed: sim.seed }).catch(() => null));
        const seen = nearby(sim, id, st.person);
        const e = deedDone(sim, id, { text: r.text, did: [id], to: [st.person], saw: seen, result: r.yes ? 'complied' : 'refused' });
        if (r.yes && r.kind === 'quiet') silence(sim, st.person, id, e, st.about || st.text);
      } },
    // (PROPOSED) the holder of judging has someone judged before the village; the verdict is the planner's answer (below)
    judge: { text: 'have {person} judged before the village on {about}: the priest gives the verdict you set, at your word', target: 'person',
      who: (sim, id) => AUTH.judging && holderOf(sim, 'judge') === id && !!gatekeeper(sim, 'judge'),
      begin(sim, id, st) {
        if (st.person == null || sim.agents[st.person]?.gone || !gatekeeper(sim, 'judge')) return;
        const r = judgeBefore(sim, id, st.person, st.about || st.text, sim.verdictOf?.[id]), who = st.person;
        const e = deedDone(sim, id, { text: r.text, did: [id], to: [who], saw: nearby(sim, id, who), level: 'goal', result: r.verdict,
          question: `Was the judgment of ${first(sim, who)} just?` });
        for (const a of sim.agents) if (!a.gone && a.role !== 'child') know(e, a.id, 'heard', sim.t);   // (before the village: all know it was done)
        if (r.verdict === 'guilty') nudge(sim, who, { aim: `clear ${name(sim, who)}'s name`, why: r.text, event: true, group: true });
      } },
    command: { spoken: true, text: "give {person} an order as one who rules here: to carry out or obey your word on {about} (the hall's grain price, the food-rent, judging); they may obey or refuse", target: 'person',
      // (a holder of a power, or anyone once the lord is gone: after an expulsion someone may start giving orders)
      who: (sim, id) => lordGone(sim) || Object.values(sim.powers || {}).some(p => p.holder === id),
      async begin(sim, id, st) {
        if (st.person == null || sim.agents[st.person]?.gone) return;
        const r = await command(sim, id, st.person, st.about || st.text || '');
        deedDone(sim, id, { text: r.text, did: [id], to: [st.person], result: r.yes ? 'agreed' : 'refused' });
      } },
  });
  // who holds what, in the planner of anyone who holds a power or once the lord is gone (no extra answer asked)
  (sim.planExtras ||= []).push({ who: (sim, id) => AUTH.on && (lordGone(sim) || Object.values(sim.powers || {}).some(p => p.holder === id)),
    prompt: sim => `Who gives the orders now: ${powersText(sim)}`, props: {}, apply() {} });
  // (PROPOSED) the verdict, asked of the judging power's holder with each plan (used only if the step is to judge someone)
  sim.planExtras.push({ who: (sim, id) => DEEDS.judge.who(sim, id),
    prompt: () => `verdict: if your step is to have someone judged, the verdict you will have given, "guilty" or "not guilty"; otherwise "none".`,
    props: { verdict: { type: 'string', enum: ['guilty', 'not guilty', 'none'] } }, apply(sim, id, r) { (sim.verdictOf ||= {})[id] = r.verdict; } });
  // (PROPOSED) a grudge in its bearer's prompt, talk and planning (minds.js mindText, planPrompt)
  sim.authText = a => AUTH.grudgeTold ? grudgeText(sim, a.id) : '';
}
export const powersText = sim => Object.entries(sim.powers || {}).map(([k, p]) => { const gk = gatekeeper(sim, k), h = holderOf(sim, k);
  return gk ? `${AUTH.powers[k].text}: ${gk.name} carries it out${h != null ? ` at ${name(sim, h)}'s word` : ', at no one\'s word'}` : null; }).filter(Boolean).join('; ') + '.';

// the player at bladepoint, or giving an order (Uri, 22 Oct): the same as a villager's deed, seen by those near; shared by the
// headless player (play.js) and the lab's chat (main.js)
export async function playerForce(sim, id, kind, text) {
  const a = sim.agents[id];
  const r = kind === 'threaten' ? threaten(sim, 'player', id, text, await giveWay(sim, 'player', id, text, { seed: sim.seed }).catch(() => null)) : await command(sim, 'player', id, text);
  const seen = sim.agents.filter(o => !o.gone && o.id !== id && Math.hypot(o.x - a.x, o.y - a.y) < 6).map(o => o.id);
  // (as a villager's deed, minds.js deedDone: kin hear of a harm at once, and it is news, a belief like any other; what they make of
  // it is theirs)
  const harm = kind === 'threaten', kin = harm && MIND.kinHear ? sim.agents.filter(o => !o.gone && o.id !== id && o.family === a.family).map(o => o.id) : [];
  const e = record(sim, { kind, level: 'goal', harm, text: r.text, who: [id], by: ['player'],
    known: { ...Object.fromEntries(kin.map(k => [k, 'heard'])), ...Object.fromEntries(seen.map(k => [k, 'saw it'])), [id]: 'was there' } });
  spreadEvent(sim, sim.cat, e, id, `What happened when ${r.text.split(' ').slice(0, 6).join(' ')}?`);
  if (kind === 'threaten' && r.yes && r.kind === 'quiet') silence(sim, id, 'player', e, text);   // (PROPOSED: authority.js)
  remember(sim, id, `On ${when(sim.t)} ${r.text}.`);
  return r;
}
