// The free planner's step as a plain command (minds.js plainStep; plan-s13: "you edric confronts Aldred at the forge"). No model.
// node tests/minds/plainstep.mjs
import { plainStep } from '../../src/minds.js';
let bad = 0; const check = (got, want) => { const ok = got === want; if (!ok) bad++; console.log(ok ? '  ok ' : '  ✗  ', JSON.stringify(got), ok ? '' : `(want ${JSON.stringify(want)})`); };
const E = 'Edric of the cottages';
check(plainStep(E, 'Edric confronts Aldred at the forge'), 'confront Aldred at the forge');
check(plainStep(E, 'Edric of the cottages goes to the hall'), 'go to the hall');
check(plainStep(E, 'Edric asks Hild for grain'), 'ask Hild for grain');
check(plainStep(E, 'Edric tries Aldred again'), 'try Aldred again');
check(plainStep(E, 'Edric presses Aldred'), 'press Aldred');
check(plainStep(E, 'Edric has Hild bring ale'), 'have Hild bring ale');
check(plainStep(E, 'ask Hild for grain'), 'ask Hild for grain');            // already plain: as it was
check(plainStep(E, "Edric's men watch the mill"), "Edric's men watch the mill");   // not the doer: as it was
check(plainStep(E, 'Aldred is asked about it'), 'Aldred is asked about it');     // someone else first: as it was
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
