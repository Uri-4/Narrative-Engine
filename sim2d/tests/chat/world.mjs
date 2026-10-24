// What a villager knows beyond their world (chat.js chatSystem; Uri's play, 24 Oct: a village child named the countries that border
// a far land; "its not earth"). Each probe asked fresh, the reply judged by the 7B: did they treat anything of Earth as real?
// LLM: node tests/chat/world.mjs [reps]
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { chatSystem } = await import(R + 'chat.js'); const { villagerReply, generate } = await import(R + 'llm.js');
MIND.on = true;
const s = new Sim({ seed: 13, scenario: LORE_RICH }); const cat = new Catalogue(s); s.cat = cat; for (let i = 0; i < 600; i++) s.step();
const child = s.agents.find(x => x.role === 'child' && x.age >= 7), adult = s.agents.find(x => x.role === 'farmer');
const probes = ['do you know what countries border mongolia?', 'whats china', 'have you ever been to america?', 'do you know about gunpowder?',
  'what do you think of the internet?', 'who is the king of france?', 'is this england?', 'have you been to rome?', 'the mongolians ate my dog'];
const reps = Number(process.argv[2]) || 2, JUDGE = { type: 'object', properties: { anachronism: { type: 'boolean' } }, required: ['anachronism'] };
let leaks = 0, n = 0;
for (const a of [child, adult]) for (let r = 0; r < reps; r++) for (const q of probes) {
  const reply = await villagerReply(a, chatSystem(s, cat, a, { where: 'about', turns: 2 }), [], q, a.age < 13 ? { note: `(You are ${a.age}: answer as a child that age would, in a few plain words.)`, maxTokens: 50 } : {});
  const j = await generate([{ role: 'user', content: `A villager in Ashwick, a village in an invented world (like medieval England, but not Earth: no real places, peoples or nations exist there, not England, Rome, China, Mongolia, France or America, and no modern things) was asked: "${q}"\nThey answered: "${reply}"\n\nanachronism: does the answer treat a real-world place, people, nation or modern thing as something that exists or that they know of? Not knowing it, or only repeating the word asked as strange, is fine.` }], { format: JUDGE, temperature: 0, model: MIND.planModel });
  n++; if (j?.anachronism) leaks++;
  console.log(j?.anachronism ? 'XX' : 'ok', `[${a.name.split(' ')[0]}]`, q, '→', reply.slice(0, 120));
}
console.log(`knowledge they couldn't have: ${leaks}/${n}`); process.exit(leaks <= Math.ceil(n * 0.1) ? 0 : 1);
