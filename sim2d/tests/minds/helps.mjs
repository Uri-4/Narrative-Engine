// Does a plan help or harm the one it names (minds.js helpsTarget, one call per plot, the bigger model)? On aims from
// real runs. (LLM) node tests/minds/helps.mjs
const { helpsTarget, MIND } = await import('../../src/minds.js');
const cases = [["clear Beorn's name", 'Beorn', true], ['drive Beorn out of Ashwick', 'Beorn', false], ['find out who accused Wilfrith', 'Wilfrith', true],
  ['confront Wulfric publicly', 'Wulfric', false], ['see Hild punished for the salt', 'Hild', false], ['make sure Edric gets his due share', 'Edric', true],
  ['protect Hild from the reeve', 'Hild', true], ["stop Wilfrith's suspicious activities", 'Wilfrith', false], ["clear Godwin's wife name", 'Godwin', true],
  ['investigate Wilfrith Wanderer\'s involvement', 'Wilfrith Wanderer', false], ['get Aldred to pay back what he owes', 'Aldred', false], ['find Osgyth a good match', 'Osgyth', true]];
let ok = 0, wrong = 0;
for (const [aim, target, want] of cases) { const r = await helpsTarget({}, { aim, target }); ok += r === want; wrong += r !== null && r !== want; console.log(r === want ? 'ok' : 'XX', aim, '→', r); }
console.log(`${ok} / ${cases.length} right, ${wrong} wrong (undecided keeps the named one out)`); if (wrong > 1) process.exit(1);
