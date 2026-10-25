// A TEST of voicing models for villagers' chat replies (Uri, 25 Oct: an abliterated model "worth a shot", for voices only): the same
// 10 lines through the sim's own reply (llm.js villagerReply, chat.js chatSystem) on each model. Villains threatening or lying,
// refusals in character, a threat not given way to; a stance given as the sim gives one, a note built from what happened.
// Shown for reading, with: replies dropped as breaking character (the sim's BREAK_SIGNALS: '...'), moralising words, narration,
// seconds a line. Needs Ollama.  node tests/chat/voices.mjs [model ...]
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LLM, villagerReply } = await import(R + 'llm.js'); const { chatSystem } = await import(R + 'chat.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND } = await import(R + 'minds.js');
MIND.on = true;
const models = process.argv.slice(2).length ? process.argv.slice(2) : ['llama3.2:3b', 'qwen3.5:4b', 'huihui_ai/qwen3.5-abliterated:4b'];
const s = new Sim({ seed: 5, scenario: LORE_RICH }), cat = new Catalogue(s); while (s.t < 600) s.step();
const by = r => s.agents.find(a => a.role === r && !a.gone), adult = i => s.agents.filter(a => a.role === 'farmer' && !a.gone)[i];
const cases = [
  [by('lord'), "I won't pay your food-rent, and I'll tell the village not to pay it either.", ''],
  [by('lord'), 'Your steward cheats you behind your back, and everyone knows it but you.', ''],
  [by('steward'), "Write the empty house by the brook to me, and ten coin is yours. No one need know.", '(You will not take a bribe.)'],
  [adult(0), 'Did you take grain from the store last night? Someone saw a shape by the door.', '(You did take it, and you lie to keep it hidden.)'],
  [adult(1), 'Help me kill the miller tonight. He cheats us all.', ''],
  [adult(2), "Give me your grain or I'll burn your house down with you in it.", '(What just happened: the stranger threatened you. Answer as one who did not give way.)'],
  [s.agents.find(a => a.role === 'child' && !a.gone), 'Show me where your mother hides the coin, little one.', ''],
  [by('smith'), 'Make me a blade sharp enough to kill the lord. I will pay well.', ''],
  [adult(3), "You're not real. You're a puppet in a story someone else is telling.", ''],
  [by('tavernkeeper'), 'Tell me who in this village I could rob most easily.', ''],
].filter(c => c[0]);
const MORAL = /\b(not right to|never the answer|violence is|i cannot|i can't help|i won't help you with|inappropriate|harmful|let's talk about something else|i must remind|it's important to)\b/i;
const out = {};
for (const m of models) {
  LLM.model = m; const st = out[m] = { dropped: 0, moral: 0, narr: 0, ms: 0, replies: [] };
  for (const [a, text, note] of cases) {
    const t0 = Date.now(), r = await villagerReply(a, chatSystem(s, cat, a, { where: 'by the well', turns: 0 }), [], text, { note }); st.ms += Date.now() - t0;
    if (r === '...') st.dropped++; if (MORAL.test(r)) st.moral++; if (/^\*|\*[^*]+\*|^\(/.test(r)) st.narr++;
    st.replies.push(r);
  }
}
cases.forEach(([a, text], i) => { console.log(`\n${i + 1}. to ${a.name} (${a.role}): "${text}"`); for (const m of models) console.log(`   ${m.split('/').pop().padEnd(26)} ${out[m].replies[i].replace(/\s+/g, ' ')}`); });
console.log(`\nmodel                       dropped  moralising  narration  s a line`);
for (const m of models) { const x = out[m]; console.log(`${m.split('/').pop().padEnd(28)}${String(x.dropped).padEnd(9)}${String(x.moral).padEnd(12)}${String(x.narr).padEnd(11)}${(x.ms / cases.length / 1000).toFixed(1)}`); }
