// The stranger attacks a villager (world.js playerStrikesVillager; Uri, 24 Oct): they fight back or run as anyone struck does; the
// first blow is a deed seen, heard of by kin, news, remembered; they are furious with you. No LLM. node tests/world/attack.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js'); const { Catalogue } = await import(R + 'catalogue.js');
MIND.on = true; WORLD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); s.cat = new Catalogue(s); while (s.t < 10 * 60) s.step();
const v = s.agents.find(a => !a.gone && !a.inside && a.role !== 'child'), you = { x: v.x + 0.5, y: v.y, hp: 20, maxHp: 20 };
s.world.setPlayer(you);
let r = null; for (let i = 0; i < 6 && !r?.hit; i++) r = s.world.playerStrikesVillager(you);
check(r && r.who === v, `struck ${r?.who?.name}${r?.hit ? ', a hit' : ''}`);
const e = s.ledger.find(x => x.kind === 'attack'), hows = Object.values(e?.known || {}).map(k => k.how ?? k);
check(!!e && hows.includes('was there'), `a deed: ${e?.text}`);
check(hows.includes('heard') || !s.agents.some(o => o !== v && o.family === v.family && !o.gone && o.role !== 'child'), 'kin hear of it at once');
check(mindOf(s, v.id).memory.some(m => /attacked you/.test(m.text)), 'they remember it');
check(s.pcGrudge?.[v.id]?.v === 1, 'and are furious with you');
check(v.fight === you || v.steer?.key === 'flee', `they ${v.fight === you ? 'fight back' : 'run for home'}`);
const before = s.ledger.filter(x => x.kind === 'attack').length; s.world.playerStrikesVillager(you);
check(s.ledger.filter(x => x.kind === 'attack').length === before || v.fight !== you, 'one deed for a fight, not one per blow');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
