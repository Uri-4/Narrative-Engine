// Does llama-server (LLM.llama) answer as Ollama does? The same calls through both at temperature 0, seeded: the 4B's group
// ask (src/prompts4b-group.js, a schema) on recorded personal cases, and the claim reader (births.js extractQuote, free text) on
// the 4B's own talks (tests/extractor/talks4b.json). Counts answers the same letter for letter, and prompt tokens the same (the
// prompt put as Ollama puts it). Needs Ollama (OLLAMA, default localhost:11434) and llama-server (LLAMA, default
// http://127.0.0.1:11497) on the same model file.   node tests/pod/llamasame.mjs [--n=10]   (SELF=1: Ollama against itself, the floor)
import { readFileSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const { PROMPTS } = await import(R + 'births.js');
const G = await import(R + 'prompts4b-group.js');
const n = +((process.argv.find(a => a.startsWith('--n=')) || '').slice(4) || 10);
LLM.model = LLM.judgeModel = 'qwen3.5:4b'; LLM.cache = null; LLM.url = (process.env.OLLAMA || 'http://localhost:11434') + '/api/chat';
const here = new URL('.', import.meta.url).pathname;
const cases = readFileSync(here + '../../runs/pod/aims/aims-s5-cases.jsonl', 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(x => x.job === 'personal').slice(0, n);
const talks = JSON.parse(readFileSync(here + '../extractor/talks4b.json', 'utf8')).tune.slice(0, n);
const calls = [...cases.map(c => [G.compose(c.facts), { format: G.format, temperature: 0, seed: 1, max: 80 }]),
  ...talks.map(d => [PROMPTS.extractQuote(d), { temperature: 0, seed: 1, max: 120 * d.split('\n').length }])];
// two passes, Ollama's first, then its copy let go (a 6 GB card holds one 4B and the vision part beside it, not two): LLAMA_CMD,
// if set, is how llama-server is started between them (it is killed after)
const run = async (ll, metas) => { const out = []; for (const [msgs, o] of calls) { LLM.llama = ll; const m = {}; out.push(await generate(msgs, { ...o, meta: m })); metas.push(m); process.stdout.write('.'); } return out; };
const ma = [], mb = [], xs = await run(null, ma);
let srv = null;
if (!process.env.SELF) {
  await fetch(LLM.url.replace(/chat$/, 'generate'), { method: 'POST', body: JSON.stringify({ model: LLM.model, keep_alive: 0 }) });
  if (process.env.LLAMA_CMD) { const { spawn } = await import('child_process'); srv = spawn('bash', ['-c', process.env.LLAMA_CMD], { stdio: 'ignore', detached: true });
    for (let i = 0; i < 90; i++) { try { if ((await fetch((process.env.LLAMA || 'http://127.0.0.1:11497') + '/health').then(r => r.text())).includes('ok')) break; } catch {} await new Promise(r => setTimeout(r, 1000)); } }
}
const ys = await run(process.env.SELF ? null : process.env.LLAMA || 'http://127.0.0.1:11497', mb);
if (srv) process.kill(-srv.pid);
let same = 0, tokSame = 0; const diff = [];
xs.forEach((x, k) => { const sx = JSON.stringify(x), sy = JSON.stringify(ys[k]);
  if (sx === sy) same++; else diff.push(`ollama:  ${sx.slice(0, 160)}\nllama:   ${sy.slice(0, 160)}`);
  if (ma[k].inTok === mb[k].inTok) tokSame++; else diff.push(`prompt tokens ${ma[k].inTok} against ${mb[k].inTok}`); });
console.log(`\n${calls.length} calls: ${same} answers the same, ${tokSame} prompts the same length\n` + diff.slice(0, 12).join('\n'));
process.exit(same === calls.length ? 0 : 1);
