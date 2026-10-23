// Latent persistence (Uri, 23 Oct: "losing ≠ gone", option A "relational"; sim.js retire, liftLatent; evidence.js lift): a meme
// that dies stays in its holders, unvoiced, until its meme family lifts it; then it is back as itself. No model.
// node tests/memes/latent.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { MEME } from '../../src/memes.js';
let bad = 0; const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };

const sim = new Sim({ seed: 5, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
const cat = new Catalogue(sim); sim.cat = cat; sim.lens = 'evidence';
const ev = sim.models.find(m => m.def.id === 'evidence').inst, ad = sim.agents.filter(a => a.role !== 'child').map(a => a.id);
const born = (label, topic, by = ad[0]) => cat.birth({ label, topic, newTopic: topic ? undefined : label, value: 0.7, from: null, origin: { kind: 'conversation', by, with: ad[1], t: sim.t } });
const child = (label, parent) => { const e = born(label, parent.topic); cat.entries.get(e.id).family = parent.id; cat.entries.get(e.id).rel = 'variant'; return e; };

console.log('a meme dies and its holders still carry it');
const A = born('The miller waters the flour'), holders = ad.slice(0, 3);
for (const i of holders) sim.whisper(i, A.id, 3);
const B = child('The miller cheats on every sack', A);   // its family, held by no one yet
sim.retire(A.id, { latent: true });
check('it is latent, out of the catalogue', sim.baseClaims.get(A.id).latent && !cat.entries.has(A.id) && cat.goneEntries.some(e => e.id === A.id && e.latent));
check('its holders still carry it', holders.every(i => ev.carriers(A.id, A.topic).includes(i)), ev.carriers(A.id, A.topic).length);
check('but hold no view from it', holders.every(i => ev.view(i, A.topic).dominant !== A.id));

console.log('quiet death still clears it out of talk');
const other = ad[10];
for (let k = 0; k < 20; k++) ev.exchange(holders[0], other, A.topic);
check('telling its question passes on nothing of it', !ev.carriers(A.id, A.topic).includes(other));

console.log('it stays down while its family is dead');
sim.liftLatent();
check('no one holds its family: no lift, still latent', sim.baseClaims.get(A.id).latent && sim.baseClaims.get(A.id).lift === 0, `latent ${sim.baseClaims.get(A.id).latent}, lift ${sim.baseClaims.get(A.id).lift}`);

console.log('it comes back when its family revives');
for (const i of ad.slice(5, 15)) sim.whisper(i, B.id, 3);   // the family alive again, in others
sim.liftLatent();
const a = sim.baseClaims.get(A.id);
check('lifted by its family', (a.lift || 0) > 0 || a.returned, (a.lift || 0).toFixed(3));
check('back as itself: same id, in the catalogue again', !a.latent && !a.gone && a.returned === 1 && cat.entries.has(A.id));
check('its holders voice it again', holders.some(i => ev.view(i, A.topic).dominant === A.id));
check('the lab is told', sim.log.some(e => e.ev === 'returned' && e.claim === A.id));

console.log('a lone meme on its own question: its question goes, and comes back with it');
const C = born('Godwin hides a hoard under the altar');
for (const i of holders) sim.whisper(i, C.id, 3);
sim.retire(C.id, { latent: true });
check('its question left the talk', !sim.topics.some(t => t.id === C.topic) && sim.latentTopics?.[C.topic]);
sim.liftLatent();
check('no family: stays down', sim.baseClaims.get(C.id).latent && !sim.topics.some(t => t.id === C.topic));

console.log('lift: how much the family lifts');
const lifts = [];
for (const L of [0.2, 0.5, 1]) {
  MEME.lift = L; const D = born(`The reeve takes bribes ${L}`), E = child(`The reeve takes bribes from the mill ${L}`, D);
  for (const i of holders) sim.whisper(i, D.id, 3);
  sim.retire(D.id, { latent: true });
  for (const i of ad.slice(5, 15)) sim.whisper(i, E.id, 3);
  sim.liftLatent(); lifts.push(sim.baseClaims.get(D.id).lift ?? 0);
}
check('more lift, more pull', lifts[0] <= lifts[1] && lifts[1] <= lifts[2], lifts.map(x => x.toFixed(3)).join(' / '));
MEME.lift = 1;
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
