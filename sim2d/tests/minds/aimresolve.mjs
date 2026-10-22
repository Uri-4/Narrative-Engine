// threadAim with no entity list in the prompt (MIND.aimWho 'resolve', Uri 22 Oct): the model answers in its own words, code finds
// the entity (minds.js resolveEntity over entitiesOf, with each entity's other names). On widely held beliefs from real runs,
// each with its own run's village. Prints belief → aim [entity] for marking by hand. Needs Ollama.
//   node tests/minds/aimresolve.mjs runs/a.json runs/b.json ...
import { readFileSync } from 'fs';
const { MIND, threadAim, entitiesOf } = await import('../../src/minds.js');
const { WORLD } = await import('../../src/world/world.js');
const { RICH } = await import('../../src/scenario.js');
MIND.targetAlso = t => Object.values(WORLD.kinds).find(k => `the ${k.many}` === t)?.also || [];
MIND.aimWording = 'entities'; MIND.aimWho = 'resolve';
const seen = new Set(); let n = 0, none = 0, lost = 0;
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(readFileSync(f, 'utf8')), cat = Object.fromEntries(d.catalogue.map(e => [e.id, e.label]));
  const sim = { agents: d.agents, scenario: { entities: RICH.entities }, creatures: d.creatures || [] };
  MIND.targets = () => [...new Set((d.creatures || []).filter(c => !c.dead).map(c => `the ${WORLD.kinds[c.kind].many}`))];
  const ents = entitiesOf(sim), names = d.agents.map(a => a.name.split(' ')[0]);
  for (const k of Object.keys(d.threadGoals)) {
    const l = cat[k]; if (!l || seen.has(l)) continue; seen.add(l); n++;
    const r = await threadAim(l, { seed: 1, names, entities: ents.map(e => e.name), entityObjs: ents });
    if (!r) lost++; else if (!r.target) none++;
    console.log(`${l.slice(0, 60).padEnd(60)} => ${r ? `${r.aim}  [${r.target ?? 'none'}]` : 'null'}`);
  }
}
console.log(`\n${n} beliefs: ${n - lost} aims kept (${none} with no entity), ${lost} none kept`);
