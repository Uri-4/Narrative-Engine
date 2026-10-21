// The "did they say it?" check by meaning alone (mxbai, no model call): how near a claim lies to the speaker's own line,
// against the line before it. On said.json.   node tests/extractor/said-embed.mjs
import { readFileSync } from 'fs';
import { embed } from '../../src/llm.js';
const model = process.argv.find(x => x.startsWith('--model='))?.split('=')[1] || 'mxbai-embed-large';
const { cases } = JSON.parse(readFileSync(new URL('./said.json', import.meta.url)));
const cos = (a, b) => { const n = x => Math.hypot(...x); return a.reduce((s, x, i) => s + x * b[i], 0) / n(a) / n(b); };
const strip = l => l.replace(/^[^:]+:\s*/, '');
const rows = [];
for (const c of cases) {
  const v = await embed([c.claim, strip(c.line), c.before ? strip(c.before) : ''], model);
  const own = cos(v[0], v[1]), other = c.before ? cos(v[0], v[2]) : 0;
  rows.push({ said: c.said, own, other, claim: c.claim });
}
rows.sort((a, b) => a.own - b.own);
for (const r of rows) console.log(`${r.said ? '   said' : 'UNSAID'}  own ${r.own.toFixed(2)}  before ${r.other.toFixed(2)}  ${r.claim.slice(0, 80)}`);
// best single bar on own, and on own - other
for (const [name, f] of [['own', r => r.own], ['own - before', r => r.own - r.other]]) {
  let best = null;
  for (const t of [...new Set(rows.map(f))].sort((a, b) => a - b)) {
    const caught = rows.filter(r => !r.said && f(r) < t).length, dropped = rows.filter(r => r.said && f(r) < t).length;
    if (!best || caught - dropped > best.caught - best.dropped) best = { t, caught, dropped };
  }
  console.log(`${name}: bar ${best.t.toFixed(2)} catches ${best.caught}/${rows.filter(r => !r.said).length}, drops ${best.dropped}/${rows.filter(r => r.said).length}`);
}
