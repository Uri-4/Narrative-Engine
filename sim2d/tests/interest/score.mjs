// The gossip check against the hand marks (tests/interest/marks.json): the model's check (narrow: blame or secret;
// wide: + heart or stakes), and a classifier on embeddings scored on marks it wasn't fitted to (leave one out).
//   node tests/interest/score.mjs [--embed=mxbai-embed-large] [--llm]
import { readFileSync } from 'fs';
import { generate } from '../../src/llm.js';
import { PROMPTS } from '../../src/births.js';
const marks = JSON.parse(readFileSync(new URL('./marks.json', import.meta.url))), y = marks.map(m => m.mine === 'interesting');
const EMB = process.argv.find(a => a.startsWith('--embed='))?.split('=')[1] || 'mxbai-embed-large';
const embed = async t => { const r = await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model: EMB, input: t.map(x => (EMB.startsWith('nomic') ? 'classification: ' : '') + x) }) }).then(r => r.json());
  return r.embeddings.map(e => { const m = Math.hypot(...e); return e.map(x => x / m); }); };
const right = got => got.filter((g, i) => g === y[i]).length;
const report = (name, got) => console.log(`${name.padEnd(36)} ${right(got)}/48  (kept ${got.filter((g, i) => g && y[i]).length} of 26 interesting, let ${got.filter((g, i) => g && !y[i]).length} of 22 dull through)`);
const X = await embed(marks.map(m => m.label));
// logistic regression, plain gradient descent (L2), leave one out
function fit(Xs, ys, l2 = 0.01, steps = 400, lr = 0.5) { const d = Xs[0].length; let w = new Array(d).fill(0), b = 0;
  for (let s = 0; s < steps; s++) { const gw = new Array(d).fill(0); let gb = 0;
    Xs.forEach((x, i) => { const p = 1 / (1 + Math.exp(-(x.reduce((t, v, k) => t + v * w[k], b)))), e = p - (ys[i] ? 1 : 0); for (let k = 0; k < d; k++) gw[k] += e * x[k]; gb += e; });
    for (let k = 0; k < d; k++) w[k] -= lr * (gw[k] / Xs.length + l2 * w[k]); b -= lr * gb / Xs.length; }
  return x => 1 / (1 + Math.exp(-(x.reduce((t, v, k) => t + v * w[k], b)))); }
for (const l2 of [0.001, 0.01, 0.1]) report(`${EMB} logistic (l2 ${l2}), held out`, X.map((x, i) => fit(X.filter((_, j) => j !== i), y.filter((_, j) => j !== i), l2)(x) >= 0.5));
// nearest neighbours, held out
for (const k of [3, 5, 7]) report(`${EMB} ${k} nearest, held out`, X.map((x, i) => { const n = X.map((z, j) => [j, j === i ? -9 : z.reduce((t, v, q) => t + v * x[q], 0)]).sort((a, b) => b[1] - a[1]).slice(0, k); return n.filter(([j]) => y[j]).length * 2 > k; }));
if (process.argv.includes('--llm')) {
  const G = { type: 'object', properties: { blames: { type: 'boolean' }, secret: { type: 'boolean' }, heart: { type: 'boolean' }, stakes: { type: 'boolean' } }, required: ['blames', 'secret', 'heart', 'stakes'] };
  const r = await Promise.all(marks.map(m => generate(PROMPTS.gossip(m.label), { format: G, temperature: 0 })));
  report('3B narrow (blame or secret)', r.map(g => !g || !!(g.blames || g.secret)));
  report('3B wide (+ heart or stakes, now)', r.map(g => !g || !!(g.blames || g.secret || g.heart || g.stakes)));
}
