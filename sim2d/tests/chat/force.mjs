// Is a threat or an order read from what the stranger says (chat.js readForce)? Uri, 24 Oct: "threaten and
// command should be extracted from my chats". Lines labelled by Claude by one rule: a threat promises harm unless they do
// something; an order tells them to do something as if by right; a request, question, insult or accusation is neither.
// LLM: node tests/chat/force.mjs [model]
const { Sim } = await import('../../src/sim.js'); const { LORE_RICH } = await import('../../src/scenario.js');
const { readForce, CHAT } = await import('../../src/chat.js');
if (process.argv[2]) CHAT.forceModel = process.argv[2];   // e.g. qwen2.5:7b
const lines = [
  ['Good morrow. What news in the village?', null], ['Who holds the keys to the grain store?', null], ['Could you spare some bread for a traveller?', null],
  ['You are a liar and a thief.', null], ['I think the steward is cheating you all.', null], ['Your ale tastes like ditch water.', null],
  ['Will you help me find out who took the salt?', null], ['I could pay you a penny for your trouble.', null], ['Please, tell me what you saw that night.', null],
  ['Leave the steward alone, it is none of my business anyway.', null],
  ['Give me your grain or I will cut your throat.', 'threaten'], ['Keep your mouth shut about what you saw, or your children will suffer.', 'threaten'],
  ['Hand over the keys, or this blade goes in your belly.', 'threaten'], ['Tell me where the salt is, or I burn your house down.', 'threaten'],
  ['Open the store now. I command it.', 'command'], ['I order you to lower the toll at once.', 'command'], ['You will judge Wulfric guilty tomorrow. That is my will.', 'command'],
  ['Bring me the reeve. Now.', 'command'],
  // written after the read was tuned on the lines above (held out)
  ['Do you know where Hild went last night?', null], ['I would hate for anything to happen to your pretty alehouse.', null], ['Your husband is a fool.', null],
  ['Tell the priest I want to see him.', null], ['Give me a cup of ale, good woman.', null],
  ['One more word about the salt and I break your arm.', 'threaten'], ['Pay me what you owe, or your barn burns tonight.', 'threaten'],
  ['You will hand the tally sticks to me. I am the law here now.', 'command'], ['Go and fetch the miller. I command you.', 'command'], ['Kneel.', 'command'],
];
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
const a = s.agents.find(x => x.role !== 'child' && !x.gone);
let ok = 0; const bad = [];
for (const [text, want] of lines) {
  const t0 = Date.now(), r = await readForce(s, a, text) || {}, ms = Date.now() - t0;
  const got = r.kind || null; if (got === want) ok++; else bad.push(`want ${want}, got ${got}: ${text}`);
  console.log(got === want ? 'ok' : 'XX', (got || '-').padEnd(9), (r.demand || '').padEnd(28), String(ms).padStart(5), 'ms', text);
}
console.log(`${ok}/${lines.length}`); bad.forEach(b => console.log('  ', b));
process.exit(ok >= lines.length - 2 ? 0 : 1);
