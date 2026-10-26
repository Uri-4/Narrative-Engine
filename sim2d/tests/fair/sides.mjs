// Contradiction across one story (Uri, 26 Oct: "they should not hold contradictory memes"). A story (a lineage family) runs over
// many questions, each with its own dominant view; a villager whose dominant views put them on both sides of one story holds
// contradictory beliefs. Per family: how many villagers hold it at all, on one side only, on both; and how deep its lines run.
//   node tests/fair/sides.mjs runs/<run>.json [top]
import { readFileSync } from 'fs';
const [file, topN = 8] = process.argv.slice(2), k = JSON.parse(readFileSync(file, 'utf8'));
const C = new Map([...(k.catalogue || []), ...(k.goneEntries || [])].map(e => [e.id, e]));
const line = id => { let e = C.get(id), sign = 1, depth = 0; const seen = new Set();
  while (e && (e.from ?? e.parent) != null && !seen.has(e.id)) { seen.add(e.id); if (e.stance === 'against') sign = -sign; else if (e.stance == null) sign = null ?? sign; depth++; const up = C.get(e.from ?? e.parent); if (!up) break; e = up; }
  return { root: e?.id ?? id, sign, depth }; };
const fam = new Map();
for (const [cid, ids] of Object.entries(k.heldBy || {})) { const l = line(cid), f = fam.get(l.root) || { plus: new Set(), minus: new Set(), depths: [], q: new Set() };
  for (const a of ids) (l.sign > 0 ? f.plus : f.minus).add(a); f.depths.push(l.depth); f.q.add(C.get(cid)?.topic); fam.set(l.root, f); }
const rows = [...fam].map(([r, f]) => { const both = [...f.plus].filter(a => f.minus.has(a)).length, all = new Set([...f.plus, ...f.minus]).size;
  return { r, all, both, plus: f.plus.size - both, minus: f.minus.size - both, q: f.q.size, maxDepth: Math.max(...f.depths), meanDepth: f.depths.reduce((s, x) => s + x, 0) / f.depths.length }; })
  .sort((x, y) => y.all - x.all);
const tot = rows.reduce((s, x) => ({ all: s.all + x.all, both: s.both + x.both }), { all: 0, both: 0 });
console.log(`${file}: ${rows.length} stories held; holders on both sides of a story: ${tot.both} of ${tot.all} (summed over stories)`);
for (const x of rows.slice(0, +topN)) console.log(`- ${x.all} hold · ${x.plus} with only · ${x.minus} against only · ${x.both} BOTH · ${x.q} questions · lines ${x.meanDepth.toFixed(1)} deep on average, ${x.maxDepth} at most\n    ${C.get(x.r)?.label?.slice(0, 100)}`);
