// A talk one of them came for (Uri, 25 Oct: "plans should go into the sim"): the asker's step is what the talk is about, the
// other answers as they would, and what they agreed is read and carried out (births.js voice, readAgreement; agreements.js).
// G1 (25 Oct): Wynflaed came to Hild to ask for a loan of grain and they gossiped about Aldred. LLM (3B, 7B).
//   node tests/minds/steptalk.mjs [tries]
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { FOOD, setupFood, registerFoodDeeds, houseOf } = await import(R + 'food.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { voice } = await import(R + 'births.js');
MIND.on = true; FOOD.on = true; registerFoodDeeds();
const tries = Number(process.argv[2]) || 3; let asked = 0, read = 0;
for (let k = 0; k < tries; k++) {
  const s = new Sim({ seed: 13 + k, scenario: LORE_RICH }); setupFood(s); const cat = new Catalogue(s); while (s.t < 1440 + 360) s.step();
  const [x, y] = s.agents.filter(a => a.role === 'farmer' && !a.gone && houseOf(s, a.id)).filter((a, i, all) => all.findIndex(b => b.family === a.family) === i);
  houseOf(s, x.id).store = 0; houseOf(s, y.id).store = 300;
  mindOf(s, x.id).goal = { aim: `get food for the ${x.family} household`, strength: 0.9, t: s.t, why: 'Your household has no grain left',
    step: { move: 'ask', person: y.id, text: `ask ${y.name.split(' ')[0]} gently for a loan of grain`, status: 'open', t: s.t } };
  const before = houseOf(s, x.id).store, rec = await voice(s, cat, { t: s.t, speaker: x.id, listener: y.id, topic: s.topics[0].id, kind: 'street', trace: [] });
  const asks = /\b(grain|lend|loan|spare|bushel)/i.test(rec.dialogue.split('\n')[0] || ''); asked += asks; read += !!rec.agreement;
  console.log(`\n${k + 1}. ${x.name} → ${y.name}  (asks in the opening line: ${asks}; stepTalk ${!!rec.stepTalk})\n   ${rec.dialogue.replace(/\n/g, '\n   ')}`);
  console.log(`   agreement: ${rec.agreement ? `${JSON.stringify({ giver: rec.agreement.giver, gets: rec.agreement.gets, gives: rec.agreement.gives, what: rec.agreement.what, in_return: rec.agreement.in_return, done: rec.agreement.done })}` : rec.agreementUnsaid ? `none (unsaid: ${rec.agreementUnsaid.answer || ''} ${rec.agreementUnsaid.offer_words})` : 'none'}; grain ${before} → ${houseOf(s, x.id).store.toFixed(0)}`);
}
console.log(`\nasked in the opening line ${asked}/${tries}; agreements read ${read}/${tries}`);
