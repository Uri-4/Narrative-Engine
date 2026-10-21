// The taste (memes.js MEME.taste; Uri, 21 Oct): charge from the marks, moving toward what the player engages with, ranked
// again at each look. Needs Ollama (mxbai).  node tests/memes/taste.mjs
const { MEME, chargeLook, chargeOf, noteAttention } = await import('../../src/memes.js');
const { Dups } = await import('../../src/catalogue.js');
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const labels = ['Beorn killed his brother over the stolen grain', 'Hild beat her husband and fled', 'The well water tastes of iron',
  'Aldred sells nails at market', 'Osgyth keeps bees behind the fen house', 'The steward is stealing from the lord',
  'Wigmund mends his roof before winter', 'Godwin rings the chapel bell at noon', 'Edric counts sheep', 'Leofrun bakes bread on Fridays'];
const ents = labels.map((label, i) => ({ id: 'n' + i, label, topic: 't' + i, family: 'n' + i }));
const sim = { t: 1440, agents: [], plots: [], cat: null };
const cat = { list: () => ents, entries: new Map(ents.map(e => [e.id, e])), dups: new Dups(sim, 'mxbai-embed-large') }; sim.cat = cat;
await chargeLook(sim, cat);
const rank = () => labels.map((l, i) => [chargeOf(sim, 'n' + i), l]).sort((a, b) => b[0] - a[0]);
console.log('from the marks:'); rank().forEach(([c, l]) => console.log(`  ${c.toFixed(2)} ${l}`));
check('a killing above nails at market', chargeOf(sim, 'n0') > chargeOf(sim, 'n3'));
const before = chargeOf(sim, 'n4');
for (let k = 0; k < 6; k++) noteAttention(sim, cat, ['n4']);   // the player keeps on about the bees
await chargeLook(sim, cat);
console.log(`after 6 engagements with the bees (the player's share ${sim.tasteShare.toFixed(2)}):`); rank().forEach(([c, l]) => console.log(`  ${c.toFixed(2)} ${l}`));
check('the bees rise', chargeOf(sim, 'n4') > before, `${before.toFixed(2)} → ${chargeOf(sim, 'n4').toFixed(2)}`);
sim.t += 1440 * 10; await chargeLook(sim, cat);
check('and fall back as the engagement ages', chargeOf(sim, 'n4') < chargeOf(sim, 'n4') + 1 && sim.tasteShare < 0.2, `share ${sim.tasteShare.toFixed(2)}, bees ${chargeOf(sim, 'n4').toFixed(2)}`);
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
