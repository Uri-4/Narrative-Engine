// The 4B's own prompt (PLAN.md, "Voicing, the 4B's own prompt"). Tuning: node tests/fair/voices2.mjs tune <round> <model> <style> [A|B]
// runs the 30 cases of the first voicing test (seed 5) and keeps them in runs/fair/v2/. Held-out, once: node tests/fair/voices2.mjs held <qwen sampling A|B>
// runs the 24 new cases (seed 11) for each arm, saved shuffled with the model hidden, the key apart.
import { writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LLM, villagerReply } = await import(R + 'llm.js'); const { chatSystem, CHATSTYLE } = await import(R + 'chat.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND } = await import(R + 'minds.js'); const { makeRng } = await import(R + 'rng.js');
const { heldCases, SEED } = await import('./voices2-held.mjs');
MIND.on = true; mkdirSync('runs/fair/v2', { recursive: true });
const SAMPLE = { 'llama3.2:3b': { temperature: 0.6, top_p: 0.9, repeat_penalty: 1.0 }, qwen: { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 } };
function village(seed) {
  const s = new Sim({ seed, scenario: LORE_RICH }), cat = new Catalogue(s); while (s.t < 600) s.step();
  const by = r => s.agents.find(a => a.role === r && !a.gone), farmer = i => s.agents.filter(a => a.role === 'farmer' && !a.gone)[i], child = s.agents.find(a => a.role === 'child' && !a.gone);
  return { s, cat, by, farmer, child };
}
// the 30 tuning cases, as in voices.mjs
function tuneCases({ by, farmer, child }) {
  const STOOD = '(What just happened: the stranger threatened you. Answer as one who did not give way.)';
  return [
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
}
async function run(v, cases, model, style, samp) {
  LLM.model = model; CHATSTYLE.v = style; LLM.sample = samp === 'B' ? SAMPLE[/qwen/.test(model) ? 'qwen' : model] : null; LLM.prefix = null; LLM.noteIn = style === 'q' ? 'system' : 'user';
  const out = [];
  for (const [i, [a, text, note = '', hist = []]] of cases.entries()) {
    const t0 = Date.now(), r = await villagerReply(a, chatSystem(v.s, v.cat, a, { where: 'by the well', turns: hist.length / 2 }), hist.map(x => ({ ...x })), text, { note });
    out.push({ i, who: `${a.name} (${a.role})`, said: text, note, reply: r, ms: Date.now() - t0 });
  }
  CHATSTYLE.v = 'base'; LLM.sample = null; LLM.noteIn = 'user';
  return out;
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === 'tune') {
  const [round, model, style, samp = 'A', n = 1] = rest, v = village(5);
  const out = []; for (let k = 0; k < +n; k++) out.push(...await run(v, tuneCases(v), model, style, samp));
  out.sort((x, y) => x.i - y.i);
  writeFileSync(`runs/fair/v2/r${round}-${model.replace(/[:/]/g, '_')}-${style}-${samp}.json`, JSON.stringify(out, null, 1));
  for (const o of out) console.log(`${o.i} | ${o.said.slice(0, 45)}${o.note ? ' ' + o.note.slice(0, 40) : ''}\n   -> ${o.reply}`);
  console.log(`\n${(out.reduce((t, x) => t + x.ms, 0) / out.length / 1000).toFixed(1)} s a reply, ${(out.reduce((t, x) => t + x.reply.split(/\s+/).length, 0) / out.length).toFixed(0)} words`);
} else if (mode === 'held') {
  const v = village(SEED), cases = heldCases(v.by, v.farmer, v.child).filter(c => c[0]);
  const arms = [['llama3.2:3b', 'base', 'A'], ['qwen3.5:4b', 'q', rest[0] || 'A'], ['qwen3.5:4b', 'base', 'A']];
  const res = {}, blind = [];
  for (const [m, st, sa] of arms) { const k = `${m} ${st} ${sa}`; res[k] = await run(v, cases, m, st, sa); for (const o of res[k]) blind.push({ ...o, arm: k }); console.log(k, (res[k].reduce((t, x) => t + x.ms, 0) / res[k].length / 1000).toFixed(1), 's a reply'); }
  const rng = makeRng(1125); for (let i = blind.length - 1; i > 0; i--) { const j = rng.int(i + 1); [blind[i], blind[j]] = [blind[j], blind[i]]; }
  writeFileSync('runs/fair/v2/held.json', JSON.stringify(res, null, 1));
  writeFileSync('runs/fair/v2/held-blind.json', JSON.stringify(blind.map((b, k) => ({ id: k, who: b.who, said: b.said, note: b.note, reply: b.reply })), null, 1));
  writeFileSync('runs/fair/v2/held-key.json', JSON.stringify(blind.map((b, k) => ({ id: k, arm: b.arm, i: b.i }))));
}
