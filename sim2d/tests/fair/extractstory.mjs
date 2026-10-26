// The extractor by story function (tests/fair/PLAN.md, 26 Oct). Each arm's prompt on the 3B, its answer through the sim's own guard
// (births.js quoted: the words in the line, meaning what the statement says), on the lines of talks already voiced (talk4b files).
// Per line: kept (the statement and its quote) or dropped (none, or the guard's reason). Gist (gistStep) is left out: it rewords
// what is kept and is the same for every arm.
//   node tests/fair/extractstory.mjs <arm: r0 | path to a prompt module (export compose(dialogue))> <talk4b json>... --tag=x [--model=m]
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const { PROMPTS, quoted } = await import('../../src/births.js'); const { generate, LLM } = await import('../../src/llm.js');
const [arm, ...rest] = process.argv.slice(2), files = rest.filter(a => !a.startsWith('--')), tag = rest.find(a => a.startsWith('--tag='))?.slice(6) || arm;
const compose = arm === 'r0' ? PROMPTS.extractQuote : (await import(new URL(arm, `file://${process.cwd()}/`).href)).compose;
LLM.model = rest.find(a => a.startsWith('--model='))?.slice(8) || 'llama3.2:3b';   // (--model=qwen3.5:4b: the 4B as extractor, on the same prompt)
const sim = { agents: [], baseClaims: { get: () => null } }, out = [];
let ms = 0, calls = 0;
for (const f of files) for (const r of JSON.parse(readFileSync(f, 'utf8'))) {
  if (!r.lines?.length) continue;
  const dialogue = r.lines.join('\n'), t0 = Date.now();
  const raw = await generate(compose(dialogue), { temperature: 0.1, max: 120 * r.lines.length }); ms += Date.now() - t0; calls++;
  const unsaid = [], got = raw ? await quoted(sim, { dialogue }, raw, unsaid) : { lines: [] };
  r.lines.forEach((l, i) => { const k = got.lines.find(x => x.line === i + 1), u = unsaid.find(x => x.line === i + 1);
    out.push({ src: f.split('/').pop().replace('.json', ''), k: r.k, i, line: l, kept: k ? { claim: k.claim, quote: k.quote } : null, dropped: k ? null : u ? u.why : 'none' }); });
  process.stdout.write('.');
}
mkdirSync('runs/fair/extract', { recursive: true }); writeFileSync(`runs/fair/extract/${tag}.json`, JSON.stringify(out, null, 1));
console.log(`\n${tag}: ${calls} talks, ${out.length} lines · kept ${out.filter(x => x.kept).length} · guard dropped ${out.filter(x => x.dropped && x.dropped !== 'none').length} · ${(ms / calls / 1000).toFixed(1)} s a call`);
