// Past talks with the stranger kept as their memory of them (chat.js freshChat; Uri, 24 Oct: "turn the previous conversation with
// player into summaries"): a talk left for over an hour is put in a sentence or two and shown in their next chat prompt; the new one
// starts afresh. LLM (the 3B).  node tests/chat/pasttalks.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { freshChat, chatSystem } = await import(R + 'chat.js'); const { Catalogue } = await import(R + 'catalogue.js');
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }), cat = new Catalogue(s); while (s.t < 600) s.step();
const a = s.agents.find(x => x.role !== 'child' && x.sex !== 'm' && x.id % 2), A = a.name.split(' ')[0], hist = [];
await freshChat(s, a, hist);
hist.push({ role: 'user', content: `${A}, I ask you plainly: will you marry me?` }, { role: 'assistant', content: 'I hardly know you, stranger. Ask me again when you have a roof over your head.' },
  { role: 'user', content: 'Then I will buy the empty house by the brook.' }, { role: 'assistant', content: "Do that, and we'll talk." });
while (s.t < 620) s.step(); await freshChat(s, a, hist);
check(hist.length === 4 && !s.playerTalks?.[a.id], 'twenty minutes later: the same talk');
while (s.t < 700) s.step(); await freshChat(s, a, hist);
const kept = s.playerTalks?.[a.id]?.[0]?.text || '';
check(hist.length === 0 && /marr|wed/i.test(kept) && /house|roof/i.test(kept), `over an hour later: kept as "${kept}"`);
const line = chatSystem(s, cat, a, { where: 'by the well', turns: 0 }).split('\n\n').find(p => p.startsWith('Your past talks')) || '';
check(/marr|wed/i.test(line) && !new RegExp(`\\b${A}\\b`).test(line), `in their next chat prompt, their name as "you": ${line.split('\n')[1]}`);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
