// The catalogue's duplicate check (catalogue.js Dups) on the labelled pairs: is B taken for A's meme? Needs Ollama (mxbai).
//   node tests/memes/dups.mjs
import { readFileSync } from 'fs';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Dups } from '../../src/catalogue.js';
import { BIRTH } from '../../src/births.js';
const { pairs } = JSON.parse(readFileSync(new URL('./pairs.json', import.meta.url)));
// the w21 village's names (the pairs come from it), so the same-subject check knows who is who
const names = ['Beorn', 'Wigmund', 'Osgyth', 'Hereswith', 'Wilfrith', 'Aldred', 'Aelfwynn', 'Wulfstan', 'Edric', 'Hild', 'Godgifu', 'Oswin', 'Brihtric', 'Wulfric', 'Godwin',
  'Wynflaed', 'Ealhswith', 'Wulfrun', 'Eadburh', 'Leofrun', 'Dunstan', 'Bebba', 'Saethryth', 'Werburh', 'Hereward', 'Ceolwulf', 'Edgar', 'Wulfhere', 'Herve', 'Sigeric'];
const sim = { agents: names.map(n => ({ name: `${n} X` })) };
let ok = 0, wrong = 0, miss = 0;
for (const [a, b, rel] of pairs) {
  const d = new Dups(sim, BIRTH.dupEmbed), cat = { list: () => [{ id: 'a', label: a }] };
  const r = await d.nearest(cat, b), joined = !!r && r.score >= BIRTH.dupAt, fam = rel !== 'other';
  if (joined === fam) ok++; else if (joined) wrong++; else miss++;
}
console.log(`${BIRTH.dupEmbed} @${BIRTH.dupAt}: ${ok}/${pairs.length} right, wrongly joined ${wrong}, missed ${miss}`);
process.exit(wrong > 2 ? 1 : 0);
