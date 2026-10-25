// Standing in someone's eyes (Uri, 25 Oct, approved: "weights are relational, held per viewer or per pair, never one flat
// number"). How much a villager makes of a leader is what they have seen or heard of the leader's deeds, and of the following
// they know the leader has. Both fade with time, neither falls off a cliff. The lord's heft rides on top as his starting boost.
// The player stands in the same store with a steeper curve (STAND.player): every deed adds more the more you already hold with that
// villager. All numbers PLACEHOLDER.
import { heftOf } from './lord.js';

export const STAND = {
  on: true,
  saw: 0.15,          // a deed of theirs this villager saw (or was at)
  heard: 0.07,        // ...or heard of
  half: 3,            // days for what a deed adds to fade by half
  followHalf: 2,      // days for a following, once no longer seen, to fade by half
  aware: 0.6,         // a following counts this much for one who has only heard of its question (members: in full)
  village: 0.3,       // the most the village taking up their belief adds (sim.influence: a communal belief begun)
  // (Uri, 25 Oct: "snowball without runaway, or slowly wither; different deeds differently; negative deeds negatively") each deed as
  // this viewer takes it: a big one (level 'goal') in full, a step half; for the doer unless it harms, and a harm against the doer the
  // more it touches them (they, their kin, one they're fond of) and the more moral they are, for the doer in a hard eye with no tie
  // to it (as strength). What they hold builds on itself (compound), slower near the top, down to ill repute at -1
  compound: 1.5,      // a villager leader's: gain × (1 + compound × what they already hold), when it's good (over 1 to beat the slowing near the top:
                      // each deed adds more than the last until about a third, then less)
  step: 0.5,          // a small deed counts this much of a big one
  hard: 1.2,          // how far a moral nature turns a harm against the doer (and a hard one for): (0.5 − good) × hard
  floor: 0.2,         // the least what an ill-reputed one says lands, of a stranger's
  // (Uri, 25 Oct: "harmful deed model call for now, flag") FLAGGED for review: how a harm leaves each one who knows of it toward its
  // doer is asked of them, in character (their temperament and moral nature, their ties to those it was done to, as plain facts),
  // once, at the minds look (judgeHarms; 40 a look), not worked out by the formula below; until asked it counts for nothing with them.
  // inCharacter false: the formula (closeness to the harmed × moral nature)
  inCharacter: true, harmMax: 40,   // (ASK-AT-THRESHOLD, flagged by Uri: asked on coming to know of a harm, harmMax a look)
  // the player: a little above a newcomer, compounding (gain × (1 + compound × what you hold with them)), fading slower
  player: { start: 0.05, compound: 2.5,   // (more than more until about 0.6)
    saw: 0.15, heard: 0.07, half: 5,
    // (Uri, 25 Oct: "talk builds influence, in context and relation") each of your lines as they took it (chat.js takeOffence, read in
    // the talk and in their character), × (0.5 + how well they know you)
    take: { pleased: 0.06, fine: 0.015, annoyed: -0.03, angry: -0.08, furious: -0.15 },
    lands: 3,         // what you say lands × (1 + lands × your influence with the listener)
    raise: 2 },       // a villager raises your matters × (1 + raise × your influence with them)
};
// the player's influence with a villager (their standing in that villager's eyes), and what it does to the channels a leader's has
export const influenceWith = (sim, v) => STAND.on ? standingIn(sim, 'player', v, null) : 0;
export const youLands = (sim, v) => STAND.on ? Math.max(STAND.floor, 1 + STAND.player.lands * influenceWith(sim, v)) : 1;
export const youRaised = (sim, v) => STAND.on ? Math.max(STAND.floor, 1 + STAND.player.raise * influenceWith(sim, v)) : 1;
const SAW = new Set(['saw it', 'was there', 'at the burial', 'at the wedding', 'did it']), HEARD = new Set(['heard', 'was told']);
// who did a deed: the entry's doers if it names them (by), else those marked "did it", and the one whose goal it served
export function doersOf(e) {
  if (e.by) return e.by;
  const out = Object.entries(e.known || {}).filter(([, k]) => k.how === 'did it').map(([id]) => isNaN(+id) ? id : +id);
  if (e.cause?.by != null && !out.includes(e.cause.by)) out.push(e.cause.by);
  return out;
}
// the ledger's deeds by who did them, brought up to date as entries come (who did a deed is set when it's recorded)
function byDoer(sim, L) {
  const I = sim._deedIdx && sim._deedIdx.ledger === sim.ledger && sim._deedIdx.n <= (sim.ledger?.length || 0) ? sim._deedIdx : (sim._deedIdx = { ledger: sim.ledger, n: 0, m: new Map() });
  for (const e of (sim.ledger || []).slice(I.n)) for (const d of doersOf(e)) { if (!I.m.has(d)) I.m.set(d, []); I.m.get(d).push(e); }
  I.n = sim.ledger?.length || 0;
  return I.m.get(L) || [];
}
// how this viewer takes a deed, -1..1 (1: in the doer's favour)
const harmful = (e, doers) => e.harm || (e.kind === 'death' && doers.length);
const TAKE = { 'much better': 1, better: 0.5, 'no different': 0, worse: -0.5, 'much worse': -1 };
function judge(sim, v, e, doers) {
  if (!harmful(e, doers)) return 1;
  if (STAND.inCharacter) { const r = sim.harmTake?.[v]?.[e.id]; if (r == null) { (sim.harmAsk ||= new Map()).set(`${v}|${e.id}`, [v, e.id]); return 0; } return TAKE[r] ?? 0; }
  const V = sim.agents[v], d = sim.dispositions?.[v] || {};
  const tie = Math.max(0, ...(e.who || []).filter(w => !doers.includes(w)).map(w => w === v || (V?.family && sim.agents[w]?.family === V.family) ? 1 : Math.min(1, sim.fond?.[v]?.[w] || 0)));
  return Math.max(-1, Math.min(1, (0.5 - (d.good ?? 0.5)) * STAND.hard - tie));
}
// (STAND.inCharacter) ask those who've come to know of a harm how it leaves them toward its doer, each in character, a batch a look
export async function judgeHarms(sim, generate, describe, model) {
  if (!STAND.on || !STAND.inCharacter || !sim.harmAsk?.size) return 0;
  const todo = [...sim.harmAsk.values()].slice(0, STAND.harmMax); for (const [v, id] of todo) sim.harmAsk.delete(`${v}|${id}`);
  const ONE = { type: 'object', properties: { toward: { type: 'string', enum: Object.keys(TAKE) } }, required: ['toward'] };
  const got = await Promise.all(todo.map(([v, id]) => { const e = (sim.ledger || []).find(x => x.id === id), V = sim.agents[v]; if (!e || !V) return null;
    const did = doersOf(e), who = n => n === 'player' ? 'the stranger in the blue cloak' : sim.agents[n]?.name, me = V.name.split(' ')[0];
    const ties = (e.who || []).filter(w => !did.includes(w) && sim.agents[w]).map(w => w === v ? `It was done to ${me}.` : sim.agents[w].family && sim.agents[w].family === V.family ? `${sim.agents[w].name} is ${me}'s kin.` : (sim.fond?.[v]?.[w] || 0) >= 0.3 ? `${me} is fond of ${sim.agents[w].name}.` : '').filter(Boolean).join(' ');
    const k = e.known[v]?.how, how = /saw|there|burial|wedding/.test(k || '') ? 'saw it' : 'heard of it';
    return generate([{ role: 'user', content: `${V.name}, a villager of Ashwick. Temperament: ${describe(sim.dispositions[v] || {})}.\n${me} ${how}: ${e.text}.${ties ? ' ' + ties : ''}\n\n` +
      `toward: being who ${me} is, how does this leave ${me} toward ${did.map(who).filter(Boolean).join(' and ') || 'whoever did it'}?` }], { format: ONE, temperature: 0, model }); }));
  todo.forEach(([v, id], k) => { if (got[k]?.toward) ((sim.harmTake ||= {})[v] ||= {})[id] = got[k].toward; else sim.harmFails = (sim.harmFails || 0) + 1; });
  sim.harmCalls = (sim.harmCalls || 0) + todo.length; sim._standC = new Map();
  return todo.length;
}
// what this villager makes of L now, from L's deeds as they took them (and, for the player, their lines as they took them), in the
// order they came to know them: building on itself when good, slower near the top, down to -1, drifting back to where it began
function deeds(sim, v, L) {
  const P = L === 'player' ? STAND.player : STAND, comp = L === 'player' ? STAND.player.compound : STAND.compound, start = L === 'player' ? STAND.player.start : 0;
  const got = [];
  for (const e of byDoer(sim, L)) {
    const k = e.known?.[v]; if (!k) continue;
    const g = (SAW.has(k.how) ? P.saw : P.heard) * (e.level === 'goal' ? 1 : STAND.step) * judge(sim, v, e, doersOf(e));
    got.push([k.t, g]);
  }
  if (L === 'player') { const fam = sim.familiar?.[v] ?? 0; for (const x of sim.playerTakes?.[v] || []) got.push([x.t, (P.take[x.feels] ?? 0) * (0.5 + Math.min(1, fam))]); }
  got.sort((a, b) => a[0] - b[0]);
  let x = start, t = got[0]?.[0] ?? sim.t;
  // (slower near the top: never past 1, so fading starts from where it is; the test's eight deeds in an afternoon ran it to 6)
  for (const [tk, g] of got) { x = start + (x - start) * 0.5 ** ((tk - t) / 1440 / P.half); x += g > 0 ? g * (1 + comp * Math.max(0, x)) * Math.max(0, 1 - x) : g * Math.max(0, 1 + x); t = tk; }
  return start + (x - start) * 0.5 ** ((sim.t - t) / 1440 / P.half);
}
// the following they know L has: L's plan as its members, or those who have heard of its question, see it; remembered when out of
// sight, fading (the old standing fell to nothing the moment a goal dropped under 0.5)
function following(sim, L, v, live) {
  const mem = ((sim.follow ||= {})[v] ||= {});
  if (live) {
    const { g, plot } = live;
    const members = plot ? Object.keys(plot.members).length + (plot.player ? 1 : 0) : 1,   // (the player with them: minds.js youAnswer)
      days = (sim.t - (g.t ?? sim.t)) / 1440;
    const base = 0.3 * g.strength + 0.3 * Math.min(1, (members - 1) / 4) + 0.25 * Math.min(1, days / live.standingDays);
    const seen = plot?.members[v] ? 1 : live.aware(v) ? STAND.aware : 0;
    if (seen) { mem[L] = { x: base * seen, t: sim.t }; return base * seen; }
  }
  const m = mem[L]; return m ? m.x * 0.5 ** ((sim.t - m.t) / 1440 / STAND.followHalf) : 0;
}
// L's standing in v's eyes, 0..1 (v omitted or L itself: the village's, the mean over the grown folk)
export function standingIn(sim, L, v, live) {
  if (v == null || v === L) {
    const key = `${L}@${sim.t}`, C = (sim._standC ||= new Map());
    if (C.has(key)) return C.get(key);
    if (C.size > 5000) C.clear();
    const vs = sim.agents.filter(a => !a.gone && a.role !== 'child' && a.id !== L);
    const x = vs.length ? vs.reduce((s, a) => s + standingIn(sim, L, a.id, live), 0) / vs.length : 0;
    C.set(key, x); return x;
  }
  const key = `${L}>${v}@${sim.t}`, C = (sim._standC ||= new Map());
  if (C.has(key)) return C.get(key);
  const x = Math.max(-1, Math.min(1, deeds(sim, v, L) + following(sim, L, v, live) + Math.min(STAND.village, sim.influence?.[L] || 0) + heftOf(sim, L)));
  C.set(key, x); return x;
}
