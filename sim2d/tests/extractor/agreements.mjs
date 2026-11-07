// Agreements read from talk with fixed choices (births.js readAgreement; Uri, 24 Oct): written talks with a known answer (a bargain may
// be read either way round: what passes each way must be right), and recorded village talks, every agreement found shown to read.
// LLM: node tests/extractor/agreements.mjs [n recorded]
import { readFileSync, existsSync } from 'fs';
const { readAgreement, BIRTH } = await import('../../src/births.js');
if (process.env.MODEL) BIRTH.agreeModel = process.env.MODEL;
const n = Number(process.argv[2]) || 40;
// a stand-in village: the two speakers of a talk, by the names in its lines
const talkOf = d => { const names = [...new Set(d.split('\n').map(l => l.split(':')[0].trim()))].slice(0, 2);
  return { sim: { agents: names.map((name, id) => ({ id, name })), t: 0 }, rec: { a: 0, b: 1, dialogue: d } }; };
const written0 = [
  ["Hereward: Your house by the west road stands half empty, Wulfric. I'd give you twenty coin for it.\nWulfric: Twenty-four and it's yours, the roof and all.\nHereward: Twenty-four, then. Done.\nWulfric: Done. I'll have my things out by Sunday.", ['a house', 'coin']],
  ["Hild: Meet me at the alehouse at dusk and I'll tell you what I saw.\nAldred: I'll be there at dusk, mind you keep your word.", ['a task or a favour']],
  ["Edric: Lend me two bushels till the next market and I'll mend your plough for nothing.\nOsgyth: Two bushels, and the plough mended by Friday. Agreed.", ['grain', 'a task or a favour']],
  ["Wulfstan: Will you marry me, Tova? I've land enough for us both.\nTova: Yes, Wulfstan. I will.", ['marriage']],
  ["Beorn: I agree with you that the miller cheats us all.\nLeofrun: Everyone says so, but no one does anything.", null],
  ["Godwin: Swear you'll keep quiet about what you saw at the well.\nEadburh: I swear it, father. Not a word.", ['keeping quiet']],
  ["Aldred: Good morning, Hild. Cold today.\nHild: Cold enough. The ale's warm, though.", null],
];
const written = process.env.FEW ? written0.slice(0, 3) : written0;
let ok = 0, ms = 0, calls = 0;
for (const [d, want] of written) {
  const t0 = Date.now(), { sim, rec } = talkOf(d), r = await readAgreement(sim, rec); ms += Date.now() - t0; calls++;
  const got = r ? [r.gives, r.in_return].filter(x => x !== 'nothing') : null;
  const right = want ? !!got && want.every(w => got.includes(w)) : !got;
  ok += right;
  console.log(right ? 'ok' : 'XX', got ? `${sim.agents[r.giver].name} gives ${r.gives} (${r.what}) for ${r.in_return} · "${r.words}"` : 'none', '|', d.split('\n')[0].slice(0, 70));
}
console.log(`written: ${ok}/${written.length}`);
const talks = [];
for (const f of ['L6p2-s17', 'R13p2a'].map(r => `/home/uri/Projects/engine-world/sim2d/runs/${r}.json`))
  if (existsSync(f)) talks.push(...JSON.parse(readFileSync(f, 'utf8')).talks.filter(t => t.dialogue && t.a !== 'player' && t.b !== 'player').map(t => t.dialogue));
// (TALKS4B=1, or where those runs aren't, a pod: the 40 voiced talks of tests/extractor/talks4b.json, the 4B's own)
if (process.env.TALKS4B || !talks.length) { const t4 = JSON.parse(readFileSync(new URL('./talks4b.json', import.meta.url), 'utf8')); talks.splice(0, talks.length, ...t4.tune, ...t4.held); }
const picked = process.env.FEW ? [] : talks.filter((_, i) => i % Math.max(1, Math.floor(talks.length / n)) === 0).slice(0, n);
let found = 0;
for (const d of picked) { const t0 = Date.now(), { sim, rec } = talkOf(d), r = await readAgreement(sim, rec); ms += Date.now() - t0; calls++;
  if (r) { found++; console.log(`  [recorded] ${sim.agents[r.giver].name} gives ${r.gives} (${r.what}) for ${r.in_return} · "${r.words}"\n      ${d.replace(/\n/g, ' / ').slice(0, 220)}`); } }
console.log(`recorded: agreements found in ${found} of ${picked.length} talks (each shown above, to read) · ${(ms / Math.max(1, calls) / 1000).toFixed(1)} s a call`);
