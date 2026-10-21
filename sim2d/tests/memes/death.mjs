// Meme death (memes.js quietDeath; Uri, 21 Oct: "make memes die"): a meme no one has passed on in MEME.dieDays, held by few,
// goes; a live plot's, the player's and a live goal's source stay. No model.  node tests/memes/death.mjs
const { MEME, quietDeath } = await import('../../src/memes.js');
let bad = 0; const check = (name, ok) => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name); };
const D = 1440, told = new Map([['n1', 3 * D], ['n2', 0.5 * D]]);
const sim = { t: 5 * D, models: [{ inst: { sinceTold: id => told.get(id) ?? null } }], plots: [], mind: {},
  cat: { entries: new Map(['n1', 'n2', 'n3'].map(id => [id, { id, origin: { t: 4.5 * D } }])) } };
const c = id => ({ id, topic: 't' + id });
check('untold for 3 days, held by 2: dies', quietDeath(sim, c('n1'), 2));
check('held by more than dieHeld: lives', !quietDeath(sim, c('n1'), MEME.dieHeld + 1));
check('passed on half a day ago: lives', !quietDeath(sim, c('n2'), 1));
check('never told, born half a day ago: lives', !quietDeath(sim, c('n3'), 0));
sim.plots = [{ id: 'p1', status: 'forming' }];
check("a live plot's: lives", !quietDeath(sim, { ...c('n1'), plan: 'p1' }, 1));
sim.attention = { n1: 1 }; sim.cat.entries.get('n1').family = 'n1';
check("the player's: lives", !quietDeath(sim, c('n1'), 1));
sim.attention = {}; sim.mind = { 3: { goal: { from: 'n1' } } };
check("a live goal's source: lives", !quietDeath(sim, c('n1'), 1));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
