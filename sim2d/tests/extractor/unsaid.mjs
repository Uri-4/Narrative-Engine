// The quote checks (births.js unsaidWhy, BIRTH.quote) on cases from t6-t8 and the method tests. No model.
//   node tests/extractor/unsaid.mjs
import { unsaidWhy } from '../../src/births.js';
const sim = { agents: ['Godgifu', 'Oswin', 'Edric', 'Ceolwulf', 'Aldred', 'Eadburh', 'Frideswide'].map((n, id) => ({ id, name: n })) };
const cases = [
  ["Witchcraft?", "Hild practices witchcraft", 'Godgifu', true],
  ["I'm not as talkative as usual today", "Ceolwulf talks much", 'Ceolwulf', true],
  ["I'm not as talkative as usual today", "Ceolwulf is not as talkative as usual today", 'Ceolwulf', false],
  ["You think Eadburh would have given to us if she wanted to, but I'm not so sure.", "Eadburh would not have given to them", 'Wynflaed', true],
  ["I don't recall seeing that", "Frideswide recalls Wulfric was hit", 'Frideswide', true],
  ["It's not just grain, but salt that's been lacking.", "Salt has been lacking", 'Leofrun', false],
  ["You might be right, I've seen the miller's tolls rising this year", "The miller's tolls are rising this year", 'Saethryth', false],
  ["I asked about grain for you.", "Godgifu asked about grain for you", 'Stranger', true],
  ["I saw Aldred take grain at night", "Aldred took grain at night", 'Edric', false],
  ["Not that I think much of his business in our village anyway", "Edric does not think much of the trader's business", 'Edric', false],
  ["The trader had no cart of his own, just rode on some other man's horse", "The trader had no cart of his own", 'Edric', false],
  // (q1, 21 Oct)
  ["the rent itself", "The rent is itself", 'Wigmund', true],
  ["Has the eastern trader been to our stream to trade", "The eastern trader has visited our stream", 'Hereswith', true, "Has the eastern trader been to our stream to trade? I wonder."],
  ["They'll bring more if they can't fulfill their initial promise", "The traders will bring more goods if they fail to meet their promise", 'Ceolwulf', false],
  ["the steward has been taking more grain than usual", "The steward takes more grain than usual", 'Oswin', false, "I saw it, the steward has been taking more grain than usual."],
];
let ok = 0;
for (const [q, c, sp, bad, line] of cases) { const w = unsaidWhy(sim, q, c, sp, line || q); const r = !!w === bad; ok += r; console.log(r ? 'ok' : '✗ ', bad ? 'drop' : 'keep', '|', c, '|', w); }
console.log(`${ok}/${cases.length}`);
process.exit(ok === cases.length ? 0 : 1);
