// Factions (Uri, 22 Oct): a meme tier between a villager's own beliefs and what the whole village says (sim.communal), and a
// variable one: factions form, grow, change leaders, split loyalties and fade. A faction is the people who hold one charged
// belief as their main view (its core); what most of them also hold is "taken as true among them" (its creed), and goes into
// each member's prompt the way the village's sayings go into everyone's. Nothing here decides what a faction is about or does:
// the beliefs are the villagers', the leader is whoever scores highest, and the plans are theirs (a nudge, as for any belief).
//  - forming: a charged belief held firmly by at least FACTION.min, short of what everyone says; or a plot of FACTION.plotAt
//    or more (its members and lead), which lives on after the plot ends while they still hold what started it
//  - joining: holding the core firmly, and only if it suits one's temperament (appeal.js: Uri, "only in factions that agree
//    with his character"), or made to at bladepoint (authority.js threaten, a demand to join): those stay only while fear holds
//    them (the threat's own sum, force against nerve, at every look: no timer), or until they come to hold it themselves
//  - in two at once: allowed (cross loyalties); opposed cores on one question can't both be someone's main view, so no one is
//    in two opposed factions unless forced
//  - a leader (Uri): the member who talks its memes up the most (each time they voice one of the creed's meme families in a
//    talk, fading by FACTION.saidHalf days) and who leads plots toward its aims; from FACTION.leadSize members a faction needs
//    one scoring FACTION.leadAt, and without one it neither grows nor raises plots ("factions need leaders above a threshold")
//  - plots: a faction's leader is nudged toward what its core would have done (a faction raises plots), and a plan put by a
//    fellow member pulls harder (minds.js react); a plot of enough members becomes a faction (both ways, Uri)
//  - events: forming, a new leader and fading go in the ledger, so the village hears of them (and the setting, at kindBar)
// PLACEHOLDER: every number, and the prompt wordings.
import { mindOf, standingOf, remember, nudge, spreadEvent } from './minds.js';
import { record } from './ledger.js';
import { chargeOf, familyOf } from './memes.js';
import { appealFor } from './appeal.js';
import { complyChance } from './authority.js';

export const FACTION = {
  on: true,
  min: 4,            // firm holders of one belief for a faction to form
  maxShare: 0.8,     // ...short of this share of adults (above it it's what everyone says: sim.communalShare)
  charge: 0.7,       // a belief this charged or more (memes.js, 0..1: its rank among known memes) can gather a faction; a mild one can't
  conviction: 0.5,   // holding the core this firmly is being of it
  fit: -0.2,         // a temperament this much against the core (appeal.js, -1..1) doesn't join of their own accord
  creedShare: 0.6,   // what this share of members hold as their main view is taken as true among them...
  creedMax: 3,       // ...up to this many (the core first)
  creedCharge: 0.5,  // ...and only what is this charged (a shared "the well water is cold" is no faction's creed)
  plotAt: 3,         // a plot with this many members is a faction too
  leadSize: 5,       // from this many members a faction needs a leader...
  leadAt: 2,         // ...scoring this or more (about two recent tellings of its memes, or leading one of its plots); without one it doesn't grow or raise plots
  leadPlot: 2,       // leading a live plot toward its aims counts as this many tellings
  leadKeep: 1,       // a challenger must beat the leader by this much to take over
  saidHalf: 2,       // days for a telling to count half
  hold: 0.3,         // each look, members hear the creed from their own at this strength (whisper): what the group says, said back
  raise: 0.2,        // the leader's nudge toward the core's aim is this much stronger
  fellow: 0.5,       // a plan put by a fellow member pulls × (1 + fellow)
  fear: 0.5,         // one made to join at bladepoint stays while the threat's sum (authority.js complyChance) is at least this
  max: 8,            // live factions at once (the most held cores first)
};

const lensOf = sim => sim.models.find(m => m.def.id === sim.lens) || sim.models[0];
const first = a => a.name.split(' ')[0];
const adults = sim => sim.agents.filter(a => !a.gone && a.role !== 'child');
const live = sim => (sim.factions || []).filter(f => f.status !== 'faded');
export const factionsOf = (sim, id) => live(sim).filter(f => f.members[id]);
export const leaderOf = f => f.leader;
export const fellows = (sim, a, b) => live(sim).some(f => f.members[a] && f.members[b]);
// a faction's name follows its leader (variable, as the faction is): "Wulfric's people"; with none, what they hold
export const factionName = (sim, f) => f.leader != null ? `${first(sim.agents[f.leader])}'s people` : `those who hold that ${labelOf(sim, f.core)}`;
// a claim as part of a sentence: "that the miller cheats" (a name keeps its capital)
const labelOf = (sim, id) => (sim.baseClaims.get(id)?.label || '').replace(/\.$/, '').replace(/^(The|A|An|There|It|Some|Someone|Everyone|No one)\b/, w => w.toLowerCase());

// how firmly a villager holds a claim's meme family as their main view (0 if it isn't their main view)
function holds(sim, cat, id, claim) {
  const c = sim.baseClaims.get(claim); if (!c) return 0;
  const v = lensOf(sim).inst.view(id, c.topic);
  return v.dominant != null && (v.dominant === claim || familyOf(cat, v.dominant) === claim) ? v.conviction || 0 : 0;
}
const suits = (sim, id, claim) => appealFor(sim.baseClaims.get(claim)?.appeal, sim.dispositions[id] || {}) >= FACTION.fit;
// who talks a meme up: each telling of a meme family, fading (births.js, at every claim said in a talk)
export function noteSaid(sim, cat, by, claim) {
  const fam = familyOf(cat, claim), m = ((sim.said ||= {})[by] ||= {}), x = m[fam];
  m[fam] = { n: (x ? x.n * 0.5 ** ((sim.t - x.t) / (FACTION.saidHalf * 1440)) : 0) + 1, t: sim.t };
}
const saidOf = (sim, id, fam) => { const x = sim.said?.[id]?.[fam]; return x ? x.n * 0.5 ** ((sim.t - x.t) / (FACTION.saidHalf * 1440)) : 0; };
// the plots a member leads toward the faction's aims: its own plot, or one born of a creed meme
const plotsLed = (sim, f, id) => (sim.plots || []).filter(p => p.status !== 'over' && !p.vs && p.members[id]?.part === 'started it' && (p.id === f.plot || f.creed.includes(p.from))).length;
function leadScore(sim, cat, f, id) {
  return f.creed.reduce((s, c) => s + saidOf(sim, id, c), 0) + FACTION.leadPlot * plotsLed(sim, f, id);
}
function found(sim, cat, core, ids, extra = {}) {
  const f = { id: `f${(sim.factions ||= []).length + 1}`, core, creed: [core], members: {}, leader: null, t: sim.t, status: 'forming', ...extra };
  for (const id of ids) f.members[id] = { t: sim.t, how: extra.plot ? 'from the plot' : 'holds it' };
  sim.factions.push(f);
  return f;
}
function event(sim, cat, f, kind, text, by) {
  const e = record(sim, { kind: 'faction', level: 'goal', text, who: Object.keys(f.members).map(Number),
    known: Object.fromEntries(Object.keys(f.members).map(k => [k, 'with them'])), cause: { faction: f.id, what: kind } });
  spreadEvent(sim, cat, e, by, `What are ${factionName(sim, f)} after?`, f.core);
  return e;
}

// at every look (minds.js updateMinds): form, join, leave, lead, creed, raise plots. Returns log items
export function factionLook(sim, opts = {}) {
  if (!FACTION.on) return [];
  const cat = opts.cat || sim.cat, out = [], people = adults(sim);
  sim.factions ||= [];
  // from plots: a plot of plotAt or more is a faction (its lead leads it); the plot may end, the faction lives on
  for (const p of (sim.plots || []).filter(p => p.status !== 'over' && !p.vs && Object.keys(p.members).length >= FACTION.plotAt)) {
    if (sim.factions.some(f => f.plot === p.id)) continue;
    const core = (p.from && sim.baseClaims.get(p.from) && !sim.baseClaims.get(p.from).gone) ? p.from : p.q?.for;
    if (!core || live(sim).some(f => f.core === core)) continue;
    const lead = Number(Object.keys(p.members).find(k => p.members[k].part === 'started it') ?? Object.keys(p.members)[0]);
    const f = found(sim, cat, core, Object.keys(p.members).map(Number), { plot: p.id }); f.leader = lead;   // (leading its plot: leadPlot)
    out.push({ faction: f.id, formed: factionName(sim, f), n: Object.keys(f.members).length });
  }
  // from beliefs: a charged belief held firmly by min or more, short of everyone
  if (live(sim).length < FACTION.max) {
    const cands = [];
    for (const c of sim.baseClaims.byId.values()) {
      if (c.gone || c.doubt || c.dull || c.plan || familyOf(cat, c.id) !== c.id) continue;
      if (sim.topics.find(t => t.id === c.topic)?.communal === c.id || chargeOf(sim, c.id) < FACTION.charge) continue;
      if (sim.factions.some(f => f.core === c.id && f.status !== 'faded')) continue;
      const ids = people.filter(a => holds(sim, cat, a.id, c.id) >= FACTION.conviction && suits(sim, a.id, c.id)).map(a => a.id);
      if (ids.length >= FACTION.min && ids.length / people.length < FACTION.maxShare) cands.push([c, ids]);
    }
    for (const [c, ids] of cands.sort((x, y) => y[1].length - x[1].length).slice(0, FACTION.max - live(sim).length)) {
      const f = found(sim, cat, c.id, ids);
      out.push({ faction: f.id, formed: factionName(sim, f), n: ids.length });
    }
  }
  for (const f of live(sim)) {
    const was = f.status;
    // leave: gone, or no longer holding the core (unless still under coercion)
    for (const k of Object.keys(f.members).map(Number)) {
      const m = f.members[k], a = sim.agents[k];
      const held = holds(sim, cat, k, f.core) >= FACTION.conviction;
      if (m.how === 'made to' && held) m.how = 'came to hold it';   // (forced in, and came round)
      const forced = m.how === 'made to' && !sim.agents[m.by]?.gone && complyChance(sim, m.by, k) >= FACTION.fear;   // (held by fear alone, no timer)
      const inPlot = f.plot && sim.plots?.find(p => p.id === f.plot && p.status !== 'over')?.members[k];
      if (a.gone || (!held && !forced && !inPlot)) { delete f.members[k]; out.push({ faction: f.id, who: k, left: true }); if (f.leader === k) f.leader = null; }
    }
    const ids = Object.keys(f.members).map(Number);
    if (ids.length < 2) {
      f.status = 'faded'; f.ended = sim.t;
      if (was !== 'forming') event(sim, cat, f, 'faded', `Those who held that ${labelOf(sim, f.core)} have drifted apart`, ids[0] ?? f.leader);
      out.push({ faction: f.id, faded: true }); continue;
    }
    // a leader: the best scorer if they clear the bar (a plot's lead keeps it while the plot runs)
    const best = ids.map(k => [k, leadScore(sim, cat, f, k)]).sort((x, y) => y[1] - x[1])[0];
    const cur = f.leader != null && f.members[f.leader] ? leadScore(sim, cat, f, f.leader) : -1;
    if (best[0] !== f.leader && best[1] >= FACTION.leadAt && best[1] > cur + FACTION.leadKeep) {
      const old = f.leader; f.leader = best[0];
      remember(sim, best[0], `Lately the others who hold that ${labelOf(sim, f.core)} look to you to lead them.`);
      if (was !== 'forming') event(sim, cat, f, 'leader', `${sim.agents[best[0]].name} now leads those who hold that ${labelOf(sim, f.core)}` + (old != null ? `, in ${first(sim.agents[old])}'s place` : ''), best[0]);
      out.push({ faction: f.id, who: best[0], leads: true });
    }   // (a leader keeps the lead until overtaken or gone: the bar is for taking it)
    const open = ids.length < FACTION.leadSize || f.leader != null;   // too big to go on without a leader: no growing, no plots
    // join: firm holders whose temperament it suits
    if (open) for (const a of people) {
      if (f.members[a.id] || holds(sim, cat, a.id, f.core) < FACTION.conviction || !suits(sim, a.id, f.core)) continue;
      f.members[a.id] = { t: sim.t, how: 'holds it' }; out.push({ faction: f.id, who: a.id, joined: true });
      remember(sim, a.id, `Lately you have found yourself among ${factionName(sim, f)}.`);
    }
    // the creed: the core, and what most of them hold besides (not what everyone says, not plans)
    const n = Object.keys(f.members).length, tally = new Map();
    for (const k of Object.keys(f.members).map(Number)) for (const t of sim.topics.filter(t => !t.open)) {
      const v = lensOf(sim).inst.view(k, t.id); if (!v.dominant) continue;
      const r = familyOf(cat, v.dominant), c = sim.baseClaims.get(r);
      if (!c || c.gone || c.plan || r === f.core || t.communal === r || chargeOf(sim, r) < FACTION.creedCharge) continue;
      tally.set(r, (tally.get(r) || 0) + 1);
    }
    f.creed = [f.core, ...[...tally].filter(([, x]) => x / n >= FACTION.creedShare).sort((x, y) => y[1] * chargeOf(sim, y[0]) - x[1] * chargeOf(sim, x[0])).slice(0, FACTION.creedMax - 1).map(([r]) => r)];
    // said back among their own
    for (const k of Object.keys(f.members).map(Number)) for (const c of f.creed) sim.whisper(k, c, FACTION.hold, 'among their own');
    // formed: an event once it has a leader or is plain to see (min members)
    if (was === 'forming' && n >= FACTION.min) {
      f.status = 'live';
      event(sim, cat, f, 'formed', f.leader != null ? `${sim.agents[f.leader].name} has gathered those who hold that ${labelOf(sim, f.core)}` : `${n} in Ashwick have come together, holding that ${labelOf(sim, f.core)}`, f.leader ?? ids[0]);
    }
    // a faction raises plots: its leader, with no goal of their own, is nudged toward what its core would have done
    const aim = sim.threadGoals?.[f.core];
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

// what a villager's factions add to their prompt (minds.js mindText): theirs, and others they know of
export function factionText(sim, a) {
  if (!FACTION.on) return '';
  const out = [];
  for (const f of factionsOf(sim, a.id)) {
    const n = Object.keys(f.members).length, m = f.members[a.id];
    const lead = f.leader === a.id ? ' You lead them.' : f.leader != null ? ` ${sim.agents[f.leader].name} leads them.` : '';
    if (m.how === 'made to' && holds(sim, sim.cat, a.id, f.core) < FACTION.conviction)
      out.push(`You were made to side with ${factionName(sim, f)} at bladepoint; you go along with them, for now.`);
    else out.push(`You are one of ${n} who hold that ${labelOf(sim, f.core)}.${lead} Among you it is taken as true that: ${f.creed.map(c => labelOf(sim, c)).join('; ')}.`);
  }
  // other factions they've heard of (their founding is in what they know)
  const heard = live(sim).filter(f => !f.members[a.id] && (sim.ledger || []).some(e => e.kind === 'faction' && e.cause?.faction === f.id && e.known[a.id]));
  if (heard.length) out.push(`You know that in Ashwick ${heard.slice(0, 2).map(f => `${factionName(sim, f)} hold that ${labelOf(sim, f.core)}`).join(', and ')}.`);
  return out.join(' ');
}

// for the player and the log: each live faction in a line
export const factionsShown = sim => live(sim).filter(f => f.status === 'live').map(f => ({ id: f.id, name: factionName(sim, f), core: labelOf(sim, f.core),
  creed: f.creed.slice(1).map(c => labelOf(sim, c)), leader: f.leader != null ? sim.agents[f.leader].name : null, members: Object.keys(f.members).map(k => sim.agents[k].name),
  forced: Object.values(f.members).filter(m => m.how === 'made to').length, plot: f.plot || null }));
