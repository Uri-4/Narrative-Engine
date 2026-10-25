// A thread-following player for headless play runs (Uri, 22 Oct: the naive bot "was bad"; a better scripted player as the
// standard test player). No model, the same way every run: it has a fixed taste, follows one or two threads at a time, asks the
// people a story names, puts it to the accused, asks others what they make of them, sometimes passes it on, and drops a thread
// that goes quiet or when a juicier one turns up.  node tests/play/thread.mjs runs/play-x [seed]
// PLACEHOLDER: the taste words and the turn shares.
import { readFileSync, writeFileSync, existsSync } from 'fs';
const dir = process.argv[2]; let seed = Number(process.argv[3] || 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = xs => xs[Math.floor(rnd() * xs.length)];
// its taste: what makes a story worth following (fixed, so every run is played alike)
const TASTE = [[/\b(kill|killed|murder|dead|death|blood)\w*/i, 3], [/\b(stole|steal|thief|theft|took|hoard)\w*/i, 2.5], [/\b(lie|lied|lies|liar|secret|hid|hides|hiding)\w*/i, 2],
  [/\b(cheat|unfair|greed|cruel|corrupt|cursed|witch|devil)\w*/i, 2], [/\b(lord|steward|priest|miller|reeve)\b/i, 1], [/\b(driven out|drive .* out|threat|bladepoint)\b/i, 2]];
const score = c => TASTE.reduce((s, [rx, w]) => s + (rx.test(c) ? w : 0), 0);
let threads = [], heard = [];   // threads: { claim, names, asked: Set, quiet }
const firstOf = p => p.split(' (')[0];
for (let n = 0; ; n++) {
  const f = `${dir}/turn-${n}.json`;
  for (let s = 0; !existsSync(f); s++) { if (s > 36000 * 6) process.exit(0); await new Promise(r => setTimeout(r, 100)); }   // (every 0.1 s)
  await new Promise(r => setTimeout(r, 50));
  const t = JSON.parse(readFileSync(f, 'utf8'));
  // (curiosity.js) someone came up to you and spoke first: answer them
  if (t.came) { const say = ['You sought me out. What do you want of me?', 'Who else is talking about me?']; writeFileSync(`${dir}/move-${n}.json`, JSON.stringify({ to: t.came.by, say })); console.log(`${t.time} ← ${t.came.by} came up: ${t.came.says}`); continue; }
  const people = t.people.map(firstOf), short = p => p.split(' ')[0];
  // what it was just told, and what the village is saying
  const fresh = [];
  for (const s of t.last?.said || []) for (const c of s.claims || []) { const l = c.replace(/^\w+: /, ''); if (l && !/^(vague|rejected)/.test(c)) fresh.push(l); }
  for (const s of (t.saying || []).slice(0, 4)) fresh.push(s.replace(/ \(\d+% hold it\)$/, ''));
  heard = [...new Set([...fresh, ...heard])].slice(0, 12);
  // a thread that got news this turn isn't quiet; one quiet for 4 turns is dropped
  for (const th of threads) th.quiet = fresh.some(c => th.names.some(nm => c.includes(nm))) ? 0 : th.quiet + 1;
  threads = threads.filter(th => th.quiet < 4);
  // take up the juiciest new story that names someone about, if it beats what it follows (at most two threads)
  const cand = heard.map(c => ({ c, s: score(c), names: people.filter(p => c.includes(short(p))).map(short) })).filter(x => x.s >= 2 && x.names.length && !threads.some(th => th.claim === x.c)).sort((a, b) => b.s - a.s)[0];
  if (cand && (threads.length < 2 || cand.s > Math.min(...threads.map(th => score(th.claim))))) {
    if (threads.length >= 2) threads.sort((a, b) => score(a.claim) - score(b.claim)).shift();
    threads.push({ claim: cand.c, names: cand.names, asked: new Set(), quiet: 0 });
  }
  let who, say;
  const th = threads.length ? pick(threads) : null, r = rnd();
  const lower = c => c.replace(/\.$/, '').replace(/^(The|A|An|Some|Someone)\b/, x => x.toLowerCase());   // (a name keeps its capital)
  const named = th && people.filter(p => th.names.includes(short(p)) && !th.asked.has(p));
  if (th && named.length && r < 0.4) {   // put it to the one it's about, once: as "you"
    who = pick(named); const you = lower(th.claim).replace(new RegExp(`\\b${short(who)}('s)?\\b`), (m, s) => s ? 'your' : 'player');
    say = [`People say ${you}. Is it true?`, `Why would they say that about you?`];
  } else if (th && r < 0.75) {   // ask someone it hasn't asked what they make of it
    const others = people.filter(p => !th.asked.has(p) && !th.names.includes(short(p)));
    who = others.length ? pick(others) : pick(people);
    say = [`What do you make of ${th.names[0]}? I heard ${lower(th.claim)}.`, `Who else knows about it?`];
  } else if (th && r < 0.85) {   // pass it on, as if sure
    who = pick(people); say = [`Have you heard? ${th.claim.replace(/\.?$/, '.')}`, `What will people do about it?`];
  } else {   // look for something new
    who = pick(people); say = ['What is the news in the village?', 'Who has been causing trouble lately?'];
  }
  if (th) th.asked.add(who);
  writeFileSync(`${dir}/move-${n}.json`, JSON.stringify({ to: who, say }));
  console.log(`${t.time} → ${who}: ${say[0]}${th ? `   [thread: ${th.claim}]` : ''}`);
}
