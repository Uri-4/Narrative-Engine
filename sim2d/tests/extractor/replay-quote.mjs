// The quote checks (births.js unsaidWhy) again over a finished --quote run's candidates, without the model: what the current rules
// would keep or drop differently from the run (not the mxbai bar, which needs the words embedded again).
//   node tests/extractor/replay-quote.mjs runs/q2.json
import { readFileSync } from 'fs';
import { unsaidWhy } from '../../src/births.js';
const d = JSON.parse(readFileSync(process.argv[2]));
const sim = { agents: d.agents };
let n = 0, nowKept = 0, nowDropped = 0;
for (const t of d.talks) for (const c of t.candidates || []) {
  const quote = c.quote || c.why?.match(/← "(.*)"$/)?.[1]; if (!quote) continue;
  const lines = t.dialogue.split('\n'), line = lines[(c.line || 1) - 1] || '', speaker = line.split(':')[0].trim();
  if (c.outcome === 'unsaid' && /in no line|not what the words say/.test(c.why)) continue;   // (not rules this replays)
  n++;
  const claim = c.raw || c.label, was = c.outcome === 'unsaid', why = unsaidWhy(sim, quote, claim, speaker, line.replace(/^[^:]+:\s*/, ''));
  if (was && !why) { nowKept++; console.log(`now KEPT  ${claim}  ← "${quote}"  (was: ${c.why.split(' ←')[0]})`); }
  if (!was && why) { nowDropped++; console.log(`now DROP  ${claim}  ← "${quote}"  [${why}]`); }
}
console.log(`${n} checked: ${nowKept} now kept, ${nowDropped} now dropped`);
