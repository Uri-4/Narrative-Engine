// The planner's evidence that an objective or a goal came about must be words from what the villager knows (minds.js
// planObjective), not words of the prompt's own instructions. A stand-in model server gives the answers: no LLM.
// node tests/minds/madeup.mjs
import http from 'node:http';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, planObjective } from '../../src/minds.js';
import { LLM } from '../../src/llm.js';
let answer;
const srv = http.createServer((q, r) => { q.resume(); q.on('end', () => r.end(JSON.stringify({ message: { content: JSON.stringify(answer) } }))); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`;
MIND.on = true; if (process.env.LEAN) MIND.objLean = true;
async function trial(memory, evidence) {
  const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
  const ad = s.agents.filter(a => a.role !== 'child'), A = ad[0], W = ad[3].name.split(' ')[0];
  mindOf(s, A.id).goal = { aim: `see ${W} made to answer for the theft`, strength: 0.8, t: s.t, objective: `${W} has been made to answer`, objectives: [] };
  mindOf(s, A.id).memory.push({ t: s.t, text: memory.replace('W', W) });
  const ev = evidence.replace('W', W);
  answer = { evidence: ev, objective_now: 'got it', outcome_evidence: ev, outcome_come_about: true, what_happened: `${W} was made to answer`, next_objective: '' };
  return planObjective(s, A.id, {});
}
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`  ${ok ? 'ok' : '✗ '}  ${name}${ok ? '' : `: ${got}`}`); };
// (22 Oct: built of the instructions' "who has been made to answer", this passed with only a sighting known)
const made = await trial('On day 0 you saw W near the mill.', 'W has been made to answer');
check('evidence made of the instructions\' words is not taken', made.status === 'open' && !made.met, `status ${made.status}, met ${made.met}`);
const real = await trial('On day 0 you saw W made to answer before the priest.', 'W made to answer before the priest');
check('evidence copied from what they know is taken', real.status === 'got' && real.met, `status ${real.status}, met ${real.met}`);
srv.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
