// Standing against a plan: met only once that plan is over and came to nothing, then met for sure (minds.js runPlans).
// p13: Wilfrith "stood against" Beorn's plan, met at his first look on the news that Beorn confronted him. (LLM)
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, runPlans } = await import(R + 'minds.js');
MIND.on = true; MIND.news = false;
let bad = 0;
for (const [over, want] of [[false, false], [true, true]]) for (const seed of [1, 2]) {
  const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
  const ad = s.agents.filter(a => a.role !== 'child'), L = ad[0], W = ad[3];
  const plot = { id: 'p1', aim: `investigate ${W.name.split(' ')[0]}'s doings`, members: over ? {} : { [L.id]: { part: 'started it', t: s.t } }, t: s.t, status: over ? 'over' : 'gathering' };
  if (over) plot.ended = { t: s.t, how: 'came to nothing', met: false };
  s.plots = [plot];
  const m = mindOf(s, W.id); m.goal = { aim: `stand against ${L.name}'s plan to ${plot.aim}`, target: L.name, strength: 0.8, t: s.t - 10, objectives: [], vs: { plot: 'p1' } };
  m.memory.push({ t: s.t, text: `On day 0 ${L.name} confronted you about your doings, and you told them what you intend.` });
  s.planQueue = new Map([[W.id, 'new goal']]);
  const out = await runPlans(s, { seed });
  const met = out.some(o => o.outcome);
  if (met !== want) bad++;
  console.log(met === want ? 'ok' : 'XX', over ? 'plan over, came to nothing' : 'plan still on', 'met:', met);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
