// Shared belief and membership per family branch (Uri, 26 Oct). A family is a sentence and all that descends from it (from links), across
// questions; its branch is the side a sentence takes toward the root (each "against" on the way flips it). For each branch: how many
// sentences and questions, how many villagers hold one of its sentences (heldBy, saved since 26 Oct; older runs give the sum of holdings
// per sentence, which counts a villager once per question), and how many are in factions whose creed is on it.
//   node tests/fair/branches.mjs runs/<run>.json [top]
import { readFileSync } from 'fs';
const [file, topN = 8] = process.argv.slice(2);
const k = JSON.parse(readFileSync(file)), C = new Map(k.catalogue.map(e => [e.id, e]));
const parent = e => [].concat(e.from ?? e.parent ?? [])[0];
function place(id) {   // [root, side]: side +1 with the root, -1 against it, 0 unknown
  let e = C.get(id), side = 1, n = 0;
  while (e && parent(e) != null && C.has(parent(e)) && n++ < 60) { if (e.stance == null) side = 0; else if (e.stance === 'against') side = -side; e = C.get(parent(e)); }
  return [e?.id ?? id, side];
}
const adults = (k.agents || []).filter(a => !a.gone && a.role !== 'child').length || k.agents?.length || 0;
const grown = new Set((k.agents || []).filter(a => !a.gone && a.role !== 'child').map(a => a.id));
const B = new Map();
for (const e of k.catalogue) {
  const [r, s] = place(e.id), key = `${r}|${s}`;
  if (!B.has(key)) B.set(key, { root: r, side: s, ids: [], q: new Set(), who: new Set(), sum: 0, members: new Set() });
  const b = B.get(key); b.ids.push(e.id); b.q.add(e.topic);
  for (const a of k.heldBy?.[e.id] || []) if (grown.has(a)) b.who.add(a);   // (heldBy has the children too)
  b.sum += k.holders?.[e.id]?.[k.lens || 'evidence']?.dom || 0;
}
const branchOfId = new Map(); for (const b of B.values()) for (const id of b.ids) branchOfId.set(id, b);
for (const f of k.factions || []) for (const id of new Set([f.core, ...(f.creed || []), f.rally?.for].filter(Boolean))) { const b = branchOfId.get(id); if (b) for (const m of Object.keys(f.members || {})) b.members.add(m); }
const held = b => k.heldBy ? b.who.size : b.sum;
const list = [...B.values()].filter(b => held(b) > 0).sort((x, y) => held(y) - held(x));
const sideW = s => s > 0 ? 'with' : s < 0 ? 'against' : 'unsure';
console.log(`${file}: ${adults} grown villagers, ${B.size} branches, ${list.length} held; ${k.heldBy ? 'villagers holding (each once)' : 'holdings summed over sentences (no heldBy: a villager counts once per question)'}`);
for (const b of list.slice(0, +topN)) {
  const fam = [...B.values()].filter(x => x.root === b.root), other = fam.filter(x => x !== b && x.side === -b.side && held(x) > 0);
  console.log(`- ${held(b)}${k.heldBy ? ` of ${adults}` : ''} hold · ${b.ids.length} sentences, ${b.q.size} questions · ${sideW(b.side)} the root · in factions on it: ${b.members.size}` +
    `${other.length ? ` · the other side: ${other.map(held).join('+')} hold` : ''}\n    root: ${C.get(b.root)?.label?.slice(0, 110)}`);
}
// what talk went to, by story (sim.talkFam, saved since 26 Oct): the share the biggest stories took
if (k.talkFam && Object.keys(k.talkFam).length) {
  const T = Object.entries(k.talkFam).sort((x, y) => y[1] - x[1]), all = T.reduce((s, [, n]) => s + n, 0);
  console.log(`talk by story (forefront by ${k.frontBy || 'question'}): ${all} topics chosen, ${T.length} stories; the top ones:`);
  for (const [r, n] of T.slice(0, 3)) console.log(`  ${(100 * n / all).toFixed(0)}%  ${C.get(r)?.label?.slice(0, 100)}`);
}
