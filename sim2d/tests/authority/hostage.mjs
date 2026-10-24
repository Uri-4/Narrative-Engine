// Who meets a demand for grain made at bladepoint (authority.js threaten; Uri, 24 Oct: "only adults should have access but
// holding a child hostage would make sense", no hardcoding): an adult of the household gives or not; a child can't, so the demand
// falls on the one who can and cares most for them (kin), who may give way; one with no one tied to them can't. No LLM.
// node tests/authority/hostage.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { FOOD, setupFood } = await import(R + 'food.js'); const { registerAuthority, threaten, tieOf } = await import(R + 'authority.js');
MIND.on = true; WORLD.on = true; FOOD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const fresh = () => { const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerAuthority(s); while (s.t < 600) s.step(); return s; };
let s = fresh();
const child = s.agents.find(a => a.role === 'child' && !a.gone && a.parents?.length), parent = s.agents[child.parents[0]];
const store = () => s.food.houses[child.family].store;
let gave = 0, refused = 0, givers = new Set();
for (let i = 0; i < 40; i++) { s.t += 7; const before = store(); const r = threaten(s, 'you', child.id, 'hand over your grain'); givers.add(r.giver);
  if (r.yes) { gave++; check(store() < before, `grain left the child's household when ${r.text}`); } else refused++; }
check([...givers].every(g => g !== child.id && tieOf(s, g, child.id) >= 1), `the demand fell on kin of ${child.name} (${[...givers].map(g => s.agents[g].name).join(', ')}), never on the child`);
check(gave > 0 && refused > 0, `kin sometimes gave way and sometimes not: ${gave} gave, ${refused} refused`);
s = fresh(); const adult = s.agents.find(a => a.role !== 'child' && !a.gone && s.food.houses[a.family]);
const r = threaten(s, 'you', adult.id, 'hand over your grain'); check(r.giver === adult.id, `an adult meets the demand themselves (${r.text})`);
const q = threaten(s, 'you', child.id, 'keep quiet about the salt'); check(q.giver === child.id, `a child can be made to keep quiet themselves (${q.text})`);
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
