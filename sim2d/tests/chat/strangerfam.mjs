// a villager who keeps meeting a stranger who lives among them grows less wary of them, and fonder (familiar.js, fondness.js)
import { noteMeetings, warinessToward, knows, fadeFamiliar } from '../../src/familiar.js';
import { chemistry } from '../../src/fondness.js';
const sim = { seed: 7, agents: [{ id: 0, role: 'farmer' }, { id: 1, role: 'stranger' }, { id: 2, role: 'farmer' }],
  dispositions: { 0: { wariness: 0.8 }, 1: { wariness: 0.5 }, 2: { wariness: 0.8 } } };
const w0 = warinessToward(sim, 0, 1), c0 = chemistry(sim, sim.agents[0], sim.agents[1]);
for (let i = 0; i < 40; i++) noteMeetings(sim, [{ speaker: 0, listener: 1 }, { speaker: 0, listener: 2 }, { speaker: 'player', listener: 0 }]);
const w1 = warinessToward(sim, 0, 1), c1 = chemistry(sim, sim.agents[0], sim.agents[1]);
const checks = [
  ['wariness eases', w1 < w0 && w1 >= 0.8 * 0.3],
  ['fonder', c1 > c0],
  ['villagers among themselves untouched', knows(sim, 0, 2) === 0 && knows(sim, 2, 0) === 0],
  ['the player is not counted here', Object.keys(sim.familiarNpc).length === 1],
];
fadeFamiliar(sim); checks.push(['fades', knows(sim, 0, 1) < 1 && knows(sim, 0, 1) > 0]);
let bad = 0; for (const [n, ok] of checks) if (!ok) { bad++; console.log('FAIL', n); }
console.log(`wariness ${w0.toFixed(2)} → ${w1.toFixed(2)}, chemistry ${c0.toFixed(3)} → ${c1.toFixed(3)}`);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
