// A plot with no members left (p12 crashed on its missing leader): no plot questions are made for it. No LLM.
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, planQuestions } = await import(R + 'minds.js');
MIND.on = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
s.cat ||= { birth: () => { throw new Error('a question was made for an empty plot'); } };
const plot = { id: 'p1', aim: 'clear the miller\'s name', members: {}, t: s.t, status: 'gathering' };
let bad = 0;
try { if (planQuestions(s, plot) !== null) { bad++; console.log('FAIL: questions made'); } } catch (e) { bad++; console.log('FAIL:', e.message); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
