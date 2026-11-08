// Speculative decoding on llama-server (7 Nov): the claim reader mostly copies the line's words back, so drafts guessed from the
// prompt (n-gram lookup) or the model's own extra heads (MTP) should be cheap to accept. Same calls as llamasame.mjs, through
// LLM.llama (LLAMA, default http://127.0.0.1:11440), in order: seconds, tokens out, and the answers (to compare between servers).
// 7 Nov, the laptop (3050), 4 slots: plain 44 tok/s alone, 97 at 4 at once; ngram-mod 44 / 90, ngram-simple 46 / 86 (5-9% of drafts
// accepted: the reader copies too little word for word); draft-mtp: the 4B file has no MTP layers. Not adopted.
// 8 Nov, the laptop, llama-server 4 slots, 12 talks 4 at once, two rounds: BIRTH.claimPrompt plain 44.3 / 45.3 s (2,862 / 2,885 tokens),
// 'whole' 24.8 / 24.6 s (1,415 / 1,440): -45% in time under batching, as the tokens.   CP=whole node tests/pod/specbench.mjs <label>
//   node tests/pod/specbench.mjs <label> [--n=10] [--conc=1]   → runs/spec-<label>.json
import { readFileSync, writeFileSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const { PROMPTS } = await import(R + 'births.js');
const label = process.argv[2], arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
const n = +(arg('n') || 10), conc = +(arg('conc') || 1);
const { BIRTH } = await import(R + 'births.js'); if (process.env.CP) BIRTH.claimPrompt = process.env.CP;   // (CP=whole: the statements-only prompt)
LLM.model = LLM.judgeModel = 'qwen3.5:4b'; LLM.cache = null; LLM.llama = process.env.LLAMA || 'http://127.0.0.1:11440'; LLM.parallel = conc;
const here = new URL('.', import.meta.url).pathname;
const talks = JSON.parse(readFileSync(here + '../extractor/talks4b.json', 'utf8')).tune.slice(0, n);
await generate(PROMPTS.extractQuote(talks[0]), { temperature: 0, seed: 1, max: 20 });   // (warm)
const t0 = Date.now(), metas = talks.map(() => ({}));
const outs = await Promise.all(talks.map((d, k) => generate(PROMPTS.extractQuote(d), { temperature: 0, seed: 1, max: (BIRTH.claimPrompt === 'plain' ? 120 : 90) * d.split('\n').length, meta: metas[k] })));
const secs = (Date.now() - t0) / 1000, tok = metas.reduce((s, m) => s + (m.outTok || 0), 0);
console.log(`${label}: ${n} talks, ${conc} at once: ${secs.toFixed(1)} s, ${tok} tokens out, ${(tok / secs).toFixed(1)} tok/s`);
writeFileSync(here + `../../runs/spec-${label}.json`, JSON.stringify({ label, secs, tok, outs }));
