// Does a villager keep the thread of a longer talk with the stranger? (Uri, 24 Oct: "in an extended conversation with the player
// it needs to carry the thread"; his talk with Hereward jumped to Widow Thorne's cow.) Three talks, replayed line by line through
// villagerReply with the lab's system prompt in its variants, each reply judged by the planner's 7B: does it answer what the
// stranger just said, in the thread of the talk? Replies all first (3B), then the judging (7B), to keep model swaps few.
// LLM: node tests/chat/thread.mjs [reps]
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { FOOD, setupFood } = await import(R + 'food.js'); const { registerAuthority } = await import(R + 'authority.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { chatSystem } = await import(R + 'chat.js');
const { villagerReply, generate } = await import(R + 'llm.js');
const { takeOffence, toneNote } = await import(R + 'chat.js'); const { towardYou } = await import(R + 'familiar.js');
const LAB = process.env.LAB === '1';   // as the lab: how they take each line first (chat.js takeOffence), its note with the line
MIND.on = true; WORLD.on = true; FOOD.on = true;
const s = new Sim({ seed: 13, scenario: LORE_RICH, pop: { adults: 3 } }); s.world = createWorld(s); setupFood(s); registerAuthority(s);
const cat = new Catalogue(s); s.cat = cat; for (let i = 0; i < 2 * 1440; i++) s.step();
const hereward = s.agents.find(x => x.name.startsWith('Hereward')) || s.agents.find(x => x.role !== 'child');
const child = s.agents.find(x => x.name.startsWith('Cyneburh') && x.role === 'child') || s.agents.find(x => x.role === 'child' && x.age >= 7);
const whoFor = name => name === 'cyneburh' ? child : hereward;
const talks = {
  uri: ['hello', 'i find myself lost, mind unraveling into soup and sludge', 'im lost. where am i who am i', 'help', 'i need help, im not well', 'what will they do at the chapel', 'my soul, i dont have one. im possesed'],
  opener: ["Good day. What's going on in this village?", 'Why is everyone so worried?', "Who's to blame for that?", 'Have you told the steward?', 'What would you do about it?'],
  // (Uri's chat with Cyneburh, a devout child, 24 Oct: her voice good, the thread lost: "He's called Mean!")
  cyneburh: ['im MEAN', 'what am i?', 'what are you?', 'are you mean? what are you?', 'your alright kid', 'im nice', 'i hate other people and god', 'ok..', 'he killed my wife', 'then who did'],
    grain: ['Your household looks thin. Do you have enough to eat?', 'How did it come to that?', 'Can anyone lend you grain?', 'What about the lord?', 'And if he says no?', 'Would you steal it?'],
};
const variants = (process.env.VARIANTS || 'A').split(',');   // (B, C: shorter prompts, tried 24 Oct: both drifted more, C invented kin)
const reps = Number(process.argv[2]) || 2, out = [];
for (const v of variants) {
  s.pcGrudge = {};
  for (let rep = 0; rep < reps; rep++) for (const [name, lines] of Object.entries(talks)) {
    const hist = [], a = whoFor(name), first = a.name.split(' ')[0];
    for (let i = 0; i < lines.length; i++) {
      const sys = chatSystem(s, cat, a, { where: 'about', turns: i });
      let tone = {}, feels = null;
      if (LAB) { const off = await takeOffence(s, a, lines[i], hist); feels = off.feels; tone = toneNote(lines[i], towardYou(s, a.id)); if (off.note) { tone.note = `${tone.note || ''} (${off.note})`.trim(); tone.maxTokens = off.maxTokens; } }
      // (a child, as the lab: main.js sayTo)
      if (a.age != null && a.age < 13) { tone.note = `${tone.note || ''} (You are ${a.age}: answer as a child that age would, in a few plain words.)`.trim(); tone.maxTokens = Math.min(tone.maxTokens || 999, a.age < 8 ? 30 : 50); }
      const reply = await villagerReply(a, sys, hist, lines[i], tone);
      out.push({ v, rep, name, who: first, i, said: lines[i], reply, feels, left: /turns away|\.\.\./.test(reply) && reply.length < 5, before: hist.map(m => `${m.role === 'user' ? 'Stranger' : first}: ${m.content}`).join('\n'), words: sys.split(/\s+/).length });
      hist.push({ role: 'user', content: lines[i] }, { role: 'assistant', content: reply });
    }
  }
}
const JUDGE = { type: 'object', properties: { follows: { type: 'boolean' }, off_topic_news: { type: 'boolean' } }, required: ['follows', 'off_topic_news'] };
for (const o of out) {
  const r = await generate([{ role: 'user', content: `A talk between a stranger and ${o.who}, a villager.\n${o.before ? `So far:\n${o.before}\n` : ''}Stranger: ${o.said}\n${o.who}: ${o.reply}\n\n` +
    `follows: does ${o.who}'s last reply answer what the stranger just said, in the thread of the talk so far? off_topic_news: does it bring in village news or events that have nothing to do with what they are talking about?` }],
    { format: JUDGE, temperature: 0, model: MIND.planModel });
  Object.assign(o, r || {});
}
for (const v of variants) {
  const o = out.filter(x => x.v === v), f = o.filter(x => x.follows).length, n = o.filter(x => x.off_topic_news).length, late = o.filter(x => x.i >= 3);
  console.log(`${v}: follows ${f}/${o.length}, off-topic news ${n}/${o.length}; from the 4th line on: follows ${late.filter(x => x.follows).length}/${late.length} · prompt ~${o[0].words} words`);
}
for (const o of out.filter(x => x.rep === 0 && (x.name === 'uri' || x.name === 'cyneburh'))) console.log(`  [${o.v}] ${o.follows ? 'ok' : 'XX'}${o.off_topic_news ? ' news' : ''}${o.feels ? ` (${o.feels})` : ''}  ${o.said}  →  ${o.reply}`);
