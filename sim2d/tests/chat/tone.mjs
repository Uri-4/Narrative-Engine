// Do villagers react to HOW you speak (curt, angry, long), each in their own way? Three villagers of different
// temperament get the same lines; prints the replies and their lengths.  node tests/chat/tone.mjs  (Ollama)
import { Sim } from '../../src/sim.js';
import { EMPTY_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { villagerReply } from '../../src/llm.js';
import { chatSystem, toneNote } from '../../src/chat.js';
import { BIRTH } from '../../src/births.js';
import { describeDisposition } from '../../src/dispositions.js';
const sim = new Sim({ seed: 5, scenario: EMPTY_RICH, only: ['evidence'] });
const cat = new Catalogue(sim); BIRTH.lens = 'evidence';
for (let i = 0; i < 600; i++) sim.step();
const adults = sim.agents.filter(a => a.role !== 'child'), d = sim.dispositions;
const pick = f => adults.slice().sort((a, b) => f(d[b.id]) - f(d[a.id]))[0];
const people = [pick(x => x.wariness), pick(x => x.neuroticism), pick(x => x.credulity - x.wariness)];
const LINES = [
  ['curt', 'No.'],
  ['angry', "You're a liar and a fool! Don't waste my time with your nonsense!"],
  ['long', "I've walked three days from the market town, and on the way I passed a burned cart by the river, and a woman there told me the salt traders were robbed by men wearing the lord's colours, not bandits at all, and that the steward knew about it before it happened. I don't know what to believe, but it troubled me."],
];
for (const a of people) {
  console.log(`\n=== ${a.name} (${a.role}): ${describeDisposition(d[a.id])}`);
  for (const [kind, line] of LINES) {
    const hist = [];
    await villagerReply(a, chatSystem(sim, cat, a, { where: 'by the well', turns: 0 }), hist, 'Good day to you. Fine weather.', toneNote('Good day to you. Fine weather.', d[a.id]));
    const r = await villagerReply(a, chatSystem(sim, cat, a, { where: 'by the well', turns: 1 }), hist, line, toneNote(line, d[a.id]));
    console.log(`  [${kind}] You: ${line.slice(0, 60)}${line.length > 60 ? '…' : ''}\n     ${a.name.split(' ')[0]} (${r.split(/\s+/).length} words): ${r}`);
  }
}
