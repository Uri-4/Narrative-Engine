// Does the extractor work on a chat with the player? Scripted player lines (some carrying a claim, some not), live villager
// replies, each exchange through hearChat. Prints every claim found: who it's credited to, what became of it, its question.
//   node tests/chat/hear.mjs   (Ollama; COOL=ms between calls)
import { Sim } from '../../src/sim.js';
import { EMPTY_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { villagerReply } from '../../src/llm.js';
import { chatSystem } from '../../src/chat.js';
import { BIRTH, hearChat } from '../../src/births.js';
import { MIN_PER_DAY } from '../../src/village.js';

const COOL = Number(process.env.COOL || 1500);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SCRIPT = [
  "Good day. What's the talk around here?",
  'I saw the steward burying a chest behind the chapel last night.',
  'And who do you think took the salt cart?',
  'In the market town they say the miller waters his flour.',
  'Is there anyone here you trust?',
];
const sim = new Sim({ seed: 5, scenario: EMPTY_RICH, only: ['evidence'] });
const cat = new Catalogue(sim);
BIRTH.lens = 'evidence';
while (sim.t < MIN_PER_DAY + 10 * 60) sim.step();
let you = 0, them = 0, born = { you: 0, them: 0 };
for (const a of ['farmer', 'tavernkeeper'].map(r => sim.agents.find(x => x.role === r))) {
  const hist = [];
  console.log(`\n=== ${a.name} (${a.role})`);
  for (const [i, line] of SCRIPT.entries()) {
    const r = await villagerReply(a, chatSystem(sim, cat, a, { where: 'by the well', turns: i }), hist, line);
    await sleep(COOL);
    console.log(`You: ${line}\n${a.name.split(' ')[0]}: ${r}`);
    if (r === '...') continue;
    const rec = await hearChat(sim, cat, a, [line, r]);
    for (const c of rec.candidates || []) {
      const by = c.by === 'player' ? 'player' : a.name.split(' ')[0];
      if (by === 'player') you++; else them++;
      if (c.outcome === 'born') born[by === 'player' ? 'player' : 'them']++;
      const q = sim.topics.find(t => t.id === c.topic)?.label || c.newTopic || '';
      console.log(`   [${c.outcome}${c.gossip === false ? ', weak' : ''}${c.pursued ? ', PURSUED' : ''}] ${by}: "${c.label}"${c.full ? ` (was: ${c.full.slice(0, 70)})` : ''}${c.why ? `  (${c.why})` : ''}${q ? `  → ${q}` : ''}`);
    }
  }
}
console.log(`\nclaims credited to you ${you} (${born.player} born), to the villager ${them} (${born.them} born); questions now: ${sim.topics.filter(t => !t.open).map(t => t.label).join(' | ')}`);
