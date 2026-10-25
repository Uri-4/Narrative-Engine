// Fresh cases for the fair retest (Uri, 25 Oct), from runs no earlier test drew on: H2-H4 (Haiku plays, 24-25 Oct), L9p2-s13,
// L7p2-s7. Plans and agreements are rare, so half of those sets are drawn from lines with plan or offer words, half at random.
// Seeded: the same cases each time.  node tests/fair/harvest.mjs > tests/fair/cases-raw.json
import { readFileSync } from 'fs';
import { makeRng } from '../../src/rng.js';
const rng = makeRng(2510), pick = (a, n) => { const b = [...a], out = []; while (b.length && out.length < n) out.push(b.splice(rng.int(b.length), 1)[0]); return out; };
const talks = [];
for (const f of ['H2-s13', 'H3-s13', 'H4-s13', 'L9p2-s13', 'L7p2-s7']) {
  const p = `runs/${f}.json`; let r; try { r = JSON.parse(readFileSync(p, 'utf8')); } catch { continue; }
  for (const t of r.talks.filter(t => t.dialogue)) talks.push({ run: f, t: t.t, you: t.a === 'player' || t.b === 'player', d: (t.agreeText ? [t.agreeText.before, t.agreeText.now].filter(Boolean).join('\n') : t.dialogue) });
}
const seen = new Set(), uniq = talks.filter(x => !seen.has(x.d) && seen.add(x.d));
const lines = d => d.split('\n'), who = l => l.split(':')[0].trim();
// rumours: 15 village talks of 4 lines between two
const village = uniq.filter(x => !x.you && lines(x.d).length === 4 && new Set(lines(x.d).map(who)).size === 2);
const rumours = pick(village, 15);
// goals: one speaker's lines in a talk; half with plan words
const PLANW = /\b(i'll|i will|i mean to|i'm going to|let's|let us|i intend|we'll|we must|i want to|meet me|come with me)\b/i;
const speakers = uniq.filter(x => !x.you).flatMap(x => [...new Set(lines(x.d).map(who))].map(w => ({ run: x.run, t: x.t, who: w, lines: lines(x.d).filter(l => who(l) === w).map(l => l.replace(/^[^:]+:\s*/, '')) })));
const used = new Set(rumours.map(r => r.d));
const sp = speakers.filter(s => s.lines.length && !used.has(s.lines.join()));
const goals = [...pick(sp.filter(s => PLANW.test(s.lines.join(' '))), 30), ...pick(sp.filter(s => !PLANW.test(s.lines.join(' '))), 30)];
// agreements: whole talks; the stranger's all in, then half with offer words, then at random
const OFFER = /\b(i'll give|i will give|in return|for your|agreed|deal|will you|i'll pay|i will pay|swear|promise|you have my word|i'll do it|yes[,.!])/i;
const yours = uniq.filter(x => x.you), rest = uniq.filter(x => !x.you && !used.has(x.d));
const agreements = [...pick(yours, 20), ...pick(rest.filter(x => OFFER.test(x.d)), 20), ...pick(rest.filter(x => !OFFER.test(x.d)), 20)];
console.log(JSON.stringify({ rumours, goals, agreements }, null, 1));
// (more plan-worded speakers: the first 60 held only 9 plans) printed with: node tests/fair/harvest.mjs --more
if (process.argv.includes('--more')) {
  const taken = new Set(goals.map(g => g.lines.join()));
  const more = pick(sp.filter(s => PLANW.test(s.lines.join(' ')) && !taken.has(s.lines.join())), 30);
  console.error(JSON.stringify(more));
}
