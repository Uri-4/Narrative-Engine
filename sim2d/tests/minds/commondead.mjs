// The setting's bar counts only the living who know an event (ledger.js isCommon): the dead and the driven out know nothing more,
// and the bar is a share of the living. No LLM. node tests/minds/commondead.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { record, isCommon, LEDGER } from '../../src/ledger.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
const sim = new Sim({ seed: 5, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
const adults = sim.agents.filter(a => a.role !== 'child'), need = Math.ceil(LEDGER.common * adults.length);
// known by just enough of the village for the plain bar; then some of them die
const knowers = adults.slice(0, need);
const e = record(sim, { kind: 'gave up', level: 'goal', text: 'Someone gave up', who: [], known: Object.fromEntries(knowers.map(a => [a.id, 'heard'])) });
check('known by enough of the living: in the setting', isCommon(sim, e));
// (ten die: with the bar rounded up, fewer could leave a share of the living still over it)
for (const a of knowers.slice(0, 10)) sim.removeAgent(a.id, 'dead');
check('ten of those who knew it die: no longer enough of the living know it', !isCommon(sim, e), `${need - 10} of ${adults.length - 10} living`);
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
