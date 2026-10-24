// Someone an aim names is gone for good: does that meet the aim? (LLM; run w14) node tests/minds/gone.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, runPlans, needPlan } = await import(R + 'minds.js');
MIND.on = true; MIND.news = false;
const first = a => a.name.split(' ')[0];
const cases = [['stop {H}\'s interference', 'driven out', true], ['drive {H} out of Ashwick', 'driven out', true], ['clear {H}\'s name', 'driven out', false],
  ['get {H} to confess to the theft', 'dead', false], ['see {H} punished for the salt', 'driven out', true], ['find out who hurt {H}', 'dead', false], ['protect {H} from the reeve', 'driven out', false],
  // (L5: "gather more herbs (Leofrun Beorn's wife)" met by Beorn's death) the gone one only inside someone else's name: no call
  ['gather more herbs (Wynflaed {H}\'s wife)', 'dead', false, 2]];
let ok = 0;
for (const [aimT, how, want, hi = 3] of cases) {
  const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
  const ad = s.agents.filter(a => a.role !== 'child'), L = ad[0], H = ad[hi], aim = aimT.replace('{H}', first(H));
  mindOf(s, L.id).goal = { aim, strength: 0.8, t: s.t - 10, objectives: [] };
  s.removeAgent(H.id, how);
  s.planQueue = new Map([[L.id, 'deed done']]);
  const out = await runPlans(s, {});
  const met = out.some(o => o.outcome);
  ok += met === want; console.log(met === want ? 'ok' : 'XX', aim, how, 'met:', met);
}
console.log(ok, '/', cases.length); if (ok < cases.length - 1) process.exit(1);
