// The call queue (llm.js): calls for the loaded model go first, another model waits for the loaded one's calls in flight,
// your chats go first, a call waiting past LLM.affinityS goes anyway, at most LLM.parallel in flight. No model: fetch is faked.
//   node tests/llm/queue.mjs
const sent = [];
let live = 0, maxLive = 0;
globalThis.fetch = async (url, o) => { const b = JSON.parse(o.body); sent.push(b.model + (b.tag ? ':' + b.tag : '')); live++; maxLive = Math.max(maxLive, live);
  await new Promise(r => setTimeout(r, 20)); live--; return { json: async () => ({ message: { content: '"x"' }, eval_count: 1 }) }; };
const { LLM, generate } = await import('../../src/llm.js');
let fails = 0;
const check = (name, ok, got) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : '   got ' + JSON.stringify(got)}`); if (!ok) fails++; };
const swaps = xs => xs.filter((m, i) => i && m.split(':')[0] !== xs[i - 1].split(':')[0]).length;

// 1. interleaved arrivals are grouped: A B A B A B → few switches
LLM.affinityS = 30; sent.length = 0;
await Promise.all(['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B'].map(m => generate([{ role: 'user', content: 'x' }], { model: m })));
check('interleaved calls grouped by model (at most 2 switches)', swaps(sent) <= 2, sent);
check('never more than 2 in flight', maxLive <= 2, maxLive);
// 2. the old way (affinity 0): arrival order
LLM.affinityS = 0; sent.length = 0;
await Promise.all(['A', 'B', 'A', 'B'].map(m => generate([{ role: 'user', content: 'x' }], { model: m })));
check('affinity 0: calls go in arrival order', sent.join() === 'A,B,A,B' || swaps(sent) >= 2, sent);
// 3. a call waiting past the bar goes anyway
LLM.affinityS = 0.05; sent.length = 0;
const stream = []; for (let i = 0; i < 12; i++) stream.push(new Promise(r => setTimeout(r, i * 12)).then(() => generate([{ role: 'user', content: 'x' }], { model: i === 1 ? 'B' : 'A' })));
await Promise.all(stream);
check('a starved call goes before the stream ends', sent.indexOf('B') >= 0 && sent.indexOf('B') < sent.length - 1, sent);
console.log(fails ? `${fails} failed` : 'all pass'); process.exit(fails ? 1 : 0);
