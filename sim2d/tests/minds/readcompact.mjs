// 7 Nov (pod speed): an n-gram drafts test on these JSON calls (60 plan reads, laptop llama-server): plain 37 tok/s alone, 61 at 4;
// ngram-mod 37 / 60, 5% of drafts taken; ngram-simple drafted nothing. Field names forced by the schema are not guessed from context.
// The mind read in short field names (MIND.readCompact, 7 Nov, pod speed) against the long ones, through the existing tests on the 4B:
// bench.mjs reads (feeling, means to act, needs others, marked in cases.json) and planread.mjs (a plan read where there is one, held-out
// half by --half). Prints their scores and the tokens the model wrote.   COMPACT=1 node tests/minds/readcompact.mjs reads|plans [args]
const { LLM } = await import('../../src/llm.js'); const { MIND } = await import('../../src/minds.js');
LLM.model = LLM.judgeModel = 'qwen3.5:4b'; LLM.cache = null; if (process.env.LEAN) MIND.readLean = true; MIND.readCompact = process.env.COMPACT === '1' ? true : process.env.COMPACT === 'names' ? 'names' : false;
let tok = 0, calls = 0, errs = 0; const f0 = globalThis.fetch;
globalThis.fetch = async (...a) => { const r = await f0(...a); r.clone().json().then(j => { if (j?.eval_count != null) { tok += j.eval_count; calls++; } else if (j?.error) errs++; }).catch(() => {}); return r; };
const [what, ...rest] = process.argv.slice(2);
process.argv = [process.argv[0], 'x', ...(what === 'reads' ? ['reads'] : []), ...rest];
await import(what === 'reads' ? './bench.mjs' : './planread.mjs');
await new Promise(r => setTimeout(r, 500));
console.log(`${MIND.readLean ? 'lean ' : ''}${MIND.readCompact === 'names' ? 'names' : MIND.readCompact ? 'compact' : 'long'}: ${calls} calls, ${tok} tokens out, ${(tok / calls).toFixed(1)} a call${errs ? `, ${errs} ERRORS (the scores are void)` : ''}`);
