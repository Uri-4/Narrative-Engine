// A model call that never comes back gives up after LLM.timeoutS and frees its place in the queue. A stand-in server. No LLM.
// node tests/llm/timeout.mjs
import http from 'node:http';
import { LLM, generate, embed } from '../../src/llm.js';
let hang = true;
const srv = http.createServer((q, r) => { q.resume(); q.on('end', () => { if (!hang) r.end(JSON.stringify({ message: { content: 'aye' }, embeddings: [[1, 0]] })); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`; LLM.timeoutS = 1; LLM.parallel = 1;
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`  ${ok ? 'ok' : '✗ '}  ${name}${ok ? '' : `: ${got}`}`); };
let t0 = Date.now(); const a = await generate([{ role: 'user', content: 'hello' }]);
check('a call with no answer fails after the time limit', a === null && Date.now() - t0 < 3000, `${a} after ${Date.now() - t0} ms`);
t0 = Date.now(); const e = await embed(['hello']);
check('an embedding with no answer fails after the time limit', e === null && Date.now() - t0 < 3000, `${e} after ${Date.now() - t0} ms`);
hang = false;
const b = await generate([{ role: 'user', content: 'hello' }]);
check('the queue goes on after it', b === 'aye', b);
srv.closeAllConnections?.(); srv.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
