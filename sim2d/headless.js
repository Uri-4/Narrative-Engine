// Run the sim without a browser and print how each model's village opinion evolves.
//   node headless.js [days=20] [seed=1] [topic=garen]
import { Sim } from './src/sim.js';
import { SCENARIO } from './src/scenario.js';

const days = Number(process.argv[2] || 20), seed = Number(process.argv[3] || 1), topic = process.argv[4] || 'garen';
const sim = new Sim({ seed, scenario: SCENARIO });
const roots = sim.baseClaims.roots(topic).map(c => c.id);
const pct = x => String(Math.round(x * 100)).padStart(3);
let talks = 0;
const origStep = sim.step.bind(sim);

console.log(`seed ${seed}, ${sim.agents.length} villagers, topic "${topic}"  —  dominant% (latent%) per claim, undecided%`);
console.log('day  ' + sim.models.map(m => m.def.name.padEnd(34)).join(''));
for (let d = 1; d <= days; d++) {
  const before = sim.log.length;
  for (let i = 0; i < 1440; i++) origStep();
  const s = sim.snapshot();
  const cols = sim.models.map(m => {
    const r = s[m.def.id][topic];
    return (roots.map(id => `${pct(r.dom[id])}(${pct(r.lat[id])})`).join(' ') + ` u${pct(r.undecided)}`).padEnd(34);
  });
  console.log(String(d).padStart(3) + '  ' + cols.join(''));
}
console.log('columns: ' + roots.join(' | '));
console.log('encounters logged (last 200 kept):', sim.log.filter(e => e.speaker !== undefined).length);
