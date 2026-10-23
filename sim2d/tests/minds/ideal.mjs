// The faction question (factions.js: a belief about how things should be can gather a faction), asked inside threadAim, on the
// real planner model: beliefs from L1 (23 Oct) that are happenings, matters of fact or about what someone is like (no), and
// beliefs about how things should be or who should hold power (yes; the first few from L1, the rest written for this test).
// Both ways of asking (MIND.idealAsk), and whether the aims still come back. GPU: run it through ashwick-gpu.
//   node tests/minds/ideal.mjs
import { threadAim, MIND } from '../../src/minds.js';

const no = ['Beorn does not trust the eastern trader.', 'The trader failed to deliver salt.', 'Aldred predicts a harsh winter.', 'The river is weak now',
  'Hild works long hours', 'Bandits hold up salt cart', 'Beorn looks at Wilfrith Wanderer.', 'Ceolwulf is quieting', 'Hild is acting strangely and seems more confident than usual.',
  'The stranger is behind it', "Beorn's ale cellar is empty.", 'Aldred is raising the toll.', 'The miller raises his toll', "The river's flow is connected to the seasons.",
  'Hereward will know', 'Hereward was being cautious.', "Wulfric's grain is hard to get", 'Hereward is a humble farmer', 'The harvest was poor',
  'Aelfwynn seeks personal gain', 'Hild lets wild hogs roam free', 'Ceolwulf pours something in well', "Beorn's prices are suspect", 'Leofrun is curious',
  'Edric suspects the miller swindles Aldred', 'Wulfhere needs grain for Hale', 'Traders from the east came before harvest', "Wulfric's temper"];
const yes = ["Beorn's ways better than Wynflaed.", 'The villagers must agree to investigate the miller', 'Ceolwulf the steward should be dismissed',
  "The miller's toll is unjust", 'The lord has no right to take our grain', 'The village should choose its own reeve', "The priest's tithe is too heavy to bear",
  'Wulfhere is not fit to be steward', 'Grain should be shared out by need, not by rank', 'The steward serves himself, not the village', 'No outsider should trade in Ashwick'];
const ents = ['Beorn of the fen', 'Aldred the smith', 'Hild the alewife', 'Ceolwulf the steward', 'Hereward of the hollow', 'Wulfric of the reeve\'s croft', 'Aelfwynn of the hollow',
  'Wulfhere', 'Edric of the cottages', 'Leofrun of the fen', 'Wynflaed Hereward\'s wife', 'Wilfrith Wanderer', 'the miller', 'the lord', 'the priest'];
const objs = ents.map((name, id) => ({ id, name, also: [] }));

let fail = 0;
for (const how of process.argv[2] ? [process.argv[2]] : ['flag', 'kind']) {
  MIND.idealAsk = how;
  let tp = 0, fp = 0, aims = 0; const wrong = [];
  for (const [label, want] of [...no.map(l => [l, false]), ...yes.map(l => [l, true])]) {
    const out = {}, g = await threadAim(label, { entities: ents, entityObjs: objs, out, seed: 7 });
    if (g) aims++;
    if (out.ideal && want) tp++; else if (out.ideal) fp++;
    if (!!out.ideal !== want) wrong.push(`${want ? 'missed' : 'false yes'}: ${label}`);
  }
  console.log(`${how}: yes on ${tp}/${yes.length} that should be, ${fp}/${no.length} that shouldn't; aims back ${aims}/${no.length + yes.length}`);
  for (const w of wrong) console.log('   ', w);
  if (how === 'kind' && (fp > no.length * 0.15 || tp < yes.length * 0.6)) { console.log('  FAIL'); fail++; }
}
process.exit(fail ? 1 : 0);
