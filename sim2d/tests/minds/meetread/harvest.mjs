// Real talks for the meeting reader's test (tests/minds/meetread): from saved runs, talks after which the first reader booked a
// meeting, and talks with meeting words in them after which it booked none. A fixed-seed sample, written without the reader's
// answers so they can be labelled blind:  node tests/minds/meetread/harvest.mjs runs > /dev/null   → real.json
import fs from 'node:fs'; import path from 'node:path';
import { makeRng } from '../../../src/rng.js';
const files = []; const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name);
  if (f.isDirectory()) walk(p); else if (f.name.endsWith('.json') && fs.statSync(p).size > 2e5 && fs.statSync(p).size < 8e7) files.push(p); } };
walk(process.argv[2] || 'runs'); files.sort();
const WORDS = /\bmeet (me|you|us|at|by|behind|in)\b|\bcome to (my|the|your)\b|\bat (dawn|dusk|midday|noon|nightfall|midnight)\b|\btonight\b|\btomorrow\b|\bafter mass\b|\bon sunday\b/i;
const pos = [], neg = [], seen = new Set();
for (const f of files) { let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
  if (!Array.isArray(j.appointments) || !Array.isArray(j.talks) || !j.agents) continue;
  const name = id => id === 'player' ? 'The stranger' : (j.agents.find(a => a.id === id)?.name || String(id)).split(' ')[0];
  const names = j.agents.filter(a => a.role !== 'child').map(a => a.name.split(' ')[0]);
  for (const r of j.talks) { if (!r.dialogue || seen.has(r.dialogue)) continue; seen.add(r.dialogue);
    const a = r.a ?? r.speaker, b = r.b ?? r.listener;
    const ap = j.appointments.find(x => x.made === r.t && x.who.includes(a) && x.who.includes(b));
    const c = { run: path.relative('runs', f), t: r.t, A: name(a), B: name(b), names, dialogue: r.dialogue, old: ap ? { place: ap.place, at: ap.at } : null };
    if (ap) pos.push(c); else if (WORDS.test(r.dialogue)) neg.push(c); } }
const R0 = makeRng(20261112), rng = () => R0.next(), pick = (xs, k) => { const o = [...xs]; for (let i = o.length - 1; i > 0; i--) { const q = Math.floor(rng() * (i + 1)); [o[i], o[q]] = [o[q], o[i]]; } return o.slice(0, k); };
const out = [...pick(pos, 40).map(c => ({ ...c, from: 'booked' })), ...pick(neg, 40).map(c => ({ ...c, from: 'words' }))].map((c, i) => ({ id: `r${i + 1}`, ...c }));
fs.writeFileSync(new URL('./real.json', import.meta.url), JSON.stringify(out, null, 1));
console.error(`${files.length} files · ${pos.length} talks the first reader booked, ${neg.length} with meeting words and none booked · ${out.length} sampled → real.json`);
