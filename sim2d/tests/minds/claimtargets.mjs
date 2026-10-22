// How many claims the entity resolver tags (minds.js resolveEntity over entitiesOf), no model: every claim born in a run, with
// its run's village. Prints counts by entity kind and a sample of each.   node tests/minds/claimtargets.mjs runs/a.json ...
import { readFileSync } from 'fs';
const { MIND, entitiesOf, resolveEntity } = await import('../../src/minds.js');
const { WORLD } = await import('../../src/world/world.js');
const { RICH } = await import('../../src/scenario.js');
MIND.targetAlso = t => Object.values(WORLD.kinds).find(k => `the ${k.many}` === t)?.also || [];
const kinds = {}, none = [];
let n = 0;
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  MIND.targets = () => [...new Set((d.creatures || []).map(c => `the ${WORLD.kinds[c.kind].many}`))];
  const ents = entitiesOf({ agents: d.agents, scenario: { entities: RICH.entities }, creatures: d.creatures || [] });
  for (const e of d.catalogue) {
    n++; const t = resolveEntity(ents, e.label);
    if (!t) { none.push(e.label); continue; }
    const k = t.id[0] === 'a' ? 'villager' : t.id[0] === 'h' ? 'household' : t.id[0] === 'c' ? 'creature' : t.id[0] === 'f' ? 'faction' : 'setting';
    (kinds[k] ||= []).push(`${e.label}  [${t.name}]`);
  }
}
console.log(`${n} claims: ${n - none.length} with an entity (${Math.round(100 * (n - none.length) / n)}%)`);
for (const [k, xs] of Object.entries(kinds)) console.log(`\n${k}: ${xs.length}\n  ` + xs.sort(() => 0.5 - Math.random()).slice(0, 6).join('\n  '));
console.log(`\nno entity: ${none.length}\n  ` + none.sort(() => 0.5 - Math.random()).slice(0, 15).join('\n  '));
