// The stranger asks a villager to marry him (minds.js strangerProposes; Uri, 24 Oct: "marry, and become lord of Ashwick"): her
// choice and her head of household's, each in character (a stand-in here); a wedding before the village; a man weds a woman. No LLM.
// node tests/minds/marry.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, headOf, strangerProposes } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { unwed } = await import(R + 'fondness.js'); const { sexOf, kinText } = await import(R + 'village.js');
MIND.on = true; WORLD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const make = () => { const s = new Sim({ seed: 5, scenario: LORE_RICH, pop: { adults: 3 } }); s.world = createWorld(s); while (s.t < 600) s.step(); return s; };
let s = make();
const maid = s.agents.find(a => unwed(s, a) && sexOf(a) === 'f' && headOf(s, a)), man = s.agents.find(a => unwed(s, a) && sexOf(a) === 'm');
check(!!maid, `an unwed woman with a head of household: ${maid?.name}, head ${maid && headOf(s, maid)?.name}`);
const asked = [];
MIND.decider = (sim, x, ask) => { asked.push(x.id); return { yes: true, why: 'test' }; };
let r = await strangerProposes(s, maid.id);
check(r.yes && maid.spouse === 'you' && s.youSpouse === maid.id, `she and her head said yes: ${r.text}`);
check(asked.includes(maid.id) && asked.includes(headOf(s, maid).id), 'both were asked, in character');
check(s.ledger.some(e => e.kind === 'wedding' && Object.keys(e.known).length > 5), 'the wedding is before the village');
check(/stranger in the blue cloak/.test(kinText(s.agents, maid) || ''), `her kin text: ${kinText(s.agents, maid)}`);
r = await strangerProposes(s, s.agents.find(a => a !== maid && unwed(s, a) && sexOf(a) === 'f')?.id);
check(!r.yes && /already wed/.test(r.text), `once wed, no second wife: ${r.text}`);
s = make(); MIND.decider = (sim, x) => ({ yes: x.id === s.agents.find(a => unwed(s, a) && sexOf(a) === 'f' && headOf(s, a)).id ? true : false, why: 'not to a stranger' });
const maid2 = s.agents.find(a => unwed(s, a) && sexOf(a) === 'f' && headOf(s, a));
let n = 0; MIND.decider = (sim, x) => ({ yes: x.id === maid2.id, why: x.id === maid2.id ? 'I love him' : 'not to a stranger' });
r = await strangerProposes(s, maid2.id);
check(r.yes && /though .* had refused/.test(r.text), `her head refused and she wed him anyway (her own choice): ${r.text}`);
s = make(); MIND.decider = () => ({ yes: true });
r = await strangerProposes(s, s.agents.find(a => unwed(s, a) && sexOf(a) === 'm').id);
check(!r.yes && /a man weds a woman/.test(r.text), `a man asked: ${r.text}`);
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
