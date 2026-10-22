// Noteworthy events in the prompt (ledger.js LEDGER.noteworthy; Uri, 22 Oct): what a villager is shown of what they know is the
// most noteworthy, not the newest. No model.
//   node tests/talk/noteworthy.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LEDGER, record, knownText, noteworthyOf } = await import(R + 'ledger.js');
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
const ad = s.agents.filter(a => a.role !== 'child'), me = ad[0], kin = ad.find(a => a.family === me.family && a.id !== me.id), o = ad.filter(a => a.family !== me.family);
const ev = (kind, text, who, how, ago = 0) => { const t = s.t; s.t -= ago * 1440; const e = record(s, { kind, level: 'step', text, who, known: { [me.id]: how } }); s.t = t; return e; };
const theft = ev('steal_grain', `${o[0].name} stole grain from ${kin.name}'s store`, [o[0].id, kin.id], 'saw it', 2);
for (let i = 0; i < 6; i++) ev('ask', `${o[1].name} asked ${o[2].name} about the weather`, [o[1].id, o[2].id], 'heard');
const n = (e) => noteworthyOf(s, e, me.id);
check('a theft from their kin, seen, outranks idle talk heard of', n(theft) > n(s.ledger.at(-1)), `${n(theft).toFixed(2)} vs ${n(s.ledger.at(-1)).toFixed(2)}`);
LEDGER.noteworthy = false; const newest = knownText(s, me.id);
LEDGER.noteworthy = true; const noted = knownText(s, me.id);
check('newest first (off): the theft is crowded out by six idle talks', !/stole grain/.test(newest));
check('noteworthy (on): the theft is in what they know', /stole grain/.test(noted), noted.slice(0, 120));
const old = ev('attack', `${o[3].name} attacked ${o[4].name}`, [o[3].id, o[4].id], 'heard', 6), fresh = ev('attack', `${o[3].name} attacked ${o[5].name}`, [o[3].id, o[5].id], 'heard', 0);
check('the same kind of thing, fresher, is more noteworthy', n(fresh) > n(old));
s.grudges = { [me.id]: { [o[3].id]: { n: 1, t: s.t } } };
check('one involving someone they bear a grudge counts more', n(fresh) > noteworthyOf(s, { ...fresh, who: [o[6].id, o[5].id] }, me.id));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
