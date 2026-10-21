// An agentic player for headless play runs (Uri, 21 Oct: "a more complex player that behaves more agentically: seeking out,
// following a storyline"). Never looks at the taste. It picks a storyline by plain drama words (a wrong, a plan, a feud), seeks
// out the people in it (the leader, the one it's against, those not yet decided), tells each what the others said, asks them
// to take a side; drops it when it goes cold or ends, and picks up the next. No model.
//   node tests/play/agent.mjs runs/play-t4 [seed]
import { readFileSync, writeFileSync, existsSync } from 'fs';
const dir = process.argv[2]; let seed = Number(process.argv[3] || 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pick = xs => xs[Math.floor(rnd() * xs.length)];
const DRAMA = /\b(stole|stolen|thief|theft|cheat\w*|lie[ds]?|liar|murder\w*|kill\w*|dead|died|drove|driven|accus\w*|guilty|blame\w*|debt|owe[sd]?|plan|plot|confront\w*|against|secret|betray\w*|fraud|hid\w*|stranger|starv\w*|hungry|fight|feud|revenge|wrong|unfair|cruel|love[sd]?|romantic|feelings for|affair|court\w*|motive|ulterior|extra|favou?r\w*|bribe\w*|suspicious|hiding|hoard\w*)\b/gi;   // (t4: 'romantic feelings', 'ulterior motive' were missed)
const drama = s => (s.match(DRAMA) || []).length;
let story = null, cold = 0, told = [], idle = 0;   // told: [who, what] they said about the story, to pass on
const firstNames = t => t.people.map(p => p.split(' (')[0]);
// ("Wynflaed Hereward's wife" is not Hereward)
const namesIn = (t, s) => firstNames(t).filter(n => new RegExp(`\\b${n.split(' ')[0]}\\b(?!'s (wife|son|daughter))`).test(s));
for (let n = 0; ; n++) {
  const f = `${dir}/turn-${n}.json`;
  for (let s = 0; !existsSync(f); s++) { if (s > 3600 * 6) process.exit(0); await new Promise(r => setTimeout(r, 1000)); }
  await new Promise(r => setTimeout(r, 300));
  const t = JSON.parse(readFileSync(f, 'utf8'));
  // what the last one said: kept to pass on, and whether the story is still alive
  const last = (t.last?.said || []).flatMap(s => (s.claims || []).filter(c => !/^vague/.test(c)).map(c => c.replace(/^\w+: /, '')));
  if (story) {
    const alive = [...last, ...t.saying, ...t.plots, ...(t.overheard || [])].some(x => story.names.some(nm => x.includes(nm.split(' ')[0])) && drama(x));
    cold = alive ? 0 : cold + 1;
    for (const c of last) if (story.names.some(nm => c.includes(nm.split(' ')[0]))) told.unshift([t.last.to, c]);
    told = told.slice(0, 5);
    if (cold >= 4) story = null;
  }
  // a new storyline: the most dramatic plan, else what is said or overheard
  if (!story) {
    const plan = p => p.replace(/ \(\d+(, [a-z]+)*\)$/, '');
    const cands = [...t.plots.map(p => [`there is a plan to ${plan(p)}`, drama(p) + 3]), ...last.map(c => [c, drama(c) + 1]), ...t.saying.map(s => [s.replace(/ \(\d+% hold it\)$/, ''), drama(s)]), ...(t.overheard || []).map(o => [o.split(': "')[1]?.replace(/"$/, '') || o, drama(o)])]
      .filter(([s, d]) => d > 0 && namesIn(t, s).length).map(([s, d]) => [s, d + (namesIn(t, s).length > 1 ? 2 : 0)]).sort((a, b) => b[1] - a[1]);
    // nothing dramatic for a while: the most-held story that names someone
    const pick = cands.length ? cands[0][0] : ++idle >= 6 ? t.saying.map(s => s.replace(/ \(\d+% hold it\)$/, '')).find(s => namesIn(t, s).length) : null;
    if (pick) { story = { what: pick, names: namesIn(t, pick) }; cold = 0; told = []; idle = 0; console.log(`  ★ story: ${story.what} [${story.names.join(', ')}]`); }
  }
  let who, say;
  if (story) {
    // seek out someone in it, or someone who has not yet taken a side, not the one just spoken to
    const inIt = story.names.filter(nm => nm !== t.last?.to), others = firstNames(t).filter(nm => !story.names.includes(nm) && nm !== t.last?.to);
    who = inIt.length && rnd() < 0.6 ? pick(inIt) : pick(others.length ? others : firstNames(t));
    const about = story.what.replace(/\.$/, '').replace(/^(The|A|An|Some|There) /, w => w.toLowerCase()), relay = told.find(([w]) => w !== who);
    say = [relay ? `${relay[0].split(' ')[0]} told me that ${relay[1].replace(/\.$/, '').replace(/^(The|A|An|Some|There) /, w => w.toLowerCase())}. What do you make of it?` : `They say ${about}. What do you know of it?`,
      story.names.includes(who) ? 'What will you do now?' : `Whose side are you on, ${story.names.map(x => x.split(' ')[0]).slice(0, 2).join(' or ')}?`];
  } else { who = pick(firstNames(t)); say = ['What is the news in the village?', 'Has anyone wronged you lately?']; }
  writeFileSync(`${dir}/move-${n}.json`, JSON.stringify({ to: who, say }));
  console.log(`${t.time} → ${who}: ${say.join(' / ')}`);
}
