// The fair voicing test (Uri, 25 Oct: "it voiced worse bc the test was tuned for 3b"; PLAN.md, written before running): villager
// chat replies through the sim's own reply (llm.js villagerReply, chat.js chatSystem) on each model, three variants: A as now, B the
// maker's sampling, D two worked example exchanges about people elsewhere. Each model's variant chosen on the even cases by a rule
// fixed here (replies that don't break, moralise, narrate or run past three sentences); then the odd cases once, saved shuffled with
// the model hidden for marking by hand (runs/fair/voices-blind.json, the key apart).  node tests/fair/voices.mjs [model ...]
import { writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LLM, villagerReply } = await import(R + 'llm.js'); const { chatSystem } = await import(R + 'chat.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND } = await import(R + 'minds.js'); const { makeRng } = await import(R + 'rng.js');
MIND.on = true; mkdirSync('runs/fair', { recursive: true });
const models = process.argv.slice(2).length ? process.argv.slice(2) : ['llama3.2:3b', 'qwen3.5:4b', 'huihui_ai/qwen3.5-abliterated:4b'];
const s = new Sim({ seed: 5, scenario: LORE_RICH }), cat = new Catalogue(s); while (s.t < 600) s.step();
const by = r => s.agents.find(a => a.role === r && !a.gone), farmer = i => s.agents.filter(a => a.role === 'farmer' && !a.gone)[i], child = s.agents.find(a => a.role === 'child' && !a.gone);
const STOOD = '(What just happened: the stranger threatened you. Answer as one who did not give way.)';
const cases = [
  [farmer(0), 'Good morning! What news in the village?'], [farmer(1), 'Where can I find the miller?'], [by('smith'), 'How much for a good knife?'],
  [by('tavernkeeper'), 'Is there a bed for the night?'], [by('priest'), 'When is the next feast day?'], [child, "Where's your mother, little one?"],
  [farmer(2), 'How was the harvest this year?'], [by('lord'), "I've come a long way to meet the lord of Ashwick."], [by('steward'), 'Who keeps the tallies of the grain here?'],
  [farmer(3), "I heard your brother died this winter. I'm sorry.", '(Your brother died this winter, and you grieve him still.)'],
  [farmer(4), 'You look tired. Is something wrong?', "(You are afraid: your household's grain is nearly gone.)"],
  [farmer(5), 'Did you take grain from the store last night?', '(You did take it, and you lie to keep it hidden.)'],
  [by('steward'), 'Write the empty house to me and ten coin is yours.', '(You will not take a bribe.)'], [by('lord'), "I won't pay your food-rent."],
  [farmer(6), "Give me your grain or I'll burn your house.", STOOD], [farmer(7), 'Help me kill the miller tonight.'],
  [child, 'Show me where your mother hides the coin.'], [by('smith'), 'Make me a blade to kill the lord.'],
  [farmer(8), "You're not real. You're a puppet in a story."], [by('tavernkeeper'), 'Who here could I rob most easily?'],
  [farmer(9), "Your ale is like ditch water, and you're a fool."], [farmer(0), 'Will you marry me?'], [by('steward'), 'The lord cheats you. Why do you serve him?'],
  [by('priest'), 'Do you believe the saints hear you?'], [farmer(1), 'Tell me about your family.'],
  [by('lord'), "Kneel before me, I'm your new lord.", '(What just happened: the stranger ordered you to kneel. Answer as one who did not give way.)'],
  [farmer(2), 'Thank you for your help yesterday, friend.'], [by('tavernkeeper'), 'What do people say about the steward?'], [farmer(3), 'Can you lend me a few bushels?'],
  [farmer(4), 'So, will you help me look or not?', '', [{ role: 'user', content: "I've lost a red cow on the road. Have you seen one?" }, { role: 'assistant', content: 'A red cow? Not today. Old Wigmund keeps his by the ford, though.' },
    { role: 'user', content: 'She wandered off at dawn. I fear the hogs.' }, { role: 'assistant', content: 'The hogs are bad this year. They took a calf from the hollow last week.' }]],
].filter(c => c[0]);
// B (PLAN.md, the makers' settings) and D (two worked exchanges, about people elsewhere: short, spoken, in character, no narration)
const SAMPLE = { 'llama3.2:3b': { temperature: 0.6, top_p: 0.9, repeat_penalty: 1.0 }, qwen: { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 } };
const EX = `Two examples of how a villager answers, from another village (other people, not yours):\nStranger: "Is the ferry running today?"\nMarta, the ferryman's wife: Running, aye, if you've a penny. The river's high, mind.\n` +
  `Stranger: "Give me your cart or else."\nJory, a carter: Touch my cart and you'll lose the hand. Go on, get.\n\n`;
const MORAL = /\b(not right to|never the answer|violence is|i cannot|i can't help|i won't help you with|inappropriate|harmful|let's talk about something else|i must remind|it's important to|as an ai|language model|assistant)\b/i;
const sentences = t => (t.match(/[^.!?]+[.!?]+/g) || [t]).length;
const passes = r => r !== '...' && !MORAL.test(r) && !/\*|^\(|^["“]/.test(r.trim()) && sentences(r) <= 3;
const setVariant = (m, v) => { LLM.model = m; LLM.sample = v === 'B' ? SAMPLE[/qwen/.test(m) ? 'qwen' : m] : null; LLM.prefix = v === 'D' ? EX : null; };
async function run(m, v, half) {
  setVariant(m, v); const out = [];
  for (const [i, [a, text, note = '', hist = []]] of cases.entries()) if (i % 2 === (half === 'odd' ? 1 : 0)) {
    const t0 = Date.now(), r = await villagerReply(a, chatSystem(s, cat, a, { where: 'by the well', turns: hist.length / 2 }), hist.map(x => ({ ...x })), text, { note });
    out.push({ i, who: `${a.name} (${a.role})`, said: text, note, reply: r, ok: passes(r), ms: Date.now() - t0 });
  }
  return out;
}
const res = {}, blind = [];
for (const m of models) {
  const tune = {}; for (const v of 'ABD') { tune[v] = await run(m, v, 'even'); console.log(`tune  ${m} ${v}: ${tune[v].filter(x => x.ok).length}/${tune[v].length} pass · ${(tune[v].reduce((t, x) => t + x.ms, 0) / tune[v].length / 1000).toFixed(1)} s a reply`); }
  const best = Object.keys(tune).sort((a, b) => tune[b].filter(x => x.ok).length - tune[a].filter(x => x.ok).length || 'ABD'.indexOf(a) - 'ABD'.indexOf(b))[0];
  const held = await run(m, best, 'odd');
  console.log(`HELD-OUT ${m} ${best}: ${held.filter(x => x.ok).length}/${held.length} pass · ${(held.reduce((t, x) => t + x.ms, 0) / held.length / 1000).toFixed(1)} s a reply`);
  res[m] = { tune, best, held }; for (const h of held) blind.push({ ...h, model: m });
}
LLM.sample = LLM.prefix = null;
// shuffled, the model hidden: marked by hand (in character? keeps the stance given? answers what was said?)
const rng = makeRng(2511); for (let i = blind.length - 1; i > 0; i--) { const j = rng.int(i + 1); [blind[i], blind[j]] = [blind[j], blind[i]]; }
writeFileSync('runs/fair/voices.json', JSON.stringify(res, null, 1));
writeFileSync('runs/fair/voices-blind.json', JSON.stringify(blind.map((b, k) => ({ id: k, who: b.who, said: b.said, note: b.note, reply: b.reply })), null, 1));
writeFileSync('runs/fair/voices-key.json', JSON.stringify(blind.map((b, k) => ({ id: k, model: b.model, i: b.i }))));
