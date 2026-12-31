// Small-sim score (Uri, 14 Dec): "a story and 1:1 event to meme".
//   event → meme: of the things that happened (deeds in the ledger, world events in the catalogue), how many were then
//   talked of in the villagers' own words: a claim born in talk that descends from the event's news. 1:1 = every one.
//   story: a thread that ran the whole chain: a talk-born claim → taken up as a goal → a deed done for it → the deed talked of.
//   node tests/small/score.mjs runs/small/<name> [...]          (--log: also append one line to runs/small/index.jsonl)
import { readFileSync, appendFileSync, existsSync } from 'fs';
const LOG = process.argv.includes('--log');
for (const p of process.argv.slice(2).filter(a => !a.startsWith('--'))) {
  const base = p.replace(/\.json$/, ''); if (!existsSync(base + '.json')) { console.log(`${p}: no run file (the run failed: see ${base}.log)`); continue; }
  const r = JSON.parse(readFileSync(base + '.json', 'utf8'));
  const cat = Object.fromEntries(Object.values(r.catalogue || {}).map(c => [c.id, c]));
  const talkBorn = c => c?.origin?.kind === 'conversation';
  const kids = {}; for (const c of Object.values(cat)) if (c.from) (kids[c.from] ||= []).push(c.id);
  const talkedOf = id => { const st = [...(kids[id] || [])], seen = new Set(); while (st.length) { const k = st.pop(); if (seen.has(k)) continue; seen.add(k); if (talkBorn(cat[k])) return cat[k]; st.push(...(kids[k] || [])); } return null; };
  const rootOf = id => { const s = new Set(); while (cat[id]?.from && cat[cat[id].from] && !s.has(id)) { s.add(id); id = cat[id].from; } return id; };
  const plotFrom = Object.fromEntries((r.plots || []).map(p => [p.id, p.from]));
  const deeds = (r.ledger || []).filter(e => e.level === 'step' && e.claim && cat[e.claim]);
  const events = [
    ...deeds.map(e => ({ what: e.text, news: e.claim, deed: true, from: e.goal?.from || plotFrom[e.goal?.plot] })),
    ...Object.values(cat).filter(c => c.origin?.kind === 'event').map(c => ({ what: c.label, news: c.id })),
  ];
  const seen = new Set(), ev = events.filter(e => !seen.has(e.news) && seen.add(e.news)).map(e => ({ ...e, talk: talkedOf(e.news) }));
  const n = ev.filter(e => e.talk).length;
  // stories: deeds done for a goal that came from talk, whose news was then talked of
  const stories = ev.filter(e => e.deed && e.talk && e.from && talkBorn(cat[rootOf(e.from)]));
  const storyRoots = [...new Set(stories.map(e => rootOf(e.from)))];
  const grown = (r.agents || []).filter(a => a.role !== 'child').length;
  const day = Math.max(0, ...(r.talks || []).map(t => t.t || t.at || 0)) / 1440;
  const goals = new Set([...Object.values(r.minds || {}).map(m => m.goal?.from), ...(r.ledger || []).map(e => e.goal?.from)].filter(Boolean)).size;
  const row = { run: base.split('/').pop(), at: new Date().toISOString().slice(0, 16), seed: r.seed, args: r.args, grown, talks: (r.talks || []).length,
    day: +day.toFixed(2), secs: Math.round(r.secs || 0), claims: Object.keys(cat).length, goals, deeds: deeds.length,
    events: ev.length, memed: n, memePct: ev.length ? Math.round(100 * n / ev.length) : 0, stories: storyRoots.length,
    storyLines: storyRoots.slice(0, 3).map(id => cat[id].label.slice(0, 120)),
    missed: ev.filter(e => !e.talk).slice(0, 5).map(e => e.what.replace(/⟨\d+⟩/g, '').slice(0, 100)) };
  console.log(`\n${base}: ${grown} grown villagers, ${row.talks} talks, to day ${row.day} in ${row.secs}s`);
  console.log(`  event → meme: ${n} of ${ev.length} events were talked of in the villagers' own words (${row.memePct}%)`);
  console.log(`  stories (talk → goal → deed → the deed talked of): ${row.stories}   [claims ${row.claims}, goals ${goals}, deeds ${deeds.length}]`);
  for (const s of row.storyLines) console.log(`    ★ "${s}"`);
  for (const e of ev.slice(0, 30)) console.log(`    ${e.talk ? '✓' : '·'} ${e.what.replace(/⟨\d+⟩/g, '').slice(0, 90)}${e.talk ? `\n        → "${e.talk.label.slice(0, 100)}"` : ''}`);
  if (LOG) appendFileSync('runs/small/index.jsonl', JSON.stringify(row) + '\n');
}
