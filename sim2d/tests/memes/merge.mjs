// Tighter merging (PLAN-merge.md): on the labelled pairs, each bar (childAt) with the judge given a fourth answer, "a different
// story"; the judge as now (three answers) at 0.78 for comparison. Each pair asked once per judge; a pair under the bar is "other".
//   node tests/memes/merge.mjs [--tiny]
import { readFileSync, writeFileSync } from 'fs';
import { Dups } from '../../src/catalogue.js';
import { BIRTH } from '../../src/births.js';
import { generate } from '../../src/llm.js';
const tiny = process.argv.includes('--tiny');
const load = f => JSON.parse(readFileSync(new URL(f, import.meta.url))).pairs;
let pairs = [...load('./pairs.json'), ...load('./pairs-busy.json')];
if (tiny) pairs = pairs.filter((_, i) => i % 20 === 0);
const names = ['Beorn', 'Wigmund', 'Osgyth', 'Hereswith', 'Wilfrith', 'Aldred', 'Aelfwynn', 'Wulfstan', 'Edric', 'Hild', 'Godgifu', 'Oswin', 'Brihtric', 'Wulfric', 'Godwin',
  'Wynflaed', 'Ealhswith', 'Wulfrun', 'Eadburh', 'Leofrun', 'Dunstan', 'Bebba', 'Saethryth', 'Werburh', 'Hereward', 'Ceolwulf', 'Edgar', 'Wulfhere', 'Herve', 'Sigeric', 'Wat', 'Ceolwulf', 'Cyneburh', 'Eadric'];
const dups = new Dups({ agents: names.map(n => ({ name: `${n} X` })) }, BIRTH.dupEmbed);
const ask = (a, b, four) => generate([{ role: 'user', content: `A: "${a}"\nB: "${b}"\n\n` + (four
  ? `Is B the same story as A: the same charge or happening, about the same one? stakes: "same" if B only rewords A, "higher" if B tells A's story but makes it more serious, "lower" if less serious, "different" if B is another story.`
  : `B retells A. stakes: "higher" if B makes it more serious than A, "lower" if less serious, "same" if B only rewords A.`) }],
  { format: { type: 'object', properties: { stakes: { type: 'string', enum: four ? ['same', 'higher', 'lower', 'different'] : ['same', 'higher', 'lower'] } }, required: ['stakes'] }, temperature: 0, model: 'qwen2.5:7b' });
const rows = [];
for (const [a, b, rel] of pairs) {
  const d = await dups.nearest({ list: () => [{ id: 'a', label: a }], dups }, b);
  const score = d?.score ?? 0, named = !!d?.namedOver;
  rows.push({ a, b, rel, score, named, j3: score >= 0.6 && !named ? (await ask(a, b, false))?.stakes : null, j4: score >= 0.6 && !named ? (await ask(a, b, true))?.stakes : null });
}
const asRel = s => ({ same: 'same', higher: 'sharper', lower: 'softer', different: 'other' })[s] ?? 'other';
const fam = r => r !== 'other';
function score(bar, j) {
  const got = rows.map(r => r.score < bar ? 'other' : r.named ? 'sharper' : asRel(r[j]));
  const right = rows.filter((r, i) => fam(r.rel) === fam(got[i])).length, wrong = rows.filter((r, i) => !fam(r.rel) && fam(got[i])).length;
  const missed = rows.filter((r, i) => fam(r.rel) && !fam(got[i])).length, asked = rows.filter(r => r.score >= bar && !r.named).length;
  return { bar, judge: j, right, wrong, missed, sameMerged: rows.filter((r, i) => r.rel === 'same' && got[i] === 'same').length, asked, score: right - 2 * wrong, got };
}
const res = [score(0.78, 'j3'), ...[0.78, 0.7, 0.65, 0.6].map(b => score(b, 'j4'))];
console.log(`${rows.length} pairs (family ${rows.filter(r => fam(r.rel)).length}, of which same ${rows.filter(r => r.rel === 'same').length}):`);
for (const r of res) console.log(`  bar ${r.bar} judge ${r.judge === 'j3' ? 'now (3)' : 'four'}: family right ${r.right}/${rows.length}, wrongly joined ${r.wrong}, retellings missed ${r.missed}, same merged ${r.sameMerged}, asked ${r.asked} · score ${r.score}`);
const best = res.slice(1).sort((x, y) => y.score - x.score || y.bar - x.bar)[0];
console.log(`chosen (PLAN-merge.md rule): bar ${best.bar}`);
for (const [i, r] of rows.entries()) if (fam(r.rel) !== fam(best.got[i])) console.log(`  ${r.rel.padEnd(7)} → ${best.got[i].padEnd(7)} ${r.score.toFixed(2)}  ${r.a} || ${r.b}`);
writeFileSync('runs/merge.json', JSON.stringify(rows, null, 1));
