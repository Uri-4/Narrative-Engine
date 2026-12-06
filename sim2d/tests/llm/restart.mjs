// No model. The model client when the model server dies and comes back (12 Nov: Ollama's runner was killed for memory three
// minutes into a run; the run went on for three sim days with every talk FAILED and exited 0). A stand-in server on this machine
// answers, drops every connection and is gone for a second, then is back.
//   node tests/llm/restart.mjs
import http from 'http';
const { LLM, generate, embed } = await import('../../src/llm.js');
const PORT = 18555; process.env.ASHWICK_STANDIN = String(PORT);
LLM.url = `http://127.0.0.1:${PORT}/api/chat`; LLM.cache = null; LLM.parallel = 2; LLM.retryS = [0.2, 0.4, 0.8, 1.6];
let srv, socks = new Set(), fails = 0;
const check = (ok, what, got) => { console.log(`  ${ok ? 'ok ' : '✗  '} ${what}${ok ? '' : ': ' + JSON.stringify(got)}`); if (!ok) fails++; };
const up = () => new Promise(r => { srv = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => setTimeout(() => { s.setHeader('Content-Type', 'application/json');
    s.end(JSON.stringify(q.url.endsWith('embed') ? { embeddings: JSON.parse(b).input.map(() => [1, 0]) } : JSON.parse(b).messages[0].content === 'broken' ? { error: 'llama-server completion error: EOF' } : { message: { content: 'ok' } })); }, 30)); });
  srv.on('connection', k => { socks.add(k); k.on('close', () => socks.delete(k)); }); srv.listen(PORT, '127.0.0.1', r); });
const down = () => new Promise(r => { for (const k of socks) k.destroy(); srv.close(r); });
const burst = async n => (await Promise.all(Array.from({ length: n }, (_, i) => generate([{ role: 'user', content: 'x' + i }], { seed: i })))).filter(x => x === 'ok').length;
const retries = []; LLM.onRetry = what => retries.push(what);

await up();
check(await burst(6) === 6, 'the server up: every call answered');
const mid = burst(6); await new Promise(r => setTimeout(r, 45)); await down(); setTimeout(up, 1000);
check(await mid === 6, 'the server dies with calls in flight and is back a second later: every call answered, late', null);
check(retries.length > 0, 'they were asked again, and said so (LLM.onRetry)', retries);
check((await embed(['a', 'b']))?.length === 2, 'an embedding after it: answered');
check(LLM.failRun === 0 && !Object.keys(LLM.errors).length, 'no call counted as failed', LLM.errors);

LLM.retryS = [0.1, 0.1];
check(await generate([{ role: 'user', content: 'broken' }], { seed: 1 }) === null, "the server's own error, every time: null after the retries");
check(Object.keys(LLM.errors).some(k => k.includes('completion error')) && LLM.failRun === 1, 'and it is counted, with what went wrong', LLM.errors);
await down();
check(await generate([{ role: 'user', content: 'x' }], { seed: 2 }) === null && LLM.failRun === 2 && Object.keys(LLM.errors).includes('ECONNREFUSED'), 'the server gone for good: null, counted as refused, two in a row', [LLM.errors, LLM.failRun]);
await up();
check(await generate([{ role: 'user', content: 'x' }], { seed: 3 }) === 'ok' && LLM.failRun === 0, 'back again: answered, and the count in a row starts over', LLM.failRun);
await down();
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
