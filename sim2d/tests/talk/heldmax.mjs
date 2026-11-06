// BIRTH.heldMax (6 Nov, a test cap): a villager's views in a talk prompt kept to the most firmly held (newer questions first among
// equals), in the questions' own order. The lens is a stub holding four views. No LLM. node tests/talk/heldmax.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js'); const { heldText, BIRTH } = await import(R + 'births.js');
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
const conv = { t1: 0.9, t2: 0.4, t3: 0.9, t4: 0.7 };
for (const [k, id] of Object.keys(conv).entries()) { s.topics.push({ id, label: `Question ${k}` }); s.baseClaims.add({ id: `c${id}`, topic: id, label: `View ${id}`, value: 0.7, root: `c${id}`, gen: 0 }); }
for (const m of s.models) m.inst.view = (i, t) => conv[t] ? { dominant: `c${t}`, conviction: conv[t], held: [] } : { dominant: null, conviction: 0, held: [] };
const a = s.agents.find(x => x.role !== 'child');
const all = heldText(s, a.id), two = heldText(s, a.id, 2);
check(['t1', 't2', 't3', 't4'].every(t => all.includes(`view ${t}`)), `all four without a cap: ${all}`);
check(two === 'is certain that view t1; is certain that view t3', `capped at 2, the firmest in order: ${two}`);
check(heldText(s, a.id, 3).includes('view t4') && !heldText(s, a.id, 3).includes('view t2'), 'at 3 the next firmest joins');
check(BIRTH.heldMax === null, 'off by default');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
