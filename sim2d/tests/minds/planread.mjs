// Reading a spoken plan (minds.js readMind) on real talks labelled by hand (plans.json; harvest-plans.py). Needs Ollama.
//   node tests/minds/planread.mjs [--seeds=2]
// Scores: a plan read where there is one (with its aim), none where there isn't; borderline cases are shown, not scored.
import { readFileSync } from 'fs';
import { readMind, MIND } from '../../src/minds.js';
if (process.env.BEFORE) MIND.declareBefore = true;   // (the plan phrase just before the copied words also counts: a TEST)
const { cases: all } = JSON.parse(readFileSync(new URL('./plans.json', import.meta.url)));
// --half=even|odd: score half the cases only (the other half held back from tuning)
const half = process.argv.find(x => x.startsWith('--half='))?.split('=')[1], cases = all.map((c, i) => ({ ...c, i })).filter(c => !half || c.i % 2 === (half === 'odd' ? 1 : 0));
const seeds = +(process.argv.find(x => x.startsWith('--seeds='))?.split('=')[1] || 2);
let hit = 0, miss = 0, falseAim = 0, right = 0, n = 0;
for (const c of cases) { const i = c.i; for (let s = 0; s < seeds; s++) {
  const r = await readMind(c.who, c.lines, { names: c.names, seed: s });
  const aim = r?.aim || null;
  if (c.plan === true) { n++; if (aim) { hit++; right++; } else miss++; }
  else if (c.plan === false) { n++; if (aim) falseAim++; else right++; }
  const mark = c.plan === null ? '·' : !!aim === c.plan ? 'ok' : '✗';
  if (mark !== 'ok' || c.plan) console.log(`${mark} ${i} ${c.who}: ${JSON.stringify(aim)}  (quote ${JSON.stringify(r?.quote)})`);
} }
const plans = cases.filter(c => c.plan === true).length * seeds, non = cases.filter(c => c.plan === false).length * seeds;
console.log(`${right}/${n} right: plans read ${hit}/${plans}, aims where there's no plan ${falseAim}/${non}`);
