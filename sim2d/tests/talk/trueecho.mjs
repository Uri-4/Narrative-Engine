// The 4B, asked "what does this line say is true?", answers "Hild says it is true that the miller raised his toll". The reported
// speech rule cut "Hild says", the cleft rule ("it was X that…") then cut "it is … that" and left "True the miller…": 567 of 3,886
// claims in the 6 Nov l10 runs began so. unecho takes the echo off before the other rules see it. The cases are the runs' own. No LLM.
// node tests/talk/trueecho.mjs
const { unecho } = await import('../../src/births.js');
let bad = 0; const check = (got, want) => { const ok = got === want; console.log(ok ? '  ok ' : '  ✗  ', ok ? got : `${got}  (want: ${want})`); if (!ok) bad++; };
const names = ['Hild', 'Edric', 'Dunstan', 'Ordgar', 'Wynflaed'];
const cases = [
  ['Hild says it is true that the miller increased his fee prior to crop failure.', 'the miller increased his fee prior to crop failure.'],
  ['Edric says it is true that a disagreement about salt occurred between the steward and a stranger.', 'a disagreement about salt occurred between the steward and a stranger.'],
  ['Dunstan declares it is true that Ordgar provided twenty-two bushels to Brihtric.', 'Ordgar provided twenty-two bushels to Brihtric.'],
  ['It is true that he needs to secure food for his own household.', 'he needs to secure food for his own household.'],
  ['Hild states the fact that the miller increased his fees.', 'the miller increased his fees.'],
  ['Edric states as a fact that failure to pay rent in time will make winter hard.', 'failure to pay rent in time will make winter hard.'],
  ['True the stolen grain was hidden in the barn.', 'the stolen grain was hidden in the barn.'],
  ['True: Ordgar sold their grain for coin.', 'Ordgar sold their grain for coin.'],
  // kept: a claim that is about truth, and a speaker's frame with no echo in it (the other rules handle those)
  ['True love never runs smooth for Wynflaed.', 'True love never runs smooth for Wynflaed.'],
  ['Hild says the miller raised his toll.', 'Hild says the miller raised his toll.'],
  ['It is true friends who share grain in a bad year.', 'It is true friends who share grain in a bad year.'],
  ['Ordgar is true to his word.', 'Ordgar is true to his word.'],
];
for (const [s, want] of cases) check(unecho(s, names), want);
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
