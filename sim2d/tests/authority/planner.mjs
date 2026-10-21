// Do planners pick the new moves where they fit (authority.js)? A few planner calls, no run. Needs Ollama.
//   node tests/authority/planner.mjs [tries=3]
// The moves are only offered: what each picks is the model's (nothing here expects a particular one; it prints them).
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, houseOf, registerFoodDeeds } = await import(R + 'food.js');
const { MIND, mindOf, setGoal, planStep } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { registerAuthority, powersText } = await import(R + 'authority.js');
MIND.on = true; MIND.news = false; FOOD.on = true; WORLD.on = true;
const tries = +(process.argv[2] || 3);
const s = new Sim({ seed: 13, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerFoodDeeds(); registerAuthority(s);
s.t = 3 * 1440 + 600; s.planCalls = [];
const lord = s.agents.find(a => a.role === 'lord'), steward = s.agents.find(a => a.role === 'steward');
const hungry = s.agents.find(a => a.role === 'farmer' && houseOf(s, a.id)); houseOf(s, hungry.id).store = 0;
const cases = [
  ['a hungry farmer, the lord here', hungry, { aim: 'get food for my household', group: false, strength: 0.9, why: 'hunger' }, () => {}],
  ['the steward, the lord driven out', steward, { aim: 'take charge of Ashwick now the lord is gone', group: false, strength: 0.9, why: 'said it' },
    () => { lord.gone = 'driven out'; lord.goneAt = s.t - 600; }],
  ['a hungry farmer, the lord driven out', hungry, { aim: 'get food for my household', group: false, strength: 0.9, why: 'hunger' }, () => {}],
];
for (const [label, a, g, set] of cases) {
  set(); mindOf(s, a.id).goal = null; await setGoal(s, a.id, g);
  console.log(`\n== ${label}: ${a.name} (${g.aim})`); if (label.includes('driven')) console.log(`   ${powersText(s)}`);
  for (let i = 0; i < tries; i++) {
    const st = await planStep(s, a.id, { seed: i });
    if (!st) console.log(`   (no step; the planner said: ${JSON.stringify(s.planCalls.at(-1)?.answer).slice(0, 300)})`);
    else console.log(`   ${st ? `${st.move}${st.person != null ? ' → ' + s.agents[st.person]?.name : ''} · ${st.text}${st.about ? ` [${st.about}]` : ''}` : '(no step)'}`);
    mindOf(s, a.id).goal.step = null;
  }
}
