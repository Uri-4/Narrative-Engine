// The quality bar for an aim (minds.js actionable) on real aims from w20-w22 labelled by hand (aims.json). Needs Ollama.
//   node tests/minds/actionable.mjs [--model=qwen2.5:7b]
import { readFileSync } from 'fs';
import { MIND, actionable } from '../../src/minds.js';
import '../../src/lord.js';   // (the lord's decree among the moves)
import { WORLD, createWorld } from '../../src/world/world.js';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
const A = JSON.parse(readFileSync(new URL('./aims.json', import.meta.url)));
const m = process.argv.find(x => x.startsWith('--model='))?.split('=')[1]; if (m) MIND.planModel = m;
// the w20-w22 village (seed 13), with its world: its names, households and creatures are what aims may name
const sim = new Sim({ seed: 13, scenario: LORE_RICH, pop: { adults: 3 } }); WORLD.on = true; createWorld(sim);
MIND.on = true; MIND.actionable = true;
const all = [...A.pass.map(a => [a, true]), ...A.fail.map(a => [a, false])];
const got = await Promise.all(all.map(([a]) => actionable(a, { sim })));
let ok = 0; const wrong = [];
all.forEach(([a, want], i) => { if (got[i].ok === want) ok++; else wrong.push(`${want ? 'failed' : 'passed'}: ${a}  (${got[i].reason})`); });
const anchors = Object.entries(A.anchor).map(([a, want]) => `${got[all.findIndex(x => x[0] === a)].ok === want ? 'ok' : '✗'} ${a}`);
const byCode = got.filter(g => /names no/.test(g.reason)).length;
console.log(`${MIND.planModel}: ${ok}/${all.length} right (passes ${all.filter(([, w], i) => w && got[i].ok).length} of ${A.pass.length}, stops ${all.filter(([, w], i) => !w && !got[i].ok).length} of ${A.fail.length}); ${byCode} stopped by the name check alone, no call`);
console.log('anchors:', anchors.join(' · '));
for (const w of wrong) console.log('  ' + w);
process.exit(anchors.every(x => x.startsWith('ok')) ? 0 : 1);
