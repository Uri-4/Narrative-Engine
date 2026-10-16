// Where an LLM call's time goes: model load, reading the prompt, writing the answer. Replays real dialogues from a run.
//   node tests/chat/probe-calls.mjs runs/x.json [how many talks]
import { readFileSync } from 'fs';
import { PROMPTS, EXTRACT } from '../../src/births.js';
const r = JSON.parse(readFileSync(process.argv[2], 'utf8')), N = Number(process.argv[3] || 4);
const GIST = { type: 'object', properties: { gist: { type: 'string' } }, required: ['gist'] };
const call = async (messages, format) => {
  const t0 = Date.now();
  const j = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', body: JSON.stringify({ model: 'llama3.2:3b', stream: false, messages, format, options: { temperature: 0, seed: 1 } }) }).then(r => r.json());
  return { wall: Date.now() - t0, load: j.load_duration / 1e6 | 0, pIn: j.prompt_eval_count, pMs: j.prompt_eval_duration / 1e6 | 0, out: j.eval_count, oMs: j.eval_duration / 1e6 | 0, text: j.message.content };
};
const emb = async () => { const t0 = Date.now(); await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model: 'nomic-embed-text', input: ['a', 'b'] }) }); return Date.now() - t0; };
for (const t of r.talks.filter(t => t.dialogue).slice(0, N)) {
  const x = await call(PROMPTS.extract(null, null, null, null, t.dialogue), EXTRACT);
  console.log('extract', JSON.stringify({ ...x, text: x.text.slice(0, 300) }));
  console.log('embed ms', await emb());
  const c = t.candidates?.[0]; if (!c) continue;
  console.log('gist   ', JSON.stringify(await call(PROMPTS.gist(c.full || c.label), GIST)));
}
