// The "did they say it?" check (births.js PROMPTS.said) on born claims labelled by hand (said.json). Needs Ollama.
//   node tests/extractor/said.mjs [--model=qwen2.5:7b] [--seeds=1]
import { readFileSync } from 'fs';
import { generate } from '../../src/llm.js';
const { cases } = JSON.parse(readFileSync(new URL('./said.json', import.meta.url)));
const model = process.argv.find(x => x.startsWith('--model='))?.split('=')[1];
const seeds = +(process.argv.find(x => x.startsWith('--seeds='))?.split('=')[1] || 1);
// (the prompt was in births.js PROMPTS.said; taken out 21 Oct when no model did well enough, kept here)
const PROMPTS = {
  // did the speaker say it? (21 Oct, tests/extractor/said.mjs: on 60 born claims from t6-t8 the extractor turned 14-28% around
  // ("I'm not as talkative as usual" → "Ceolwulf talks much"), put them on someone else, made a fact of a question ("Witchcraft?"
  // → "Hild practices witchcraft") or made them up)
  said: (claim, line, before) => [{ role: 'user', content: `In a medieval village:\n${before ? before + '\n' : ''}${line}\n\n` +
    `Someone noted down what ${line.split(':')[0]} said in that last line as: "${claim}"\n\n` +
    `Notes are short and loose, and that is fine. Answer true unless one of these is so: the line says the opposite; the note puts it ` +
    `on a different person than the line does; the line only asks it as a question; or nothing in the line supports it at all.` }],
};
const FORMAT = { type: 'object', properties: { said: { type: 'boolean' } }, required: ['said'] };
let caught = 0, dropped = 0; const bad = cases.filter(c => !c.said).length * seeds, good = cases.filter(c => c.said).length * seeds;
for (const c of cases) for (let s = 0; s < seeds; s++) {
  const r = await generate(PROMPTS.said(c.claim, c.line, c.before), { format: FORMAT, temperature: 0, seed: s, ...(model ? { model } : {}) });
  if (!c.said && r?.said === false) caught++;
  if (c.said && r?.said === false) { dropped++; console.log(`  dropped a good one: ${c.claim}  ← ${c.line.slice(0, 120)}`); }
  if (!c.said && r?.said !== false) console.log(`  let through: ${c.claim}  ← ${c.line.slice(0, 120)}`);
}
console.log(`${model || 'default'}: caught ${caught}/${bad} made-up claims, dropped ${dropped}/${good} real ones`);
