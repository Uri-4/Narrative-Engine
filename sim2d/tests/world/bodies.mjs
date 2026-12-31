// Bodies (world.js; Uri, 14 Dec: "make a body a thing that decomposes over one day"): a death leaves a body where it fell; it rots
// away in a day; it can be eaten (flesh to the eater's house, less as it rots), buried or hidden; the planner is told of it and
// offered the deeds while one lies about. No LLM. node tests/world/bodies.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, DEEDS, movesNow, planFreeFacts, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { setupGoods, held } = await import(R + 'goods.js');
MIND.on = true; WORLD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); s.cat = new Catalogue(s); setupGoods?.(s); while (s.t < 10 * 60) s.step();
const adults = s.agents.filter(a => !a.gone && a.role !== 'child' && !a.inside), dead = adults[0], eater = adults[1];
s.world.die(dead, 'hunger');
const b = s.bodies?.[0];
check(b && b.of === dead.id && b.label === `the body of ${dead.name}`, `a body where they fell: ${b?.label}`);
check(MIND.targets(s).includes(b.label), 'it can be named as what a step is aimed at');
const menu = movesNow(s, eater.id);
check(menu.eat_body && menu.bury_body && menu.hide_body && menu.eat_body.includes(b.label), `offered: ${menu.eat_body}`);
check(!/body/.test(menu.hunt || ''), 'hunting lists creatures only');
mindOf(s, eater.id).goal = { aim: 'eat', topic: null };
check(planFreeFacts(s, eater.id).rows?.some?.(r => /Lying unburied/.test(r)) || JSON.stringify(planFreeFacts(s, eater.id)).includes('Lying unburied'), 'the planner is told it lies unburied');
const before = held(s, eater.id, 'meat') || 0;
DEEDS.eat_body.begin(s, eater.id, { kind: b.label });
const got = (held(s, eater.id, 'meat') || 0) - before, e = s.ledger.find(x => /butchered the body/.test(x.text || ''));
check(got > 0, `flesh to the eater's house: ${got} cuts`);
check(!!e, `a deed, news: ${e?.text}`);
// a second death: rots, then gone in a day
const d2 = adults[2]; s.world.die(d2, 'hunger'); const b2 = s.bodies.find(x => x.of === d2.id);
const t0 = s.t; s.world.tick(s.t); check(!!s.bodies.find(x => x.of === d2.id), 'still there at first');
const tEnd = t0 + WORLD.bodies.lasts; while (s.t < tEnd + 1) { s.t++; s.world.tick(s.t); }
check(!s.bodies.find(x => x.of === d2.id) || b2.hidden, `rotted away after a day (or buried by the village first)`);
// hide, then bury
const d3 = adults[3]; s.world.die(d3, 'hunger'); const b3 = s.bodies.find(x => x.of === d3.id);
DEEDS.hide_body.begin(s, eater.id, { kind: b3.label });
check(b3.hidden === eater.id && !MIND.targets(s).includes(b3.label), 'hidden: no longer there for others to name');
const other = adults[4]; DEEDS.bury_body.begin(s, other.id, { kind: b3.label });
check(s.ledger.some(x => /went to find .*not there/.test(x.text || '')), 'another looking for it finds nothing');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
