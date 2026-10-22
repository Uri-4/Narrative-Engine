// Which beliefs and plot aims are ideological (how things should be, who should hold power, for or against a power or
// institution)? Model calls only, on real beliefs and plot aims from past runs, for Uri to judge before it's used in a run.
//   node tests/factions/ideal.mjs [run ...]   (default: t6 w14 suite-A4-s17 suite-E4-s13, from ../engine-world/sim2d/runs)
// Two ways, each printed: (1) beliefs: the question piggybacked on threadAim (minds.js, no call of its own in a run);
// (2) plot aims: one question when a plot forms. Needs Ollama.
import { readFileSync, writeFileSync } from 'fs';
const R = '../../src/';
const { threadAim } = await import(R + 'minds.js'); const { generate } = await import(R + 'llm.js');
const runs = process.argv.slice(2).length ? process.argv.slice(2) : ['t6', 'w14', 'suite-A4-s17', 'suite-E4-s13'];
const dir = new URL('../../../../engine-world/sim2d/runs/', import.meta.url).pathname;
const beliefs = new Set(), aims = new Set();
for (const r of runs) {
  const d = JSON.parse(readFileSync(`${dir}${r}.json`, 'utf8')), lab = Object.fromEntries([...d.catalogue, ...(d.goneEntries || [])].map(c => [c.id, c.label]));
  for (const id of Object.keys(d.threadGoals || {})) if (lab[id]) beliefs.add(lab[id]);
  for (const p of d.plots || []) if (!p.vs && !/^stand against/.test(p.aim)) aims.add(p.aim);
}
const B = [...beliefs].slice(0, 60), A = [...aims].slice(0, 40);
console.log(`${B.length} beliefs, ${A.length} plot aims, from ${runs.join(' ')}\n`);
const out = { beliefs: [], aims: [] };
console.log('── beliefs (piggybacked on threadAim)');
for (const label of B) { const o = {}; await threadAim(label, { out: o, names: [] }); out.beliefs.push({ label, ideal: o.ideal }); console.log(`${o.ideal ? 'IDEAL ' : '      '} ${label}`); }
const Q = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
console.log('\n── plot aims (asked when a plot forms)');
for (const aim of A) {
  const r = await generate([{ role: 'user', content: `Some villagers in a medieval village have joined together to: ${aim}.\n` +
    `Is this a high-level ideological goal: about how things should be in the village, or who should hold power, or for or against a power or institution? ` +
    `(Not a matter of the day: one person's wrong, a lost thing, a pest.) answer: "yes" or "no".` }], { format: Q, temperature: 0, model: process.env.PLANNER || 'qwen2.5:7b' });
  out.aims.push({ aim, ideal: r?.answer === 'yes' }); console.log(`${r?.answer === 'yes' ? 'IDEAL ' : '      '} ${aim}`);
}
const n = x => x.filter(y => y.ideal).length;
console.log(`\nideological: ${n(out.beliefs)}/${out.beliefs.length} beliefs, ${n(out.aims)}/${out.aims.length} plot aims`);
writeFileSync(new URL('./ideal-results.json', import.meta.url), JSON.stringify(out, null, 1));
