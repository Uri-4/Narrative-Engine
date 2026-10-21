// Sanity (Uri, 21 Oct, t6: "this would have been a perfect time for Wulfric to become deranged", after he killed Aelfwynn).
// Each villager's mind, 0..1, worn by shocks the ledger records: killing someone (the worst), seeing a killing or a death,
// kin killed, dead or driven out, being attacked, starving. Each shock is weighed by temperament: the anxious are hit harder,
// the steady less, and a killing weighs little on the cold-hearted (alignment good). It mends slowly, faster among kin and
// friends. Below a bar it is in their prompts, in plain words with what did it, and stronger as it falls; their mood darkens.
// What they do about it is theirs (the model's): nothing here sets an aim or an act. PLACEHOLDER numbers and words
import { mindOf } from './minds.js';
export const SANITY = {
  on: true,
  shock: { kill: 0.5, sawKill: 0.2, sawDeath: 0.1, kinKilled: 0.35, kinDied: 0.25, kinDriven: 0.15, attacked: 0.15, starving: 0.03 },
  mend: 0.02,          // a day, at the least, for the middling; the steady mend faster, the anxious slower (Uri, 21 Oct)
  mendFond: 0.02,      // ...more a day, with kin or a friend about
  floor: 0.25,         // below this a mind doesn't mend on its own (Uri, 21 Oct: "a floor below which it doesn't mend")
  bars: [0.7, 0.5, 0.3],   // uneasy, troubled, coming apart
};
const first = a => a.name.split(' ')[0];
// how hard a shock lands on them: the anxious more, the steady less; a killing they did themselves by how much they care for others
function weight(sim, id, kind) {
  const d = sim.dispositions[id] || {}, nerves = 0.6 + 0.8 * (d.neuroticism ?? 0.5);
  return kind === 'kill' ? nerves * (0.3 + 1.0 * (d.good ?? 0.5)) : nerves;
}
function hit(sim, id, kind, cause) {
  const a = sim.agents[id]; if (!a || a.gone || a.role === 'child' || typeof id !== 'number') return;
  const S = (sim.sanity ||= {}), s = (S[id] ||= { v: 1, causes: [] }), x = SANITY.shock[kind] * weight(sim, id, kind);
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
    const s = sim.sanity?.[a.id]; if (!s || s.v >= 1) continue;
    if (s.v < SANITY.floor) continue;   // broken: it stays so
    const fond = Object.values(sim.fond?.[a.id] || {}).some(x => x > 0.3) || sim.agents.some(o => o !== a && !o.gone && o.family === a.family);
    const steady = 0.4 + 1.2 * (1 - (sim.dispositions[a.id]?.neuroticism ?? 0.5));   // 0.4 (the most anxious) .. 1.6 (the steadiest)
    s.v = Math.min(1, s.v + steady * (SANITY.mend + (fond ? SANITY.mendFond : 0)));
  }
}
// in their prompts: nothing while they're themselves; then, with what did it, stronger as it falls
export function sanityText(sim, a) {
  const s = sim.sanity?.[a.id]; if (!SANITY.on || !s || s.v >= SANITY.bars[0]) return '';
  const why = s.causes[0]?.text || 'all that has happened', [, mid, low] = SANITY.bars;
  return s.v >= mid ? `Since ${why}, you have not been easy in your mind; it comes back to you at odd moments.`
    : s.v >= low ? `Since ${why}, you can barely sleep. You see it again and again, and you snap at people over nothing.`
    : `Since ${why}, your mind has come loose. You hear and see things that are not there, you trust no one, and what you say and do no longer always makes sense, even to you.`;
}
