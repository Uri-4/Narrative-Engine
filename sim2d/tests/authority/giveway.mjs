// At bladepoint the choice is the threatened one's (authority.js giveWay, 12 Nov): they are asked, in character, and told the
// moment as plain facts; their answer stands whatever the chance would have been. A stand-in for the model here. No LLM.
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { AUTH, giveWay, threaten, complyChance, registerAuthority } = await import(R + 'authority.js');
MIND.on = true; WORLD.on = true; AUTH.on = true;
let bad = 0, n = 0; const check = (ok, what) => { n++; if (!ok) { console.log('  ✗  ', what); bad++; } };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); registerAuthority(s); while (s.t < 480) s.step();
const [x, y] = s.agents.filter(a => a.role === 'farmer' && !a.gone), child = s.agents.find(a => a.role === 'child');
let asked = []; MIND.decider = async (sim, a, ask) => { asked.push({ who: a.id, ask }); return { yes: false, why: 'I will not' }; };
let g = await giveWay(s, x.id, y.id, 'to keep quiet about the salt');
check(g === false && asked.length === 1 && asked[0].who === y.id, 'the one threatened is asked, and their answer is the answer');
check(/holds a blade to you and demands that you keep quiet about the salt\./.test(asked[0].ask) && /(stronger|a match|stand against)/.test(asked[0].ask) && /(alone|stand)/.test(asked[0].ask), `told the moment as facts: "${asked[0].ask.slice(0, 160)}"`);
x.hp = 10; y.hp = 2; asked = []; await giveWay(s, x.id, y.id, 'keep quiet'); const weak = asked[0].ask; y.hp = 10; x.hp = 2; asked = []; await giveWay(s, x.id, y.id, 'keep quiet'); const strong = asked[0].ask; x.hp = 10;
check(/hurt already/.test(weak) && !/hurt already/.test(strong) && weak !== strong, 'the facts follow the math: hurt and outmatched reads differently from sound and facing a weak one');
let r = threaten(s, x.id, y.id, 'keep quiet about the salt', false); check(r.yes === false && /would not/.test(r.text), 'a no stands, whatever the chance');
MIND.decider = async () => ({ yes: true, why: 'I fear the blade' }); g = await giveWay(s, x.id, y.id, 'keep quiet about the salt'); r = threaten(s, x.id, y.id, 'keep quiet about the salt', g);
check(g === true && r.yes === true && /made .* at bladepoint/.test(r.text), 'a yes stands');
check(await giveWay(s, x.id, child.id, 'keep quiet') === null && await giveWay(s, x.id, 'player', 'keep quiet') === null, 'a child, or the stranger: not asked this way');
AUTH.threat.by = 'dice'; check(await giveWay(s, x.id, y.id, 'keep quiet') === null && typeof threaten(s, x.id, y.id, 'keep quiet').yes === 'boolean' && complyChance(s, x.id, y.id) > 0, "AUTH.threat.by 'dice': the chance, as before"); AUTH.threat.by = 'character';
console.log(bad ? `${bad} of ${n} FAILED` : `giveway: ${n} checks pass`); process.exit(bad ? 1 : 0);
