// Memetic fitness of a run (6 Dec, Uri: "I want a measure of ... memetic fitness"). No model: read from what the run saved.
// A claim's fitness is how far along the chain it and its descendants got, and how widely:
//   said (born in talk) → retold (a version of it born again) → held widely → taken up as a goal → a plot of two or more
//   → a deed done for it → that deed's news argued over in new talk (a claim born of the news)
// A family is a claim and everything born from it (catalogue "from"), counted together, as the sim's own lens counts a story.
//   node tests/fitness.mjs runs/goods2-s5 [runs/other ...]     (several runs: one row each, to compare)
import { readFileSync } from 'fs';
const STAGES = ['said', 'retold', 'held by a fifth', 'a goal', 'a plot of 2+', 'a deed', 'its news argued'];
function fitness(path) {
  const r = JSON.parse(readFileSync(path.replace(/\.json$/, '') + '.json', 'utf8')), held = r.heldBy || {};
  const cat = Object.fromEntries(Object.values(r.catalogue || {}).map(c => [c.id, c]));   // (saved as a list: keyed by id here)
  const grown = new Set((r.agents || []).filter(a => a.role !== 'child').map(a => a.id)), adults = grown.size || 1;   // (reach: grown villagers, the dead too)
  const rootOf = id => { const seen = new Set(); while (cat[id]?.from && cat[cat[id].from] && !seen.has(id)) { seen.add(id); id = cat[id].from; } return id; };
  const fam = {}; for (const id of Object.keys(cat)) (fam[rootOf(id)] ||= []).push(id);
  const famOf = id => id && cat[id] ? rootOf(id) : null, F = {};
  const get = root => F[root] ||= { root, members: fam[root]?.length || 1, retold: 0, reach: new Set(), goals: 0, plot: 0, deeds: 0, argued: 0 };
  for (const [root, ids] of Object.entries(fam)) { const f = get(root); f.retold = ids.length - 1 + ids.reduce((s, i) => s + (cat[i].reinventions || 0), 0);
    for (const i of ids) for (const h of held[i] || []) if (grown.has(h)) f.reach.add(h); }
  const goalFroms = [...Object.values(r.minds || {}).map(m => m.goal?.from), ...(r.ledger || []).map(e => e.goal?.from)].filter(Boolean);
  for (const g of new Set(goalFroms)) { const k = famOf(g); if (k) get(k).goals++; }
  for (const p of r.plots || []) { const k = famOf(p.from); if (k && Object.keys(p.members || {}).length >= 2) get(k).plot++; }
  const plotFam = Object.fromEntries((r.plots || []).map(p => [p.id, famOf(p.from)]));
  const newsFam = {};
  for (const e of r.ledger || []) { const k = famOf(e.goal?.from) || plotFam[e.goal?.plot]; if (!k || e.level !== 'step') continue; get(k).deeds++; if (e.claim) newsFam[e.claim] = k; }
  for (const c of Object.values(cat)) { let up = c.from, n = 0; while (up && n++ < 50) { if (newsFam[up] && newsFam[up] !== rootOf(c.id)) { get(newsFam[up]).argued++; break; } if (newsFam[up]) { get(newsFam[up]).argued++; break; } up = cat[up]?.from; } }
  const rows = Object.values(F).filter(f => cat[f.root]?.origin?.kind !== 'event' || f.goals);
  for (const f of rows) { f.reach = f.reach.size / adults;
    f.stage = f.argued ? 6 : f.deeds ? 5 : f.plot ? 4 : f.goals ? 3 : f.reach >= 0.2 ? 2 : f.retold ? 1 : 0; }
  return { r, rows, cat };
}
const paths = process.argv.slice(2); if (!paths.length) { console.log('node tests/fitness.mjs runs/<run> [...]'); process.exit(1); }
for (const p of paths) {
  const { r, rows, cat } = fitness(p), n = rows.length, at = s => rows.filter(f => f.stage >= s).length;
  console.log(`\n${p}: ${n} claim families born of talk, to day ${Math.floor((r.secs ? 0 : 0) + (Math.max(0, ...Object.values(cat).map(c => c.bornAt || 0)) / 1440)).toFixed(0)}`);
  const tf = Object.values(r.talkFam || {}), tsum = tf.reduce((x, y) => x + y, 0);
  console.log(`  the biggest story's share of what was talked of: ${tsum ? (100 * Math.max(...tf) / tsum).toFixed(0) : '?'}% of ${tsum} meetings`);
  console.log('  how far along the chain they got (each row counts those that got at least that far):');
  STAGES.forEach((s, i) => console.log(`    ${s.padEnd(17)} ${String(at(i)).padStart(4)}  ${(100 * at(i) / (n || 1)).toFixed(0).padStart(3)}%`));
  const top = rows.sort((a, b) => b.stage - a.stage || b.reach - a.reach).slice(0, 5);
  console.log('  the fittest families:');
  for (const f of top) console.log(`    [${STAGES[f.stage]}] held by ${(100 * f.reach).toFixed(0)}%, ${f.members} versions, ${f.goals} goals, ${f.plot} plots, ${f.deeds} deeds, news argued ${f.argued}×\n      "${(cat[f.root]?.label || f.root).slice(0, 130)}"`);
}
