// A household's grain is in its grown members' hands (authority.js threaten; Uri, 24 Oct: "only adults should have access"): a
// child threatened for grain can't hand it over; an adult answers for themselves; a child can still be made to keep quiet. What
// their kin make of it is theirs (a threat is a harm, kin hear of it: tests on the plan-free branch, tests/chat/hostage.mjs). No LLM.
// node tests/authority/hostage.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { FOOD, setupFood } = await import(R + 'food.js'); const { registerAuthority, threaten } = await import(R + 'authority.js');
MIND.on = true; WORLD.on = true; FOOD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerAuthority(s); while (s.t < 600) s.step();
const child = s.agents.find(a => a.role === 'child' && !a.gone && s.food.houses[a.family]), before = s.food.houses[child.family].store;
let gave = 0; for (let i = 0; i < 20; i++) { s.t += 7; if (threaten(s, 'player', child.id, 'hand over your grain').yes) gave++; }
check(!gave && s.food.houses[child.family].store === before, `a child never hands over the household's grain (${threaten(s, 'player', child.id, 'hand over your grain').text})`);
const adult = s.agents.find(a => a.role !== 'child' && !a.gone && s.food.houses[a.family]);
let yes = 0; for (let i = 0; i < 20; i++) { s.t += 7; if (threaten(s, 'player', adult.id, 'hand over your grain').yes) yes++; }
check(yes > 0, `an adult may give way (${yes} of 20)`);
const q = threaten(s, 'player', child.id, 'keep quiet about the salt'); check(!/not .* to give/.test(q.text), `a child can be made to keep quiet: ${q.text}`);
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
