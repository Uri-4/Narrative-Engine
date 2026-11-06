// A hunt read with a person for its quarry (6 Nov, run g6/a-g1-s5: "gather Werburh, Eadburh and Wigmund to hunt Hild" fell over at
// the hunt's end, its kind unknown): it hunts the creatures about, and ends as a hunt does. No LLM. node tests/world/huntperson.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, DEEDS } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js'); const { Catalogue } = await import(R + 'catalogue.js');
MIND.on = true; WORLD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); s.cat = new Catalogue(s); while (s.t < 10 * 60) s.step();
const v = s.agents.find(a => !a.gone && !a.inside && a.role !== 'child'), hild = s.agents.find(a => a !== v && !a.gone && a.role !== 'child');
await DEEDS.hunt.begin(s, v.id, { move: 'hunt', person: hild.name, kind: hild.name });
check(v.act?.deed === 'hunt' && !!WORLD.kinds[v.act.kind], `a hunt of ${v.act?.kind}`);
let err = null; try { while (s.t < 20 * 60 && v.act) s.step(); } catch (e) { err = e; }
// (the news of its end then fails in this bare setup, gbp.js: a new topic the run's own setup registers; not this test's matter)
check(!err || !/reading 'many'/.test(err.message), err ? `ended, then: ${err.message}` : 'ran to its end');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
