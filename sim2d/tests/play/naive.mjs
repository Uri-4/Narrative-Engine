// A naive player for headless play runs (Uri, 21 Oct: "interact how a naive player would"; "a real player would have near
// constant interaction"). Knows nothing of the mechanics and never looks at the taste: goes to someone about, asks the news,
// and passes on the last thing it was told. No model.  node tests/play/naive.mjs runs/play-t2 [seed]
import { readFileSync, writeFileSync, existsSync } from 'fs';
const dir = process.argv[2]; let seed = Number(process.argv[3] || 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = xs => xs[Math.floor(rnd() * xs.length)];
let heard = [];
for (let n = 0; ; n++) {
  const f = `${dir}/turn-${n}.json`;
  for (let s = 0; !existsSync(f); s++) { if (s > 36000 * 6) process.exit(0); await new Promise(r => setTimeout(r, 100)); }   // (every 0.1 s)
  await new Promise(r => setTimeout(r, 50));
  const t = JSON.parse(readFileSync(f, 'utf8'));
  // (curiosity.js) someone came up to you and spoke first: answer them
  if (t.came) { const say = ['Good day to you. What brings you to me?', 'What else have you heard?']; writeFileSync(`${dir}/move-${n}.json`, JSON.stringify({ to: t.came.by, say })); console.log(`${t.time} ← ${t.came.by} came up: ${t.came.says}`); continue; }
  // what it was just told: the claims of the last talk, newest first
  for (const s of t.last?.said || []) for (const c of s.claims || []) { const l = c.replace(/^\w+: /, ''); if (l && !/^(vague|rejected)/.test(c)) heard.unshift(l); }
  heard = [...new Set(heard)].slice(0, 6);
  // whoever is about: at a place with others, or talking, else anyone grown
  const near = t.people.filter(p => /alehouse|chapel|smithy|hall|talking/.test(p)), all = t.people;
  const who = pick(near.length && rnd() < 0.7 ? near : all).split(' (')[0];
  const news = heard.length && rnd() < 0.75 ? heard[Math.floor(rnd() * Math.min(3, heard.length))] : null;
  const say = news ? [`I heard that ${news.replace(/\.$/, '').replace(/^./, c => c.toLowerCase())}. Do you know anything about it?`, 'What else is going on?']
    : ['Hello! What is the news in the village?', 'Is there anything else I should know?'];
  writeFileSync(`${dir}/move-${n}.json`, JSON.stringify({ to: who, say }));
  console.log(`${t.time} → ${who}: ${say[0]}`);
}
