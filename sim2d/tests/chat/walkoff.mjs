// a villager who walks off or says nothing still heard the player: the player's lines go to the extractor (births.js chatLines)
import { chatLines } from '../../src/births.js';
const said = 'I am a traveller. Last night I saw the steward load the lord\'s grain onto his own cart.';
const cases = [
  ['silent', chatLines(said, '...', 'Hild'), l => l.length === 2 && l.every(x => x.startsWith('Stranger: '))],
  ['empty', chatLines(said, '', 'Hild'), l => l.length === 2 && l.every(x => x.startsWith('Stranger: '))],
  ['reply', chatLines(said, 'Is that so? I never trusted him.', 'Hild'), l => l.some(x => x.startsWith('Hild: ')) && l.some(x => x.includes('grain'))],
];
let bad = 0;
for (const [n, l, ok] of cases) if (!ok(l)) { bad++; console.log('FAIL', n, l); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
