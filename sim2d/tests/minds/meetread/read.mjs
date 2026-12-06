// A TEST of the meeting reader (appointments.js), 12 Nov. A talk is read for whether the two agreed to meet at a set place and
// time; the first reader could give back 11 places and 16 times, the wider one a landmark, a side of it, a day and an hour.
// cases.json: 80 real talks from saved runs (none agrees a meeting, by its words) and 48 written (30 agree one, 18 near misses),
// truth set before either reader was run, split into tune and held. Each case is read by both readers through the same code
// the sim uses (the prompt, the answer's form, and the booking), in a village at Monday 08:00.
// Scored: of the talks with no meeting, how many are booked all the same; of those with one, how many are booked at the right
// spot and minute (a reading that comes to the same spot and minute is right, however it was worded).
//   node tests/minds/meetread/read.mjs [--set=tune] [--model=qwen3.5:4b] [--url=http://127.0.0.1:11434]   → runs/meetread-<set>.json
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const R = '../../../src/';
const { generate, LLM } = await import(R + 'llm.js');
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { APPT, readMeeting, spotOf, minuteOf } = await import(R + 'appointments.js');
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
LLM.model = LLM.judgeModel = arg('model') || 'qwen3.5:4b'; LLM.cache = null;
if (arg('url') || process.env.OLLAMA_URL) LLM.url = (arg('url') || process.env.OLLAMA_URL).replace(/\/$/, '') + '/api/chat';
MIND.on = true; WORLD.on = true;
const set = arg('set') || 'tune', here = new URL('.', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(here + 'cases.json', 'utf8'))[set];
const s = new Sim({ seed: 5, scenario: LORE_RICH, pop: { households: 0, adults: 3 } }); s.world = createWorld(s); while (s.t < 8 * 60) s.step();
s.world.setPlayer({ x: 20, y: 11, hp: 20, maxHp: 20 });
const idOf = n => n === 'The stranger' ? 'player' : s.agents.find(a => !a.gone && a.name.split(' ')[0] === n)?.id;
const hh = t => `day ${Math.floor(t / 1440)} ${String(Math.floor(t % 1440 / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const out = [];
for (const c of cases) {
  // (a real talk's speakers may not live in this village: two who do stand in for them, their names kept in the words)
  let a = idOf(c.A), b = idOf(c.B); if (a == null || b == null || a === b) { if (c.truth.agreed) throw new Error(`${c.id}: no ${c.A} or ${c.B} in the village`); [a, b] = s.agents.filter(x => !x.gone && x.role !== 'child' && x.home).slice(0, 2).map(x => x.id); }
  const rec = { a, b, dialogue: c.dialogue, minds: [{ said: true }], topic: s.topics[0]?.id };
  const want = c.truth.agreed ? (() => { const p = spotOf(s, c.truth.place, c.truth.whose, c.truth.side, a, b), at = minuteOf(s, c.truth.day, c.truth.time); if (!p || at == null) throw new Error(`${c.id}: the truth books nothing`); return { place: p.label, at }; })() : null;
  const row = { id: c.id, want: want && `${want.place}, ${hh(want.at)}` };
  for (const k of ['first', 'wide']) {
    APPT.wide = k === 'wide'; s.appointments = []; APPT.trace = w => { row.raw = w; };
    const ap = await readMeeting(s, rec, { seed: 1 });
    row[k] = ap ? `${ap.place.label}, ${hh(ap.at)}` : null;
    row[k + 'Ok'] = want ? !!ap && ap.place.label === want.place && ap.at === want.at && (k !== 'wide' || !!ap.open === !!c.truth.others) : !ap;
    if (ap?.open) row[k] += ' (a gathering)';
  }
  out.push(row); process.stderr.write(row.firstOk && row.wideOk ? '.' : row.wideOk ? 'w' : row.firstOk ? 'f' : 'x');
}
const none = out.filter(r => !r.want), some = out.filter(r => r.want), real = none.filter(r => r.id[0] === 'r'), near = none.filter(r => r.id[0] === 'w');
const n = (xs, f) => `${xs.filter(f).length} of ${xs.length}`;
console.log(`\n${set}, ${LLM.model}`);
for (const k of ['first', 'wide']) console.log(`  ${k.padEnd(5)}  booked where no meeting was agreed: real talks ${n(real, r => r[k])}, written near misses ${n(near, r => r[k])}   ·   agreed meetings booked right: ${n(some, r => r[k + 'Ok'])}` +
  ` (booked wrong ${n(some, r => r[k] && !r[k + 'Ok'])}, not booked ${n(some, r => !r[k])})`);
for (const r of out.filter(r => !r.wideOk)) console.log(`  wide ✗ ${r.id}: want ${r.want || 'nothing'} · got ${r.wide || 'nothing'}   ${JSON.stringify(r.raw)}`);
mkdirSync('runs', { recursive: true }); writeFileSync(`runs/meetread-${set}.json`, JSON.stringify({ set, model: LLM.model, rows: out }, null, 1));
