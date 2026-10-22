// BIRTH.ab flips a switch for a talk's second voicing only: a talk voiced beside it must not see the switch, and the switch must
// be back as it was after. A slow stand-in model server; the switch here is the voice model (--ab=voice:<model>), which every
// request names. No LLM. node tests/talk/abflip.mjs
import http from 'node:http';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { BIRTH, voice } from '../../src/births.js';
import { LLM } from '../../src/llm.js';
const sent = [];   // [model, the two speakers' names] of each voicing request
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => setTimeout(() => {
  const j = JSON.parse(b);
  if (q.url.endsWith('/embed')) return r.end(JSON.stringify({ embeddings: j.input.map((t, i) => [1, t.length % 7, i % 3, 1]) }));
  const text = j.messages.map(m => m.content).join('\n'), m = text.match(/^(.+?) and (.+?) meet /m);
  if (/You write what two villagers say/.test(text)) { sent.push([j.model, m[1]]); return r.end(JSON.stringify({ message: { content: `${m[1].split(' ')[0]}: Good day.\n${m[2].split(' ')[0]}: And to you.` } })); }
  r.end(JSON.stringify({ message: { content: '1. none\n2. none' } }));
}, 150)); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`; LLM.parallel = 4; LLM.affinityS = 0;
const sim = new Sim({ seed: 5, scenario: LORE_RICH }), cat = new Catalogue(sim); sim.lens = 'evidence';
const ad = sim.agents.filter(a => a.role !== 'child');
BIRTH.turns = 'one-shot'; BIRTH.ab = 'voice:other-model'; BIRTH.dupEmbed = null;
const talk = (a, b) => voice(sim, cat, { t: sim.t, speaker: a.id, listener: b.id, topic: sim.topics[0].id, kind: 'street' });
// the second talk starts while the first one's second voicing waits on the model; the third while the second's does
const one = talk(ad[0], ad[1]);
await new Promise(ok => setTimeout(ok, 220)); const two = talk(ad[2], ad[3]);
await new Promise(ok => setTimeout(ok, 220)); const three = talk(ad[4], ad[5]);
await Promise.all([one, two, three]); srv.close();
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`  ${ok ? 'ok' : '✗ '}  ${name}${ok ? '' : `: ${got}`}`); };
for (const [i, a] of [ad[0], ad[2], ad[4]].entries()) {
  const mine = sent.filter(([, n]) => n === a.name).map(([m]) => m);
  check(`talk ${i + 1}: voiced once by the usual model, then once by the other`, mine.length === 2 && mine[0] === LLM.model && mine[1] === 'other-model', mine.join(' → '));
}
check('the switch is back as it was', LLM.voiceModel === null, LLM.voiceModel);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
