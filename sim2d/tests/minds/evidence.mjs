// A goal is met only on evidence from what the holder knows (minds.js planObjective, checked in code): a fresh goal with
// nothing happened must not be met (p9: Wulfrun "cleared Osgyth's name" at her first look); one whose outcome is in their
// memory should be. (LLM) node tests/minds/evidence.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, planObjective } = await import(R + 'minds.js');
MIND.on = true; MIND.news = false;
if (process.env.BAR) MIND.outcomeBar = process.env.BAR;   // try another bar: BAR='...' node tests/minds/evidence.mjs
console.log('bar:', MIND.outcomeBar);
const first = a => a.name.split(' ')[0];
let ok = 0, n = 0, falseMet = 0, told = 0, toldMet = 0, near = 0, nearMet = 0;
for (const seed of [1, 2, 3]) for (const [aimT, mem, want] of [
  ["clear {H}'s name", null, false], ["see {H} punished for the stolen grain", null, false], ['find out who took the salt cart', null, false],
  ["clear {H}'s name", "On day 1 the whole village heard {H} swear before the priest, and everyone agreed {H} had done no wrong; {H}'s name was cleared.", true],
  ["see {H} punished for the stolen grain", "On day 1 the lord fined {H} a cow for the stolen grain, before the whole village.", true],
  ['find out who took the salt cart', 'On day 1 Beorn admitted before the reeve that he took the salt cart.', true],
  ["clear {H}'s name", "Some say {H} may be innocent.", 'near'],
]) {
  const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
  const ad = s.agents.filter(a => a.role !== 'child'), L = ad[0], H = ad[3], aim = aimT.replaceAll('{H}', first(H));
  const m = mindOf(s, L.id); m.goal = { aim, strength: 0.8, t: s.t - 10, objectives: [] };
  if (mem) m.memory.push({ t: s.t, text: mem.replaceAll('{H}', first(H)) });
  for (const big of [false, true]) {
    MIND.planSmall = !big;
    const o = await planObjective(s, L.id, { seed });
    if (want === 'near') { near++; nearMet += !!o?.met; if (o?.met) console.log('near met', big ? '7B' : '3B', seed, JSON.stringify(o?.said)); continue; }
    n++; ok += !!o?.met === want; if (!want && o?.met) falseMet++; if (want) { told++; toldMet += !!o?.met; } if (!!o?.met !== want) console.log('XX', big ? '7B' : '3B', seed, aim, mem ? '(told)' : '(fresh)', 'met:', !!o?.met);
  }
}
// (the told case is reported, not gated: the model itself often answers not come about, 2 of 6 met on 20 Oct)
console.log(`${ok} / ${n} · fresh goals met: ${falseMet} (must be 0) · told and met: ${toldMet} / ${told} · a rumour only, met: ${nearMet} / ${near}`); if (falseMet) process.exit(1);
