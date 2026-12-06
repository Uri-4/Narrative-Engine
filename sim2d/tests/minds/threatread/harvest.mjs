// Cases for the step reader's threat reading (10 Nov; Uri: "threats should be possible but not common unless things get heated
// first"). From the l10 plan logs (6 Nov, four 5-day runs): the planner's own action and the reader's prompt as logged. 40 plans the
// reader made a threat and 20 it read otherwise, per set, by a fixed shuffle (wide: 80 more read otherwise, unlabelled). tune = the a runs, held = the b runs.
//   node tests/minds/threatread/harvest.mjs   → tests/minds/threatread/cases.json (labels added by hand in labels.json)
import { readFileSync, writeFileSync } from 'fs';
const here = new URL('.', import.meta.url).pathname, runs = here + '../../../runs/l10/';
const J = s => { if (typeof s !== 'string') return s; try { return JSON.parse(s); } catch { return null; } };
const rnd = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const out = {};
for (const [set, files] of [['tune', ['a-s5', 'a-s13']], ['held', ['b-s5', 'b-s13']]]) {
  const all = [];
  for (const f of files) readFileSync(runs + f + '-plans.jsonl', 'utf8').trim().split('\n').forEach((l, i) => { const x = J(l), r = J(x?.read?.answer), a = J(x?.answer);
    if (r?.move && a?.action && x.read.prompt) all.push({ id: `${f}:${i}`, t: x.t, aim: x.aim, action: a.action.trim(), prompt: x.read.prompt, was: r.move, wasHow: r.how }); });
  const R = rnd(set === 'tune' ? 11 : 23), pick = (xs, n) => xs.map(x => [R(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  const seen = new Set(), uniq = xs => xs.filter(x => !seen.has(x.action) && seen.add(x.action));
  const thr = pick(uniq(all.filter(x => x.was === 'threaten')), 40), rest = uniq(all.filter(x => x.was !== 'threaten')), oth = pick(rest, 20);
  out[set] = [...thr, ...oth];
  // wide: 80 more of the tune runs' plans not read as a threat (unlabelled: to see which other readings a wording changes)
  if (set === 'tune') out.wide = pick(rest.filter(x => !oth.includes(x)), 80);
  // held2: a second held-out set from the b runs (the first showed the candidate losing threats said as "at bladepoint", and its
  // wording was changed for that, so the first is no longer unseen)
  if (set === 'held') { const R2 = rnd(41), p2 = (xs, n) => xs.map(x => [R2(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
    out.held2 = [...p2(all.filter(x => x.was === 'threaten' && !thr.includes(x) && !thr.some(y => y.action === x.action)).filter((x, i, xs) => xs.findIndex(y => y.action === x.action) === i), 40), ...p2(rest.filter(x => !oth.includes(x)), 20)]; }
}
writeFileSync(here + 'cases.json', JSON.stringify(out, null, 1));
for (const s in out) console.log(s, out[s].length, 'cases');
