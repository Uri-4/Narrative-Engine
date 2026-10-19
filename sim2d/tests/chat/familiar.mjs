// Familiarity with the player (familiar.js), no model: grows with friendly talk, not with offence, fades, and softens
// their wariness toward you.  node tests/chat/familiar.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { FAMILIAR, familiarity, towardYou, noteChat, fadeFamiliar, familiarText } from '../../src/familiar.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
const s = new Sim({ seed: 13, scenario: LORE_RICH, pop: { adults: 3 } });
const [w] = s.agents.filter(a => a.role !== 'child').sort((p, q) => s.dispositions[q.id].wariness - s.dispositions[p.id].wariness);
const w0 = towardYou(s, w.id).wariness;
for (let i = 0; i < 6; i++) noteChat(s, w.id, false);
check('six friendly talks: they know you', familiarity(s, w.id) > FAMILIAR.some, familiarity(s, w.id).toFixed(2));
check('and are less wary of you', towardYou(s, w.id).wariness < w0, `${w0.toFixed(2)} → ${towardYou(s, w.id).wariness.toFixed(2)}`);
check('their own trait is unchanged', s.dispositions[w.id].wariness === w0);
check('it is in their prompt, plainly', /know this stranger/.test(familiarText(s, w.id)), familiarText(s, w.id));
const f0 = familiarity(s, w.id); noteChat(s, w.id, true);
check('an offending talk teaches them nothing good', familiarity(s, w.id) === f0);
for (let i = 0; i < 10; i++) fadeFamiliar(s);
check('stay away and it fades', familiarity(s, w.id) < f0, familiarity(s, w.id).toFixed(2));
console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
