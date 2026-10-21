// Sanity (Uri, 21 Oct, t6: "this would have been a perfect time for Wulfric to become deranged", after he killed Aelfwynn).
// Each villager's mind, 0..1, worn by shocks the ledger records: killing someone (the worst), seeing a killing or a death,
// kin killed, dead or driven out, being attacked, starving. Each shock is weighed by temperament: the anxious are hit harder,
// the steady less, and a killing weighs little on the cold-hearted (alignment good). It mends slowly, faster among kin and
// friends. Below a bar it is in their prompts, in plain words with what did it, and stronger as it falls; their mood darkens.
// What they do about it is theirs (the model's): nothing here sets an aim or an act. PLACEHOLDER numbers and words
import { mindOf } from './minds.js';
import { makeRng, hashSeed } from './rng.js';
export const SANITY = {
  on: true,
  shock: { kill: 0.5, sawKill: 0.2, sawDeath: 0.1, kinKilled: 0.35, kinDied: 0.25, kinDriven: 0.15, attacked: 0.15, starving: 0.03 },
  mend: 0.02,          // a day, at the least, for the middling; the steady mend faster, the anxious slower (Uri, 21 Oct)
  mendFond: 0.02,      // ...more a day, with kin or a friend about
  floor: 0.25,         // below this a mind doesn't mend on its own (Uri, 21 Oct: "a floor below which it doesn't mend")
  bars: [0.7, 0.5, 0.25],   // uneasy, troubled, coming apart (Uri, 22 Oct: mad is below the floor, 0.25)
  // (Uri, 21 Oct: "some people should just be naturally crazy") a baseline each: most are whole (1), a few were born
  // strange, somewhere in odd .. mad; a mind mends only back to its own baseline. The anxious likelier
  oddShare: 0.1, oddLow: 0.2, oddHigh: 0.65,
};
// their own baseline (a few, on their own dice; more likely among the anxious)
export function baselineOf(sim, id) {
  const a = sim.agents[id]; if (!a || a.role === 'child') return 1;
  const r = makeRng(hashSeed(sim.seed, 'sanity', id)), n = sim.dispositions[id]?.neuroticism ?? 0.5;
  return r.chance(SANITY.oddShare * (0.5 + n)) ? SANITY.oddLow + (SANITY.oddHigh - SANITY.oddLow) * r.next() : 1;
}
const stateOf = (sim, id) => ((sim.sanity ||= {})[id] ||= { v: baselineOf(sim, id), base: baselineOf(sim, id), causes: [] });
const first = a => a.name.split(' ')[0];
// how hard a shock lands on them: the anxious more, the steady less; a killing they did themselves by how much they care for others
function weight(sim, id, kind) {
  const d = sim.dispositions[id] || {}, nerves = 0.6 + 0.8 * (d.neuroticism ?? 0.5);
  return kind === 'kill' ? nerves * (0.3 + 1.0 * (d.good ?? 0.5)) : nerves;
}
function hit(sim, id, kind, cause) {
  const a = sim.agents[id]; if (!a || a.gone || a.role === 'child' || typeof id !== 'number') return;
  const s = stateOf(sim, id), x = SANITY.shock[kind] * weight(sim, id, kind);
  s.v = Math.max(0, s.v - x); s.causes.unshift({ t: sim.t, kind, text: cause, x }); s.causes = s.causes.slice(0, 3);
  // the mood darkens with it: fear, or for a killer, dread
  const m = mindOf(sim, id), kindOf = kind === 'kill' || kind === 'attacked' || kind === 'sawKill' ? 'afraid' : 'sad';
  if (x >= 0.1) m.mood = { kind: kindOf, strength: Math.min(1, (m.mood?.kind === kindOf ? m.mood.strength : 0) + x * 1.5), t: sim.t };
}
const byName = (sim, name) => sim.agents.find(a => a.name === name);
// from the ledger, as each entry is recorded (ledger.js record → sim.onRecord)
export function onRecord(sim, e) {
  if (!SANITY.on || !e) return;
  const kinOf = id => sim.agents.filter(o => o.id !== id && !o.gone && o.family === sim.agents[id]?.family).map(o => o.id);
  const saw = Object.entries(e.known || {}).filter(([, k]) => k.how === 'saw it' || k.how === 'was there').map(([i]) => +i);
  if (e.kind === 'death') {
    const [victim, killer] = e.who, V = sim.agents[victim], K = / killed by /.test(e.text) && sim.agents[killer];
    if (K && K.id !== victim && typeof K.id === 'number') {
      hit(sim, K.id, 'kill', `you killed ${V.name}`);
      for (const i of saw) if (i !== K.id) hit(sim, i, 'sawKill', `you saw ${first(K)} kill ${first(V)}`);
      for (const k of kinOf(victim)) if (k !== K.id) hit(sim, k, 'kinKilled', `${first(K)} killed your ${first(V)}`);
    } else {
      for (const i of saw) hit(sim, i, 'sawDeath', `you saw ${first(V)} die`);
      for (const k of kinOf(victim)) hit(sim, k, 'kinDied', `${V.name} died`);
    }
  } else if (e.kind === 'attack') {
    const [by, to] = e.who; if (sim.agents[to] && sim.agents[by]) hit(sim, to, 'attacked', `${first(sim.agents[by])} attacked you`);
  } else if (e.kind === 'drive_out' && e.level === 'goal') {
    const T = byName(sim, e.text.match(/drove (.+?) out of/)?.[1] || ''); if (T) for (const k of kinOf(T.id)) hit(sim, k, 'kinDriven', `${T.name} was driven out`);
  }
}
// once a day (sim.js): starving wears at them; time, kin and friends mend
export function sanityDay(sim) {
  if (!SANITY.on) return;
  for (const a of sim.agents) {
    if (a.gone || a.role === 'child') continue;
    if ((sim.food?.hunger?.[a.id] || 0) >= 0.4) hit(sim, a.id, 'starving', 'you began to starve');
    const s = stateOf(sim, a.id); if (s.v >= s.base) continue;   // (mends back to their own baseline, no further)
    if (s.v < SANITY.floor) continue;   // broken: it stays so
    const fond = Object.values(sim.fond?.[a.id] || {}).some(x => x > 0.3) || sim.agents.some(o => o !== a && !o.gone && o.family === a.family);
    const steady = 0.4 + 1.2 * (1 - (sim.dispositions[a.id]?.neuroticism ?? 0.5));   // 0.4 (the most anxious) .. 1.6 (the steadiest)
    s.v = Math.min(s.base, s.v + steady * (SANITY.mend + (fond ? SANITY.mendFond : 0)));
  }
}
// in their prompts: nothing while they're themselves; then, with what did it, stronger as it falls
export function sanityText(sim, a) {
  if (!SANITY.on || !a || a.role === 'child') return '';
  const s = stateOf(sim, a.id); if (s.v >= SANITY.bars[0]) return '';
  const [, mid, low] = SANITY.bars;
  // born so, nothing since: how they have always been
  if (!s.causes.length) return s.v >= mid ? 'You have always been a little odd: your thoughts wander where others\' don\'t, and you say what comes into your head.'
    : s.v >= low ? 'You have always been strange: you hear things others don\'t, and talk to yourself when you think no one is near.'
    : 'You are mad, and always have been: you see and hear what is not there, and the whole village knows it.';
  const why = s.causes[0]?.text || 'all that has happened';
  return s.v >= mid ? `Since ${why}, you have not been easy in your mind; it comes back to you at odd moments.`
    : s.v >= low ? `Since ${why}, you can barely sleep. You see it again and again, and you snap at people over nothing.`
    : `Since ${why}, your mind has come loose. You hear and see things that are not there, you trust no one, and what you say and do no longer always makes sense, even to you.`;
}
