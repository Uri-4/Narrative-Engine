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
import { MIND, remember, decide, choose, when, DEEDS, deedDone } from './minds.js';
import { record, know } from './ledger.js';
import { MIN_PER_DAY } from './village.js';
import { CAL } from './calendar.js';

export const APPT = {
  on: true,
  wide: true,    // (12 Nov) the wider reader below: any building or house, a side of it, any day and hour. false: the first reader (11 places, 16 times)
  ask: 60,       // game minutes before the hour that they decide whether to go
  early: 20,     // they set off this many minutes before it
  wait: 90,      // and wait this long after it
  near: 4,       // tiles from the place that count as there (the stranger, or one outside the building)
  hear: 6,       // tiles: those this near when a gathering is called hear the call
  chooser: null, // (tests: a stand-in for the caller's own choice of where and when)
  caller: null,  // (tests: a stand-in for the model's reading of a "gather" step)
  trace: null,   // (tests: called with the wide reader's answer)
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
  if (APPT.wide) { const w = await generate([{ role: 'user', content: widePrompt(rec.dialogue, A, B) }], { format: wideFormat(sim), temperature: 0, seed: opts.seed, urgent: you });
    APPT.trace?.(w);   // (tests: the answer as given)
    if (!w?.agreed || w.place === 'none' || w.time === 'none') return null;
    // (12 Nov: asked with the rest, it cost the place its reading, 13 of 15 held-out meetings right down to 10) whether others are
    // called to it too is asked apart, and only of a talk that set a meeting
    const o = await generate([{ role: 'user', content: `A talk in a medieval village:\n${rec.dialogue}\n\n${A} and ${B} agreed to meet. ` +
      `who: who is to come? "only the two" unless one of them says, in these words, that more people are to come or be brought or told of it (everyone, the others, all who stand with us, the whole village); then "others too". A third person only named, or whose house it is, is not others coming.` }],
      { format: { type: 'object', properties: { who: { type: 'string', enum: ['only the two', 'others too'] } }, required: ['who'] }, temperature: 0, seed: opts.seed, urgent: you }).catch(() => null);
    return agreeWide(sim, rec, { ...w, others: o?.who === 'others too' }); }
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
  return book(sim, rec, p, at);
}
function book(sim, rec, p, at, open = false, about = '', news = true) {
  const ap = { id: `ap${(sim.appointments ||= []).length + 1}`, who: [rec.a, rec.b], place: p, at, made: sim.t, topic: rec.topic, status: 'agreed', going: {}, ...(open ? { open: true, about } : {}) };
  sim.appointments.push(ap);
  if (open) { for (const x of new Set([rec.a, rec.b])) if (x !== 'player') remember(sim, x, `On ${when(sim.t)} you called all who will come to gather at ${p.label}, ${when(at)} at ${String(Math.floor(at % MIN_PER_DAY / 60)).padStart(2, '0')}:00${about ? `, about ${about}` : ''}.`); }
  else for (const [x, y] of [[rec.a, rec.b], [rec.b, rec.a]]) if (x !== 'player')
    remember(sim, x, `On ${when(sim.t)} you agreed to meet ${nameOf(sim, y)} at ${p.label}, ${when(at)} at ${String(Math.floor(at % MIN_PER_DAY / 60)).padStart(2, '0')}:00.`);
  if (open) {   // the call is news: those who made it know, and those near enough to have heard
    const who = [...new Set([rec.a, rec.b])], there = who.filter(x => x !== 'player'), pos = who.map(x => x === 'player' ? sim.playerAt?.() : sim.agents[x]).filter(Boolean);
    const heard = sim.agents.filter(o => !o.gone && !there.includes(o.id) && !o.inside && pos.some(q => !q.inside && Math.hypot(o.x - q.x, o.y - q.y) <= APPT.hear)).map(o => o.id);
    ap.heard = heard;
    if (news) ap.news = record(sim, { kind: 'gathering', level: 'step', text: `${who.map(x => nameOf(sim, x)).join(' and ')} called all who will come to gather at ${p.label}, ${when(at)} at ${hhOf(at)}${about ? `, about ${about}` : ''}`,
      who: there, by: who.includes('player') ? ['player'] : null, known: { ...Object.fromEntries(heard.map(k => [k, 'heard it called'])), ...Object.fromEntries(there.map(k => [k, 'called it'])) } });
  }
  return ap;
}
// ── the wider reader (Uri, 12 Nov: "a coordinate system and a more complex time system"). The map is a grid of tiles and the clock
// runs in minutes, so a meeting can be anywhere and at any hour; what was narrow was the words the reader could give back. Here
// it gives the place in parts, as said: a landmark (a building, the well, the pond, a field, the road's ends, the crossroads, a
// house and whose), and a side of it if one was said (behind it, north of it); and the time in parts: a day (today, tomorrow, in
// some days, a weekday, Martinmas) and an hour of it (or a while from now). The code turns the parts into a tile and a minute.
// No coordinates in anyone's mouth: a villager says "behind the smithy", and the smithy's place on the map does the rest.
// All PLACEHOLDER (tests: tests/minds/meetread/, tests/minds/meetwide.mjs): the words offered, the hours they mean, how far a side is.
const KINDS = { 'the alehouse': 'tavern', 'the chapel': 'chapel', 'the smithy': 'smithy', 'the hall': 'manor' };
const SPOTS = ['the well', 'the pond', 'the north field', 'the south field', 'the fields', 'the crossroads', 'the east end of the road', 'the west end of the road', 'here, where they stand'];
const SIDES = { 'at it': null, 'inside it': null, 'in front of it': 'front', 'behind it': 'behind', 'north of it': [0, -1], 'south of it': [0, 1], 'east of it': [1, 0], 'west of it': [-1, 0] };
const SIDE_WORD = { 'in front of it': 'in front of', 'behind it': 'behind', 'north of it': 'north of', 'south of it': 'south of', 'east of it': 'east of', 'west of it': 'west of' };
const DAYS_FROM = { 'today': 0, 'tomorrow': 1, 'in two days': 2, 'in three days': 3, 'in a week': 7 };
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];   // (day 0 is a Monday: calendar.js)
const HOURS = { 'before dawn': 5, 'at dawn': 6, 'early in the morning': 7, 'in the morning': 9, 'at midday': 12, 'in the afternoon': 15, 'in the evening': 18, 'at dusk': 18,
  'tonight': 20, 'after dark': 20, 'late at night': 22, 'at midnight': 24, 'after mass': 10 };   // (mass: Sunday 8 to 10, village.js; "after mass" with no day named is Sunday's)
const SOON = { ...FROM_NOW, 'in two hours': 120, 'in three hours': 180 };
export const WIDE = { KINDS, SPOTS, SIDES, DAYS_FROM, WEEK, HOURS, SOON };
const namesOf = sim => [...new Set(sim.agents.filter(a => !a.gone && a.role !== 'child' && a.home).map(first))];
export const wideFormat = sim => ({ type: 'object', properties: { agreed: { type: 'boolean' },
  place: { type: 'string', enum: [...Object.keys(KINDS), ...SPOTS, 'a house', 'none'] },
  whose: { type: 'string', enum: [...namesOf(sim), 'none'] },   // (by name, not "mine" or "yours": either of them may have proposed it)
  side: { type: 'string', enum: Object.keys(SIDES) },
  day: { type: 'string', enum: [...Object.keys(DAYS_FROM), ...WEEK, 'Martinmas', 'none'] },
  time: { type: 'string', enum: [...Object.keys(SOON), ...Object.keys(HOURS), 'none'] } }, required: ['agreed', 'place', 'whose', 'side', 'day', 'time'] });
export const widePrompt = (dialogue, A, B) => `A talk in a medieval village:\n${dialogue}\n\n` +
  `agreed: did ${A} and ${B} both agree, in these words, to meet each other again at a set place and time? (A vague "see you around" is no.)\n` +
  `place: where they will meet, as said; "a house" if it is someone's house; else "none".\n` +
  `whose: if the place is a house, the name of the one who lives there (where one of them says "my house" or "your house", the name of the one meant); else "none".\n` +
  `side: if they said a side of the place (behind it, in front of it, inside it, north or south or east or west of it), that side; else "at it".\n` +
  `day: the day they will meet, as said; "none" if no day was named.\n` +
  `time: when in that day, as said: the part of the day (dawn, the morning, midday, the afternoon, the evening, dusk, tonight, after dark, midnight, after mass), or how soon if they said that (now, soon, in some hours); "none" only if no time at all was said.`;

// the passable tile nearest a point of the map
function openNear(sim, x, y) {
  const { W, H, passable } = sim.map; let best = -1, bd = Infinity;
  for (let j = 0; j < W * H; j++) { if (!passable(j)) continue; const d = Math.hypot(j % W - x, ((j / W) | 0) - y); if (d < bd) { bd = d; best = j; } }
  return best;
}
const boxOf = (sim, tiles) => { const W = sim.map.W, xs = tiles.map(i => i % W), ys = tiles.map(i => (i / W) | 0);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
const mid = bx => [(bx.x0 + bx.x1) / 2, (bx.y0 + bx.y1) / 2];
// a landmark and a side of it, as a place to go: { building | tile, label }
export function spotOf(sim, place, whose, side, proposer, other) {
  const A = sim.agents, M = sim.map, W = M.W, tilesOf = ch => [...M.tiles].map((c, i) => ch.includes(c) ? i : -1).filter(i => i >= 0);
  let b = null, tile = null, label = place;
  if (place in KINDS) b = M.buildings.find(x => x.kind === KINDS[place]);
  else if (place === 'a house') {
    const who = whose === 'mine' ? proposer : whose === 'yours' ? other : A.find(a => !a.gone && a.home && first(a) === whose)?.id;
    if (who == null || who === 'player' || !A[who]?.home) return null;
    b = A[who].home; label = `${first(A[who])}'s house`;
  } else if (place === 'the well') tile = M.well;
  else if (place === 'the pond') { const w = tilesOf('w'); if (!w.length) return null; tile = openNear(sim, ...mid(boxOf(sim, w))); }
  else if (place === 'the north field' || place === 'the south field' || place === 'the fields') {
    const f = tilesOf(place === 'the north field' ? 'f' : place === 'the south field' ? 'g' : 'fg'); if (!f.length) return null;
    tile = place === 'the fields' ? f[f.length >> 1] : openNear(sim, ...mid(boxOf(sim, f)));   // ("the fields": where the first reader put it)
  } else if (place === 'the east end of the road' || place === 'the west end of the road') {
    const road = tilesOf('='), east = place.includes('east'); if (!road.length) return null;
    tile = road.reduce((p, i) => (east ? i % W > p % W : i % W < p % W) ? i : p);
  } else if (place === 'the crossroads') {   // the road tile with road on all four sides, the nearest the middle of the map
    const road = new Set(tilesOf('=')), x = [...road].filter(i => [1, -1, W, -W].every(d => road.has(i + d)));
    if (!x.length) return null; tile = x.reduce((p, i) => Math.hypot(i % W - W / 2, ((i / W) | 0) - M.H / 2) < Math.hypot(p % W - W / 2, ((p / W) | 0) - M.H / 2) ? i : p);
  } else if (place === 'here, where they stand') {
    const at = proposer === 'player' ? sim.playerAt?.() : A[proposer]; if (!at) return null;
    tile = Math.round(at.y) * W + Math.round(at.x); label = 'the spot where they agreed it';
  } else return null;
  if (!b && tile == null) return null;
  const sd = SIDES[side] ?? null;
  if (!sd) return b ? { building: b, label } : { tile, label };
  const said = `${SIDE_WORD[side]} ${label}`;
  if (!b) {   // a side of a spot in the open: a little way off it
    if (!Array.isArray(sd)) return { tile, label };
    return { tile: openNear(sim, tile % W + sd[0] * 2, ((tile / W) | 0) + sd[1] * 2), label: said };
  }
  const bx = boxOf(sim, [...b.tiles, b.door]), [cx, cy] = mid(bx), dx = b.door % W, dy = (b.door / W) | 0;
  if (Array.isArray(sd)) return { tile: openNear(sim, cx + sd[0] * ((bx.x1 - bx.x0) / 2 + 1), cy + sd[1] * ((bx.y1 - bx.y0) / 2 + 1)), label: said };
  // front: out of the door; behind: past the wall across from it. (The door is in the top or bottom wall on this map, else a side wall)
  const out = dy >= bx.y1 ? [0, 1] : dy <= bx.y0 ? [0, -1] : dx >= bx.x1 ? [1, 0] : [-1, 0];
  if (sd === 'front') return { tile: openNear(sim, dx + out[0], dy + out[1]), label: said };
  return { tile: openNear(sim, out[0] ? (out[0] > 0 ? bx.x0 - 1 : bx.x1 + 1) : dx, out[1] ? (out[1] > 0 ? bx.y0 - 1 : bx.y1 + 1) : dy), label: said };
}
// a day and an hour of it, as said, as a minute of the clock; null if it names no time or one already past
export function minuteOf(sim, day, time) {
  const t = sim.t, d0 = Math.floor(t / MIN_PER_DAY);
  if (time in SOON) return t + SOON[time];
  const h = HOURS[time]; if (h == null) return null;
  const at = d => d * MIN_PER_DAY + h * 60, next = wd => { let d = d0 + ((wd - d0 % 7) + 7) % 7; if (at(d) <= t) d += 7; return d; };
  let d;
  if (WEEK.includes(day)) d = next(WEEK.indexOf(day));
  else if (day in DAYS_FROM) d = d0 + DAYS_FROM[day];
  else if (day === 'Martinmas') d = CAL.martinmas;
  else if (time === 'after mass') d = next(6);
  else { d = d0; if (at(d) <= t) d++; }   // no day named: the next time that hour comes
  return at(d) > t ? at(d) : null;
}
export function agreeWide(sim, rec, r) {
  if (!r || r.place === 'none' || r.time === 'none') return null;
  const p = spotOf(sim, r.place, r.whose, r.side, rec.a, rec.b), at = p && minuteOf(sim, r.day, r.time);
  return p && at != null ? book(sim, rec, p, at, !!r.others) : null;
}
// ── a gathering (Uri, 12 Nov: "add group gatherings"). A meeting that is open to others: it is called, by a talk that sets a place
// and an hour for many or by a villager's step (the deed "gather"), and the call is news on the ledger, known to those who made it
// and those who saw, passing on in talk as any news does. No list of who must come: when the hour nears, each who has come to
// know of it is asked, in character, whether they go (minds.js decide), and one who hears late is asked then. Those who go are
// there for its hours; talk between any two of them there is voiced; who came is news at its end. PLACEHOLDER numbers above (APPT).
export function callGathering(sim, callers, p, at, about = '', news = true) {   // news false: the caller records the call itself (the deed), and sets ap.news
  const rec = { a: callers[0], b: callers[1] ?? callers[0], topic: null }, ap = book(sim, rec, p, at, true, about, news);
  return ap;
}
const hhOf = at => `${String(Math.floor(at % MIN_PER_DAY / 60)).padStart(2, '0')}:00`;
export function registerGatherDeed() {
  Object.assign(DEEDS, {
    gather: { text: 'call a gathering of all who will come, naming a place in the village and an hour for it, about {about}', target: 'none', who: () => APPT.on,
      async begin(sim, id, st) {
        const X = sim.agents[id].name, said = `${first(sim.agents[id])}: ${st.text}${st.about ? ` (${st.about})` : ''}`;
        // (12 Nov, run goods-s5: both gatherings villagers called came to nothing, "named no place or hour": one was "at the ash
        // farm", a household's own name for its house, and neither said when) a house by its household's name is that house; and
        // what the step's words leave unsaid, the where or the when, is the caller's to say: they are asked, in character
        const farm = () => { const t = `${st.text} ${st.about || ''}`.toLowerCase(), h = sim.agents.find(o => !o.gone && o.home && / of (the .+)$/.test(o.name) && t.includes(o.name.match(/ of (the .+)$/)[1].toLowerCase()));
          return h ? { building: h.home, label: `the ${h.name.match(/ of the (.+)$/)[1]}` } : null; };
        const WHERE = [...Object.keys(KINDS), 'the well', 'the crossroads', 'the fields'], WHEN = ['within the hour', 'at midday', 'in the afternoon', 'at dusk', 'after dark', 'at dawn'];
        const done = async r => {
          let p = r && r.place !== 'none' ? spotOf(sim, r.place, r.whose, r.side, id, id) : null; p ||= farm();
          let at = r && r.time !== 'none' ? minuteOf(sim, r.day, r.time) : null;
          const ask = APPT.chooser || choose, why = st.about ? `, about ${st.about}` : '';
          if (!p) p = spotOf(sim, (await ask(sim, sim.agents[id], `You mean to call all who will come to gather${why}. Where in the village do you call them to?`, WHERE, { seed: sim.seed })).choice, 'none', 'at it', id, id);
          if (at == null) at = minuteOf(sim, 'none', (await ask(sim, sim.agents[id], `You mean to call all who will come to gather at ${p?.label}${why}. When? (The next time that hour comes.)`, WHEN, { seed: sim.seed })).choice);
          if (!p || at == null) return deedDone(sim, id, { text: `${X} meant to call a gathering but named no place or hour for it`, did: [id], result: 'not called' });
          const ap = callGathering(sim, [id], p, at, st.about || '', false);   // (the deed is the news of it: one record, not two)
          ap.news = deedDone(sim, id, { text: `${X} called all who will come to gather at ${p.label}, ${when(at)} at ${hhOf(at)}${st.about ? `, about ${st.about}` : ''}`, did: [id], saw: ap.heard || [], result: 'called' }); };
        if (APPT.caller) return done(APPT.caller(sim, id, st));   // (tests: a stand-in for the model's reading of the step)
        return generate([{ role: 'user', content: `What a villager means to do:\n${said}\n\n` +
          `place: where they call people to gather, as said; "a house" if it is someone's house; else "none".\nwhose: if a house, the name of the one who lives there; else "none".\n` +
          `side: a side of the place if one was said; else "at it".\nday: the day, as said; "none" if no day was named.\ntime: when in that day, or how soon, as said; "none" if no time was said.\nagreed: true.\nothers: true.` }],
          { format: wideFormat(sim), temperature: 0, seed: sim.seed }).then(done, () => done(null));
      } },
  });
}
const due = (ap, t) => ap.status === 'agreed' && t >= ap.at - APPT.ask;
// are x and y meeting now, by appointment? (a talk between them there is always voiced: births.js voiceOdds)
export const meetingNow = (sim, x, y) => (sim.appointments || []).find(ap => ap.status === 'on' && sim.t >= ap.at - APPT.early && (ap.open ? ap.came?.[x] && ap.came?.[y] : ap.who.includes(x) && ap.who.includes(y)));
const thereNow = (sim, id, p) => {
  if (id === 'player') { const y = sim.playerAt?.(); if (!y) return false; const d = p.building ? p.building.door : p.tile;
    return Math.hypot(y.x - d % sim.map.W, y.y - ((d / sim.map.W) | 0)) <= APPT.near; }
  const a = sim.agents[id]; if (!a || a.gone) return false;
  if (p.building && a.inside === p.building) return true;
  const d = p.building ? p.building.door : p.tile; return Math.hypot(a.x - d % sim.map.W, a.y - ((d / sim.map.W) | 0)) <= APPT.near;
};
async function gatheringLook(sim, ap, opts) {
  const out = [], hour = hhOf(ap.at), callers = ap.who.filter((x, i) => ap.who.indexOf(x) === i);
  if (ap.status === 'agreed' && sim.t >= ap.at - APPT.ask) ap.status = 'on';
  if (ap.status !== 'on') return out;
  // each who knows of the call and hasn't chosen yet: asked now (one who hears of it late, when they hear)
  for (const k of Object.keys(ap.news?.known || {}).map(Number)) {
    const a = sim.agents[k]; if (!a || a.gone || a.role === 'child' || k in ap.going || sim.t >= ap.at + APPT.wait) continue;
    const mine = callers.includes(k);
    const d = await (APPT.decider || decide)(sim, a, mine ? `You called all who will come to gather at ${ap.place.label} at ${hour}${ap.about ? `, about ${ap.about}` : ''}. The hour is near. Will you go?`
      : `Word is that ${callers.map(x => nameOf(sim, x)).join(' and ')} called all who will come to gather at ${ap.place.label} at ${hour}${ap.about ? `, about ${ap.about}` : ''}. The hour is near. Will you go?`, opts);
    ap.going[k] = d.yes;
    if (d.yes) a.meet = { ...(ap.place.building ? { building: ap.place.building } : { tile: ap.place.tile }), from: Math.min(sim.t, ap.at - APPT.early), until: ap.at + APPT.wait, ap: ap.id };
    else remember(sim, k, `On ${when(sim.t)} you chose not to go to the gathering at ${ap.place.label}${d.why ? ` (${d.why})` : ''}.`);
    out.push({ ap: ap.id, who: k, goes: d.yes, why: d.why });
  }
  for (const k of [...Object.keys(ap.going).filter(k => ap.going[k]).map(Number), ...(ap.who.includes('player') ? ['player'] : [])]) if (thereNow(sim, k, ap.place)) (ap.came ||= {})[k] = true;
  if (sim.t >= ap.at + APPT.wait) {
    ap.status = 'over';
    const came = Object.keys(ap.came || {}), names = came.map(k => nameOf(sim, k === 'player' ? k : +k));
    for (const k of came) { if (k === 'player') continue; if (sim.agents[k]?.meet?.ap === ap.id) sim.agents[k].meet = null;
      remember(sim, +k, `On ${when(sim.t)} you were at the gathering at ${ap.place.label}: ${names.length > 1 ? `${names.length} came` : 'no one else came'}.`); }
    if (came.length) record(sim, { kind: 'gathering', level: 'step', text: `${names.length} came to the gathering at ${ap.place.label}${ap.about ? ` about ${ap.about}` : ''}: ${names.join(', ')}`,
      who: came.filter(k => k !== 'player').map(Number), known: Object.fromEntries(came.filter(k => k !== 'player').map(k => [k, 'was there'])) });
    out.push({ ap: ap.id, over: true, came });
  }
  return out;
}
// every few game minutes, from the loop (the lab's frame, births-headless): those whose hour nears decide whether to go; those
// who go are sent; when the waiting is over, one who was there and wasn't met remembers who didn't come
export async function appointmentLook(sim, opts = {}) {
  if (!APPT.on || !sim.appointments?.length) return [];
  const out = [];
  for (const ap of sim.appointments) {
    if (ap.open) { out.push(...await gatheringLook(sim, ap, opts)); continue; }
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
