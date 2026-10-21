// The planner's account of what happened may not make up a death (minds.js trueToLedger; t6's outcomes). No model.
//   node tests/minds/ledgertruth.mjs
import { trueToLedger } from '../../src/minds.js';
const ag = ['Aelfwynn', 'Wulfric', 'Edric', 'Aldred', 'Wulfrun', 'Hild', 'Frideswide'].map((n, id) => ({ id, name: n, gone: null }));
ag[0].gone = 'dead'; ag[5].gone = 'dead';
const sim = { agents: ag, ledger: [{ kind: 'death', who: [0, 1], text: 'Aelfwynn of the hollow was killed by Wulfric' }, { kind: 'death', who: [5], text: 'Hild the alewife died of the sickness' }] };
const cases = [
  ["Aelfwynn of the hollow was killed by Edric's back turn", false], ["Aelfwynn was killed by wild hogs, brought about by Aldred's inaction", false],
  ['Wulfric killed Aelfwynn at the brook', true], ['Hild died of the sickness', true], ['Hild was murdered by Aldred', false],
  ['Aldred was killed by Edric', false], ['Wulfrun got the grain from Aldred', true],
];
let ok = 0;
for (const [n, keep] of cases) { const r = !!trueToLedger(sim, n) === keep; ok += r; if (!r) console.log(`✗ ${keep ? 'dropped' : 'kept'}: ${n}`); }
console.log(ok === cases.length ? 'all passed' : `${ok}/${cases.length}`); process.exit(ok === cases.length ? 0 : 1);
