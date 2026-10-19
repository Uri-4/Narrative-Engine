// Meme families on the labelled pairs (pairs.json): is B the same meme as A (merged), a child (sharper / softer / a
// variant), or another meme? The catalogue's own check (catalogue.js Dups) and memes.js childOf. Needs Ollama (mxbai).
//   node tests/memes/children.mjs
import { readFileSync } from 'fs';
import { Dups } from '../../src/catalogue.js';
import { BIRTH } from '../../src/births.js';
import { MEME, childOf } from '../../src/memes.js';
const { pairs } = JSON.parse(readFileSync(new URL('./pairs.json', import.meta.url)));
const names = ['Beorn', 'Wigmund', 'Osgyth', 'Hereswith', 'Wilfrith', 'Aldred', 'Aelfwynn', 'Wulfstan', 'Edric', 'Hild', 'Godgifu', 'Oswin', 'Brihtric', 'Wulfric', 'Godwin',
  'Wynflaed', 'Ealhswith', 'Wulfrun', 'Eadburh', 'Leofrun', 'Dunstan', 'Bebba', 'Saethryth', 'Werburh', 'Hereward', 'Ceolwulf', 'Edgar', 'Wulfhere', 'Herve', 'Sigeric', 'Wat'];
const sim = { agents: names.map(n => ({ name: `${n} X` })) };
const dups = new Dups(sim, BIRTH.dupEmbed);
const rows = [];
for (const [a, b, rel] of pairs) {
  const cat = { list: () => [{ id: 'a', label: a }], dups }, d = await dups.nearest(cat, b);
  const got = !d ? 'other' : d.score >= BIRTH.dupAt ? 'same' : (await childOf(cat, { label: b }, d))?.rel ?? 'other';
  rows.push({ a, b, rel, got, score: d?.score });
}
const fam = r => r !== 'other', child = r => r === 'sharper' || r === 'softer' || r === 'variant';
const famOk = rows.filter(r => fam(r.rel) === fam(r.got)).length, wrongJoin = rows.filter(r => !fam(r.rel) && fam(r.got)).length;
const kids = rows.filter(r => r.rel === 'sharper' || r.rel === 'softer'), kidsFound = kids.filter(r => fam(r.got)), dirOk = kidsFound.filter(r => r.got === r.rel);
console.log(`meme family right ${famOk}/${rows.length} (wrongly joined ${wrongJoin}) · child pairs kept in the family ${kidsFound.length}/${kids.length}, ` +
  `direction right on ${dirOk.length} of those · of the true children, merged as the same ${kids.filter(r => r.got === 'same').length}`);
for (const r of rows.filter(r => r.rel !== r.got && !(r.rel === 'same' && r.got === 'same'))) console.log(`  ${r.rel.padEnd(7)} → ${r.got.padEnd(7)} ${r.score?.toFixed(2) ?? '-'}  ${r.a} || ${r.b}`);
