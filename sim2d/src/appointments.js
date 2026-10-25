// Appointments (Uri, 24 Oct: "fix appointments": villagers wouldn't meet him somewhere). Nothing here decides who meets whom or
// whether anyone keeps their word:
//  - agreed: when a talk sets a place and a time to meet, read from the talk itself (both sides' words, one 3B call, only on a
//    talk where someone said a plan or the stranger took part), the villagers in it remember it;
//  - kept or not: when the hour nears, each villager in it is asked, in character, whether they go (minds.js decide: their
//    temperament, memory and mood); one who goes is sent there by their day (village.js a.meet), as home at night;
//  - met: a talk between the two there is always voiced (births.js voiceOdds); one who waited and wasn't met remembers who didn't
//    come.
// All numbers PLACEHOLDER (tests: tests/minds/appointments.mjs).
import { generate } from './llm.js';
import { MIND, remember, decide, when } from './minds.js';
import { MIN_PER_DAY } from './village.js';

export const APPT = {
  on: true,
  ask: 60,       // game minutes before the hour that they decide whether to go
  early: 20,     // they set off this many minutes before it
  wait: 90,      // and wait this long after it
  near: 4,       // tiles from the place that count as there (the stranger, or one outside the building)
  decider: null, // (tests: a stand-in for the model's answer, given the villager and the question, giving yes or no and why)
};
// the places a meeting can be set at, as said, and the hours a time of day means
// (Uri's play, 24 Oct: "meet ye at the east of town right away" fit none of them) the ends of the road, the fields and "here" too;
// a time can be from now ("right now", "soon") as well as an hour of the day
const PLACES = { 'the alehouse': 'tavern', 'the chapel': 'chapel', 'the smithy': 'smithy', 'the hall': 'manor', 'the well': 'well', 'my house': 'mine', 'your house': 'yours',
  'the east end of the road': 'east', 'the west end of the road': 'west', 'the fields': 'fields', 'here, where they stand': 'here' };
const TIMES = { 'at dawn': 6, 'this morning': 9, 'midday': 12, 'this afternoon': 15, 'this evening': 18, 'at dusk': 18, 'tonight': 20,
  'tomorrow at dawn': 24 + 6, 'tomorrow morning': 24 + 9, 'tomorrow at midday': 24 + 12, 'tomorrow afternoon': 24 + 15, 'tomorrow evening': 24 + 18, 'tomorrow night': 24 + 20 };
const FROM_NOW = { 'right now': 10, 'soon': 45, 'within the hour': 60 };   // game minutes from when they agreed
const MEET = { type: 'object', properties: { agreed: { type: 'boolean' }, place: { type: 'string', enum: [...Object.keys(PLACES), 'none'] },
  time: { type: 'string', enum: [...Object.keys(FROM_NOW), ...Object.keys(TIMES), 'none'] } }, required: ['agreed', 'place', 'time'] };
const first = a => a.name.split(' ')[0];
const nameOf = (sim, id) => id === 'player' ? 'the stranger in the blue cloak' : sim.agents[id].name;

// the talk just voiced (births.js rec): did the two agree to meet at a place and a time? Asked of the talk when someone in it said
// a plan, or the stranger took part
export async function readMeeting(sim, rec, opts = {}) {
  if (!APPT.on || !MIND.on || !rec.dialogue) return null;
  const you = rec.a === 'player' || rec.b === 'player';
  if (!you && !(rec.minds || []).some(x => x.said || x.goal || x.side)) return null;
  const A = rec.a === 'player' ? 'The stranger' : first(sim.agents[rec.a]), B = rec.b === 'player' ? 'The stranger' : first(sim.agents[rec.b]);
  const r = await generate([{ role: 'user', content: `A talk in a medieval village:\n${rec.dialogue}\n\n` +
    `agreed: did ${A} and ${B} both agree, in these words, to meet each other again at a set place and time? (A vague "see you around" is no.)\n` +
    `place: where they will meet, as said ("my house" and "your house" as the one who proposed it said them); else "none".\n` +
    `time: when, as said; else "none".` }], { format: MEET, temperature: 0, seed: opts.seed, urgent: you });
  if (!r?.agreed || r.place === 'none' || r.time === 'none') return null;
  return agree(sim, rec, r.place, r.time);
}
// the place, as somewhere to go: a building (its door) or a tile (the well)
function placeOf(sim, said, proposer, other) {
  const k = PLACES[said], A = sim.agents;
  if (k === 'well') return { tile: sim.map.well, label: 'the well' };
  const tileAt = (x, y) => Math.round(y) * sim.map.W + Math.round(x);
  if (k === 'east' || k === 'west') { const road = [...sim.map.tiles].map((c, i) => c === '=' ? i : -1).filter(i => i >= 0);
    if (!road.length) return null; const pick = road.reduce((b, i) => (k === 'east' ? i % sim.map.W > b % sim.map.W : i % sim.map.W < b % sim.map.W) ? i : b);
    return { tile: pick, label: `the ${k} end of the road` }; }
  if (k === 'fields') { const f = sim.map.fieldTiles; if (!f?.length) return null; return { tile: f[f.length >> 1], label: 'the fields' }; }
  if (k === 'here') { const at = proposer === 'player' ? sim.playerAt?.() : A[proposer]; if (!at) return null; return { tile: tileAt(at.x, at.y), label: 'the spot where they agreed it' }; }
  if (k === 'mine' || k === 'yours') { const who = k === 'mine' ? proposer : other, h = who !== 'player' && A[who]?.home;
    return h ? { building: h, label: `${first(A[who])}'s house` } : null; }
  const b = sim.map.buildings.find(x => x.kind === k);
  return b ? { building: b, label: said } : null;
}
export function agree(sim, rec, place, time) {
  // (the one who proposed it: whoever spoke first in the talk, for "my house")
  const p = placeOf(sim, place, rec.a, rec.b); if (!p) return null;
  const day = Math.floor(sim.t / MIN_PER_DAY) * MIN_PER_DAY;
  let at = time in FROM_NOW ? sim.t + FROM_NOW[time] : day + TIMES[time] * 60; if (at <= sim.t) at += MIN_PER_DAY;   // (an hour already past today: tomorrow)
  const ap = { id: `ap${(sim.appointments ||= []).length + 1}`, who: [rec.a, rec.b], place: p, at, made: sim.t, topic: rec.topic, status: 'agreed', going: {} };
  sim.appointments.push(ap);
  for (const [x, y] of [[rec.a, rec.b], [rec.b, rec.a]]) if (x !== 'player')
    remember(sim, x, `On ${when(sim.t)} you agreed to meet ${nameOf(sim, y)} at ${p.label}, ${when(at)} at ${String(Math.floor(at % MIN_PER_DAY / 60)).padStart(2, '0')}:00.`);
  return ap;
}
const due = (ap, t) => ap.status === 'agreed' && t >= ap.at - APPT.ask;
// are x and y meeting now, by appointment? (a talk between them there is always voiced: births.js voiceOdds)
export const meetingNow = (sim, x, y) => (sim.appointments || []).find(ap => ap.status === 'on' && ap.who.includes(x) && ap.who.includes(y) && sim.t >= ap.at - APPT.early);
const thereNow = (sim, id, p) => {
  if (id === 'player') { const y = sim.playerAt?.(); if (!y) return false; const d = p.building ? p.building.door : p.tile;
    return Math.hypot(y.x - d % sim.map.W, y.y - ((d / sim.map.W) | 0)) <= APPT.near; }
  const a = sim.agents[id]; if (!a || a.gone) return false;
  if (p.building && a.inside === p.building) return true;
  const d = p.building ? p.building.door : p.tile; return Math.hypot(a.x - d % sim.map.W, a.y - ((d / sim.map.W) | 0)) <= APPT.near;
};
// every few game minutes, from the loop (the lab's frame, births-headless): those whose hour nears decide whether to go; those
// who go are sent; when the waiting is over, one who was there and wasn't met remembers who didn't come
export async function appointmentLook(sim, opts = {}) {
  if (!APPT.on || !sim.appointments?.length) return [];
  const out = [];
  for (const ap of sim.appointments) {
    if (due(ap, sim.t)) {
      ap.status = 'on';
      for (const [x, y] of [[ap.who[0], ap.who[1]], [ap.who[1], ap.who[0]]]) {
        if (x === 'player' || sim.agents[x]?.gone) continue;
        const a = sim.agents[x];
        const d = await (APPT.decider || decide)(sim, a, `You agreed to meet ${nameOf(sim, y)} at ${ap.place.label} at ${String(Math.floor(ap.at % MIN_PER_DAY / 60)).padStart(2, '0')}:00, within the hour. Will you go?`, opts);
        ap.going[x] = d.yes;
        if (d.yes) a.meet = { ...(ap.place.building ? { building: ap.place.building } : { tile: ap.place.tile }), from: ap.at - APPT.early, until: ap.at + APPT.wait, ap: ap.id };
        else remember(sim, x, `On ${when(sim.t)} you chose not to go and meet ${nameOf(sim, y)} at ${ap.place.label}${d.why ? ` (${d.why})` : ''}.`);
        out.push({ ap: ap.id, who: x, goes: d.yes, why: d.why });
      }
    }
    if (ap.status === 'on') {
      for (const x of ap.who) if (thereNow(sim, x, ap.place)) (ap.came ||= {})[x] = true;
      if (sim.t >= ap.at + APPT.wait) {
        ap.status = 'over';
        for (const [x, y] of [[ap.who[0], ap.who[1]], [ap.who[1], ap.who[0]]]) {
          if (x === 'player' || !ap.came?.[x]) continue;
          if (!ap.came?.[y]) remember(sim, x, `On ${when(sim.t)} you waited at ${ap.place.label} for ${nameOf(sim, y)}, who never came.`);
          if (sim.agents[x]?.meet?.ap === ap.id) sim.agents[x].meet = null;
        }
        out.push({ ap: ap.id, over: true, came: Object.keys(ap.came || {}) });
      }
    }
  }
  return out;
}
