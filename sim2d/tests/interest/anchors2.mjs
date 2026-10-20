// More charge anchors and methods against the hand marks (marks.json, tentative; Uri, 20 Oct: "test more anchor words and
// methods"). Score: the share of (interesting, dull) pairs ranked the right way round (50 = chance). Needs Ollama.
//   node tests/interest/anchors2.mjs            (embeddings: mxbai; the 3B rating with RATE=1)
// Methods:
//   max      nearest anchor minus the mild anchor (what memes.js does)
//   mean     mean over the anchors minus mild
//   fit-loo  the direction from the dull marks' centre to the interesting ones', each mark scored with itself left out
//            (learned from the marks: the most it could get, not an anchor set)
//   knn-loo  share of interesting among the 7 nearest other marks
//   rate     the 3B asked how much the village would care, 0-10 (RATE=1)
import { readFileSync } from 'fs';
// MARKS=marks700.json: the 700 marked by the rule Uri dialled in (20 Oct); unsure ones left out
const marks = JSON.parse(readFileSync(new URL('./' + (process.env.MARKS || 'marks.json'), import.meta.url))).filter(m => (m.mark ?? m.mine) !== 'unsure'), y = marks.map(m => (m.mark ?? m.mine) === 'interesting');
const MODEL = process.env.MODEL || 'mxbai-embed-large';
const emb = async t => { const r = await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model: MODEL, input: t }) }); return (await r.json()).embeddings; };
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const auc = s => { let ok = 0, n = 0; s.forEach((a, i) => s.forEach((b, j) => { if (y[i] && !y[j]) { n++; ok += a > b ? 1 : a === b ? 0.5 : 0; } })); return ok / n; };
const pct = s => `${(auc(s) * 100).toFixed(0)}%`;

const A = {
  wrong: 'a cruel, wicked, ruinous wrong', danger: 'a deadly danger, people in terror', love: 'love and longing, a broken heart',
  ambition: 'ambition, a chance to rise above others', pride: 'pride and honour, shame and disgrace',
  betrayal: 'a betrayal by someone trusted', secret: 'a hidden secret, a scandal', theft: 'theft and cheating, someone robbed',
  injustice: 'an injustice, the powerful taking from the poor', power: 'a struggle for power and standing',
  feud: 'a feud between neighbours, bad blood', revenge: 'revenge, settling a score', accusation: 'an accusation, someone blamed',
  want: 'hunger and want, a hard winter coming', money: 'debts and money owed', lord: 'what the lord does to his people',
  trouble: 'trouble brewing in the village', change: 'something changing that affects everyone',
};
const mild = 'a small, harmless, ordinary matter';
const SETS = {
  'now (wrong+danger+love)': ['wrong', 'danger', 'love'],
  ...Object.fromEntries(Object.keys(A).map(k => [k, [k]])),
  'conflict (betrayal+theft+injustice+feud+accusation)': ['betrayal', 'theft', 'injustice', 'feud', 'accusation'],
  'power (injustice+power+lord+ambition)': ['injustice', 'power', 'lord', 'ambition'],
  'stakes (want+money+change+trouble)': ['want', 'money', 'change', 'trouble'],
  'wrong+ambition+injustice+trouble': ['wrong', 'ambition', 'injustice', 'trouble'],
  'people acts (revenge+theft+betrayal+accusation)': ['revenge', 'theft', 'betrayal', 'accusation'],
  'people acts + ambition': ['revenge', 'theft', 'betrayal', 'accusation', 'ambition'],
  'revenge+ambition': ['revenge', 'ambition'],
};

const X = await emb(marks.map(m => m.label)), keys = Object.keys(A), AV = Object.fromEntries((await emb(keys.map(k => A[k]))).map((v, i) => [keys[i], v])), [M] = await emb([mild]);
const rows = [];
for (const [name, ks] of Object.entries(SETS)) {
  const mx = X.map(v => Math.max(...ks.map(k => cos(v, AV[k]))) - cos(v, M)), mn = X.map(v => ks.reduce((s, k) => s + cos(v, AV[k]), 0) / ks.length - cos(v, M));
  rows.push([name, auc(mx), auc(mn)]);
}
rows.sort((a, b) => b[1] - a[1]);
console.log(`${MODEL}: anchor set · max · mean (50 = chance)`);
for (const [n, a, b] of rows) console.log(`  ${n.padEnd(52)} ${(a * 100).toFixed(0).padStart(3)}%  ${(b * 100).toFixed(0).padStart(3)}%`);

// learned from the marks, each left out in turn: the ceiling for an embedding score
const fit = X.map((v, i) => { const c = (want) => { const xs = X.filter((_, j) => j !== i && y[j] === want); return xs[0].map((_, d) => xs.reduce((s, x) => s + x[d], 0) / xs.length); };
  const hi = c(true), lo = c(false); return cos(v, hi) - cos(v, lo); });
const knn = X.map((v, i) => { const near = X.map((w, j) => [j, cos(v, w)]).filter(([j]) => j !== i).sort((p, q) => q[1] - p[1]).slice(0, 7); return near.filter(([j]) => y[j]).length / 7; });
console.log(`  fit-loo (learned direction, left out)                 ${pct(fit)}`);
console.log(`  knn-loo (7 nearest marks)                             ${pct(knn)}`);

if (process.env.RATE) {
  const FMT = { type: 'object', properties: { care: { type: 'integer' } }, required: ['care'] };
  const rate = [];
  for (const m of marks) {
    const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', body: JSON.stringify({ model: 'llama3.2:3b', stream: false, format: FMT, options: { temperature: 0, seed: 1 },
      messages: [{ role: 'user', content: `In a small medieval village, someone says: "${m.label}"\nHow much would the villagers care about this and keep talking about it, from 0 (not at all) to 10 (everyone would talk of nothing else)? care:` }] }) });
    try { rate.push(JSON.parse((await r.json()).message.content).care); } catch { rate.push(5); }
  }
  console.log(`  rate (3B, "how much would they care", 0-10)           ${pct(rate)}`);
}
