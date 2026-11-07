// BIRTH.agreeLean (7 Nov, pod speed) against the full agreement read on the 4B: agreements.mjs (written talks with a known answer,
// then the 40 voiced talks of talks4b.json, every agreement found shown) and the tokens the model wrote.   LEAN=1 node tests/extractor/agreelean.mjs
const { LLM } = await import('../../src/llm.js'); const { BIRTH } = await import('../../src/births.js'); const { MIND } = await import('../../src/minds.js');
LLM.model = LLM.judgeModel = MIND.planModel = 'qwen3.5:4b'; LLM.cache = null; BIRTH.agreeLean = !!process.env.LEAN;
let tok = 0, calls = 0, errs = 0; const f0 = globalThis.fetch;
globalThis.fetch = async (...a) => { const r = await f0(...a); r.clone().json().then(j => { if (j?.eval_count != null) { tok += j.eval_count; calls++; } else if (j?.error) errs++; }).catch(() => {}); return r; };
process.argv = [process.argv[0], 'x', '40'];
await import('./agreements.mjs');
await new Promise(r => setTimeout(r, 500));
console.log(`${BIRTH.agreeLean ? 'lean' : 'full'}: ${calls} calls, ${tok} tokens out, ${(tok / calls).toFixed(1)} a call${errs ? `, ${errs} ERRORS (void)` : ''}`);
