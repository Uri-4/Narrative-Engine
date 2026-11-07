// The planner without its reason (7 Nov, speed): planFreeStep writes `reason` (one sentence, what stands in the way) before
// `action`, and only the action is used. Without it: how many tokens are saved, and do the actions change? On the aims runs'
// recorded plan cases (the 4B's prompt, prompts4b-plan.js; no tuning, so every case is held out), each at two seeds, both arms.
// Prints a blind sample (a/b shuffled; the key at the end).   node tests/minds/noreason.mjs [--n=132] [--show=24]
// 7 Nov, the laptop, 264 plans a side: with 21.3 tokens out, 0.64 s a plan; without 9.7, 0.33 s (-55%); same action 175/264,
// as near as seed against seed (89/132). Blind read of 24 pairs (Claude): without better or level in 15; both off-aim actions
// ("sits quietly by the fire", "drives the wild hogs") were with-reason. Not adopted: the 4B planner prompt (E) is Uri's, tested.
import { readFileSync, readdirSync, writeFileSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const P = await import(R + 'prompts4b-plan.js');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
LLM.model = LLM.judgeModel = 'qwen3.5:4b'; LLM.cache = null;
const dir = new URL('../../runs/pod/aims/', import.meta.url).pathname;
const cases = readdirSync(dir).filter(f => f.endsWith('-cases.jsonl')).flatMap(f => readFileSync(dir + f, 'utf8').trim().split('\n').map(l => JSON.parse(l)))
  .filter(c => c.job === 'plan').slice(0, +arg('n', 132));
const withR = { type: 'object', properties: { reason: { type: 'string' }, action: { type: 'string' } }, required: ['reason', 'action'] };
const noR = { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] };
const strip = msgs => msgs.map(m => ({ ...m, content: m.content.replace(/reason: one sentence: what stands in the way, and what would get past it\.\n/, '') }));
const T = { with: { tok: 0, ms: 0 }, without: { tok: 0, ms: 0 } }, rows = [];
for (const c of cases) for (const seed of [1, 2]) {
  const got = {};
  for (const [arm, fmt, msgs] of [['with', withR, P.compose(c.facts)], ['without', noR, strip(P.compose(c.facts))]]) {
    const meta = {}, t0 = Date.now();
    const r = await generate(msgs, { format: fmt, temperature: 0.3, seed, max: 200, sample: P.sampling, meta });
    T[arm].ms += Date.now() - t0; T[arm].tok += meta.outTok || 0; got[arm] = (r?.action || '').trim();
  }
  rows.push({ aim: c.facts.aim, who: c.facts.name, seed, ...got }); process.stdout.write('.');
}
const words = s => new Set(s.toLowerCase().match(/[a-z']+/g) || []);
const names = (c, s) => (c.facts?.people || '').split('; ').map(p => p.split(' ')[0]).filter(n => n && s.includes(n));
let same = 0, sameSeed = 0, stops = { with: 0, without: 0 };
for (const r of rows) { if (r.with === r.without) same++; for (const a of ['with', 'without']) if (/^stop\b/i.test(r[a])) stops[a]++; }
for (let k = 0; k + 1 < rows.length; k += 2) if (rows[k].with === rows[k + 1].with) sameSeed++;
console.log(`\n${rows.length} plans each (${cases.length} cases x 2 seeds)`);
for (const [a, x] of Object.entries(T)) console.log(`${a.padEnd(8)} ${(x.tok / rows.length).toFixed(1)} tokens out, ${(x.ms / rows.length / 1000).toFixed(2)} s a plan, ${stops[a]} "stop"`);
console.log(`same action letter for letter: ${same}/${rows.length}; (the floor: with-reason, seed 1 against seed 2: ${sameSeed}/${rows.length / 2})`);
let flip = 11; const rnd = () => (flip = (flip * 48271) % 2147483647) / 2147483647;
const show = rows.filter((_, i) => i % 2 === 0).slice(0, +arg('show', 24));
const key = show.map((r, i) => { const s = rnd() < 0.5; console.log(`\n${i + 1}. ${r.who}, toward: ${r.aim}\n   a: ${s ? r.without : r.with}\n   b: ${s ? r.with : r.without}`); return s ? 'b' : 'a'; });
console.log(`\n(which is with-reason, case by case: ${key.join('')})`);
writeFileSync(new URL('../../runs/noreason.json', import.meta.url), JSON.stringify({ T, rows }));
