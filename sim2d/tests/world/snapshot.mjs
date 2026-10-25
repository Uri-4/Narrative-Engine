// The day put back (snapshot.js; Uri, 24 Oct: "if player dies make it restart the day"): the village kept at dawn, run on (people move,
// eat, are born and die), put back; it must be as it was, and run on again the same way (the random generators put back too). No LLM.
// node tests/world/snapshot.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { WORLD, createWorld } = await import(R + 'world/world.js'); const { FOOD, setupFood } = await import(R + 'food.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { setupProperty } = await import(R + 'property.js');
const { snapshot, restore } = await import(R + 'snapshot.js');
WORLD.on = true; FOOD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 7, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); s.cat = new Catalogue(s); setupProperty(s);
while (s.t < 1440) s.step();
const print = () => JSON.stringify({ t: s.t, a: s.agents.map(a => [a.x, a.y, a.gone, a.hp, a.inv?.coin, a.pregnant]), f: s.food?.houses, l: s.ledger?.length, c: s.world?.creatures?.map(c => [c.x, c.y, c.hp]) });
const snap = snapshot(s, s.cat), at = print(), n0 = s.agents.length, t0 = Date.now();
while (s.t < 1440 * 3) s.step();
const later = print(); check(later !== at, `the village moved on in two days (${s.agents.length - n0} more people, ledger ${JSON.parse(at).l} → ${s.ledger?.length})`);
restore(snap); check(print() === at && s.agents.length === n0, `put back: as it was at dawn (${snap.kept.size} objects kept, ${Date.now() - t0} ms with the two days)`);
while (s.t < 1440 * 3) s.step();
check(print() === later, 'run on again from dawn: the same two days');
restore(snap); s.agents[0].hp = -5; restore(snap); check(print() === at, 'put back twice from the one snapshot');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
