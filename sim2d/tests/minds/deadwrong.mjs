// An aim that speaks of someone still in the village as gone, dead or missing is built on a false rumour (minds.js deadWrong,
// in grounded). No LLM. node tests/minds/deadwrong.mjs
import { deadWrong } from '../../src/minds.js';
const sim = { agents: [{ name: "Osgyth Beorn's wife" }, { name: 'Beorn of the fen' }, { name: 'Hild the alewife', gone: 'driven out' }, { name: 'Wulfric of the croft' }] };
const cases = [["answer for Osgyth's disappearance", true], ["find out who killed Osgyth's brother", false], ["avenge Hild's death", false],
  ['find where Beorn went', true], ['prove Beorn is dead', true], ['make Wulfric pay for the death of Beorn', true], ['see who murdered Beorn', true],
  ["clear Osgyth's name", false], ["find who killed Beorn's pig", false], ['stop the killing of the hogs', false]];
let bad = 0;
for (const [a, want] of cases) if (deadWrong(sim, a) !== want) { bad++; console.log('FAIL', a, !want); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
