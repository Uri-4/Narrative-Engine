// Talking to a villager: old prompt (beliefs + "one or two short sentences") vs new (chat.js). Same scripted player lines
// for each villager; prints the transcripts and simple numbers: words per reply (and spread), how much each reply repeats
// the villager's earlier ones, and how often they give something back (a question, someone named, a story).
//   node tests/chat/chat.mjs [old|new|both|claude|new,claude]   (Ollama; COOL=ms between calls)
import { Sim } from '../../src/sim.js';
import { COMMON_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { villagerReply, LLM } from '../../src/llm.js';
import { chatSystem } from '../../src/chat.js';
import { BIRTH } from '../../src/births.js';
import { MIN_PER_DAY } from '../../src/village.js';

const which = process.argv[2] || 'both', COOL = Number(process.env.COOL || 1500);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SCRIPT = [
  'Good day to you.',
  "I'm just passing through. What's the news around here?",
  'Really? Tell me more about that.',
  'Why do you think so?',
  'What do you do all day?',
  "Who else should I talk to while I'm here?",
];
const sim = new Sim({ seed: 5, scenario: COMMON_RICH, only: ['evidence'] });
const cat = new Catalogue(sim);
BIRTH.lens = 'evidence';
while (sim.t < 2 * MIN_PER_DAY + 10 * 60) sim.step();
const people = ['farmer', 'tavernkeeper', 'priest'].map(r => sim.agents.find(a => a.role === r));
const words = s => s.toLowerCase().match(/[a-z']+/g) || [];
const content = s => new Set(words(s).filter(w => w.length > 3));

for (const mode of which === 'both' ? ['old', 'new'] : which.split(',')) {
  LLM.chat = mode === 'claude' ? 'claude' : 'ollama';
  const lens = [], rep = [], gives = [];
  for (const a of people) {
    const hist = [];
    console.log(`\n=== ${mode}: ${a.name} (${a.role})`);
    for (const [i, line] of SCRIPT.entries()) {
      const sys = mode === 'old' ? sim.topics.map(t => sim.models[0].inst.describe(a.id, t.id)).filter(Boolean)
        : chatSystem(sim, cat, a, { where: 'in the lane by the well', turns: i });
      const r = await villagerReply(a, sys, hist, line);
      await sleep(COOL);
      console.log(`You: ${line}\n${a.name.split(' ')[0]}: ${r}`);
      lens.push(words(r).length);
      const mine = hist.filter(m => m.role === 'assistant').slice(0, -1).map(m => content(m.content));
      const cur = content(r);
      rep.push(mine.length && cur.size ? Math.max(...mine.map(p => [...cur].filter(w => p.has(w)).length / cur.size)) : 0);
      gives.push(/\?/.test(r) || sim.agents.some(o => o.id !== a.id && r.includes(o.name.split(' ')[0])) ? 1 : 0);
    }
  }
  const mean = x => x.reduce((s, v) => s + v, 0) / x.length;
  const sd = x => Math.sqrt(mean(x.map(v => (v - mean(x)) ** 2)));
  console.log(`\n${mode}: words/reply ${mean(lens).toFixed(0)} (spread ±${sd(lens).toFixed(0)}, ${Math.min(...lens)}–${Math.max(...lens)}); ` +
    `repeats earlier replies ${Math.round(mean(rep) * 100)}%; gives something back (question or names someone) ${Math.round(mean(gives) * 100)}%` +
    (mode === 'claude' ? `; Claude tokens: ${LLM.usage.input} in, ${LLM.usage.output} out over ${LLM.usage.calls} replies` : ''));
}
