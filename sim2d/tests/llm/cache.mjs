// Model answers kept (llm.js LLM.cache): a seeded call asked again is answered from it, an unseeded one (your chats) never;
// embeddings text by text; a failed call isn't kept; and on disk (births-headless --cache) a rerun of the same seed asks the
// model nothing it asked before and comes out the same. A stand-in server. No LLM.
// node tests/llm/cache.mjs
import http from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { LLM, generate, embed } from '../../src/llm.js';
let asked = [], fail = false;
const fill = s => s.type === 'object' ? Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, fill(v)])) : s.type === 'array' ? [] : s.enum ? s.enum[0] : s.type === 'boolean' ? false : s.type === 'number' || s.type === 'integer' ? 0 : 'aye';
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { const j = JSON.parse(b); asked.push(j);
  if (fail) return r.end(JSON.stringify({ error: 'model not found' }));
  if (q.url.endsWith('/embed')) return r.end(JSON.stringify({ embeddings: j.input.map(t => [t.length, 0.1, 1 / 3]) }));
  // (a seeded model: the answer follows from what was asked)
  r.end(JSON.stringify({ message: { content: j.format ? JSON.stringify(fill(j.format)) : `aye ${j.options?.seed ?? Math.random()}` } })); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${srv.address().port}/api/chat`; LLM.url = url;
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`  ${ok ? 'ok' : '✗ '}  ${name}${ok ? '' : `: ${got}`}`); };
const m = [{ role: 'user', content: 'Who took the grain?' }];

const a = await generate(m, { seed: 5 }), b = await generate(m, { seed: 5 });
check('a seeded call asked again: answered from the cache, the same answer', asked.length === 1 && a === b, `${asked.length} asked, ${a} / ${b}`);
await generate(m, { seed: 6 }); await generate([{ role: 'user', content: 'Who took the hay?' }], { seed: 5 });
check('another seed, or another question: asked', asked.length === 3, asked.length);
await generate(m, { seed: 5, temperature: 0.2 });
check('the same question with other settings: asked', asked.length === 4, asked.length);
asked = []; await generate(m); await generate(m);
check('no seed (a reply meant to be new each time): never kept', asked.length === 2, asked.length);
asked = []; const e1 = await embed(['grain', 'hay']), e2 = await embed(['hay', 'oats', 'grain']);
check('embeddings kept text by text: only the new one asked', asked.length === 2 && asked[1].input.join() === 'oats', asked.map(x => x.input.join('+')).join(' | '));
check('...each text its own vector, in order', e2[0][0] === 3 && e2[1][0] === 4 && e2[2][0] === 5 && e1[0] === e2[2], JSON.stringify(e2));
asked = []; fail = true; const f = await generate([{ role: 'user', content: 'x' }], { seed: 1 }); fail = false; const g = await generate([{ role: 'user', content: 'x' }], { seed: 1 });
check('a failed call isn\'t kept: asked again', f === null && g === 'aye 1' && asked.length === 2, `${f} ${g} ${asked.length}`);
const was = LLM.cache; LLM.cache = null; asked = []; await generate(m, { seed: 5 }); LLM.cache = was;
check('LLM.cache = null: nothing kept', asked.length === 1, asked.length);

// on disk: the same run twice
const dir = mkdtempSync(tmpdir() + '/llmcache-');
const run = (out, extra = []) => { asked = []; return new Promise((ok, no) => execFile('node', ['births-headless.js', '--days=1', '--seed=13', '--lore', '--hearsay',
  '--quiet', '--live=false', '--chance=0.2', `--llm-url=${url}`, `--cache=${dir}/cache.jsonl`, `--out=${dir}/${out}`, ...extra],
  { cwd: new URL('../..', import.meta.url).pathname, timeout: 170000 }, (err, so, se) => err ? no(new Error(se || err.message)) : ok(asked.length))); };
const first = await run('one'), second = await run('two');
const talks = x => JSON.parse(readFileSync(`${dir}/${x}.json`, 'utf8')).talks.map(t => [t.t, t.a, t.b, t.outcome, t.dialogue]);
check('a first run asks the model', first > 10, first);
check('the same run again asks it nothing it asked before', second === 0, `${second} asked`);
check('...and comes out the same', JSON.stringify(talks('one')) === JSON.stringify(talks('two')) && talks('one').length > 0, `${talks('one').length} / ${talks('two').length} talks`);
const third = await run('three', ['--seed=7']);
check('another seed: asked anew', third > 10, third);
srv.closeAllConnections?.(); srv.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
