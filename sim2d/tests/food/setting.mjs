// The setting follows the sim (births.js settingNow; Uri, 21 Oct): Martinmas counts down and passes; the lord's line changes
// when he is gone; a spouse driven out is not a widow. No model.  node tests/food/setting.mjs
const { Sim } = await import('../../src/sim.js'); const { LORE_RICH } = await import('../../src/scenario.js');
const { world } = await import('../../src/births.js'); const { FOOD, setupFood } = await import('../../src/food.js');
const { unwed } = await import('../../src/fondness.js');
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
FOOD.on = true; const s = new Sim({ seed: 13, scenario: LORE_RICH }); s.food = setupFood(s);
const line = () => world(s).match(/[^.]*Martinmas[^.]*\./)?.[0];
for (const [day, want] of [[0, /14 days away/], [13, /tomorrow/], [14, /Today is Martinmas/], [16, /passed, 2 days ago/]]) { s.t = day * 1440; check(`day ${day}`, want.test(line()), line()); }
check('one line on the hunger', /Ashwick is fed|short of grain|going hungry/.test(world(s)), world(s).match(/(For now, Ashwick is fed|A few households[^.]*|Many in[^.]*|Most of[^.]*)\./)?.[0]);
const lord = s.agents.find(a => a.role === 'lord'); lord.gone = 'driven out';
check("the lord's line once he is driven out", /held the hall on the hill until he was driven out/.test(world(s)), world(s).match(/Lord: [^;]*;/)?.[0]);
const w = s.agents.find(a => a.spouse != null && a.role !== 'lord'), sp = s.agents[w.spouse];
sp.gone = 'driven out'; check('a spouse driven out: still wed', !unwed(s, w));
sp.gone = 'dead'; check('a spouse dead: free to wed', unwed(s, w));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
