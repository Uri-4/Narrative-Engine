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
  // the player: a little above a newcomer, compounding (gain × (1 + compound × what you hold with them)), fading slower
  player: { start: 0.05, compound: 2, saw: 0.15, heard: 0.07, half: 5,
    lands: 3,         // what you say lands × (1 + lands × your influence with the listener)
    raise: 2 },       // a villager raises your matters × (1 + raise × your influence with them)
};
// the player's influence with a villager (their standing in that villager's eyes), and what it does to the channels a leader's has
export const influenceWith = (sim, v) => STAND.on ? standingIn(sim, 'player', v, null) : 0;
export const youLands = (sim, v) => STAND.on ? 1 + STAND.player.lands * influenceWith(sim, v) : 1;
export const youRaised = (sim, v) => STAND.on ? 1 + STAND.player.raise * influenceWith(sim, v) : 1;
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
// what this villager makes of L's deeds now, in the order they came to know them
function deeds(sim, v, L) {
  const P = L === 'player' ? STAND.player : STAND, comp = L === 'player' ? STAND.player.compound : 0;
  const got = [];
  for (const e of byDoer(sim, L)) {
    const k = e.known?.[v]; if (!k) continue;
    const g = SAW.has(k.how) ? P.saw : HEARD.has(k.how) ? P.heard : P.heard;
    got.push([k.t, g]);
  }
  got.sort((a, b) => a[0] - b[0]);
  let x = L === 'player' ? STAND.player.start : 0, t = got[0]?.[0] ?? sim.t;
  // (slower near the top: never past 1, so fading starts from where it is; the test's eight deeds in an afternoon ran it to 6)
  for (const [tk, g] of got) { x *= 0.5 ** ((tk - t) / 1440 / P.half); x += g * (1 + comp * x) * Math.max(0, 1 - x); t = tk; }
  const start = L === 'player' ? STAND.player.start : 0;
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
  const x = Math.min(1, deeds(sim, v, L) + following(sim, L, v, live) + Math.min(STAND.village, sim.influence?.[L] || 0) + heftOf(sim, L));
  C.set(key, x); return x;
}
