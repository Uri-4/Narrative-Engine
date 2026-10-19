// Goals forming the way beliefs are taken up (the user, 19 Oct): a nudge held across looks becomes one's aim; strong feeling
// and a want voiced in talk add to it (no LLM unless --live: then the warmth read and the wants read are asked of the model).
//   node tests/minds/resolve.mjs [--live]
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, nudge, updateMinds, readMind } from '../../src/minds.js';
import { FOND, warmth, canFond } from '../../src/fondness.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const fresh = () => { const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence'; while (s.t < 600) s.step(); return s; };
const look = async s => { s.t += MIND.every; return updateMinds(s, {}); };

console.log('a nudge, held, becomes their own aim');
{ const s = fresh(), [a, b] = s.agents.filter(x => x.role !== 'child'), aim = `make ${b.name} answer for the salt`;
  nudge(s, a.id, { aim, why: 'the salt was stolen', group: true, event: true });
  const out1 = await look(s);
  check('not at the first look', !mindOf(s, a.id).goal, s.resolve?.[a.id]?.sum?.toFixed(2));
  let looks = 1; while (!mindOf(s, a.id).goal && looks < 8) { nudge(s, a.id, { aim, why: 'the salt was stolen', group: true, event: true }); await look(s); looks++; }
  check('within a few looks', mindOf(s, a.id).goal?.aim === aim, `${looks} looks`);
  check('their nudge is spent', !s.eventNudges?.[a.id]); }
console.log('anger hastens it');
{ const run = async angry => { const s = fresh(), [a, b] = s.agents.filter(x => x.role !== 'child'), aim = `make ${b.name} answer for the salt`;
    let looks = 0; while (!mindOf(s, a.id).goal && looks < 10) { if (angry) mindOf(s, a.id).mood = { kind: 'angry', strength: 1, t: s.t };
      nudge(s, a.id, { aim, why: 'x', group: true, event: true }); await look(s); looks++; } return looks; };
  const calm = await run(false), hot = await run(true);
  check('the angry come to it sooner', hot < calm, `angry ${hot}, calm ${calm}`); }
console.log('no nudge, it fades');
{ const s = fresh(), [a, b] = s.agents.filter(x => x.role !== 'child');
  nudge(s, a.id, { aim: `make ${b.name} answer`, why: 'x', event: true }); await look(s);
  const r0 = s.resolve[a.id].sum; delete s.eventNudges[a.id]; await look(s);
  check('resolve fades without it', !s.resolve[a.id] || s.resolve[a.id].sum < r0); }

if (process.argv.includes('--live')) {
  console.log('live: wants read from talk, warmth');
  const r = await readMind('Hild', ['Hild: Aldred has cheated every one of us at the mill, and somebody ought to make him pay it back.'], { names: ['Aldred', 'Hild'] });
  check('a want is read from talk', !!r?.want, r?.want);
  const s = new Sim({ seed: 13, scenario: LORE_RICH, pop: { adults: 3 } }), pair = (() => { for (const a of s.agents) for (const b of s.agents) if (canFond(s, a, b)) return [a, b]; })();
  check('an unmarried pair to try', !!pair);
  if (pair) { const [A, B] = pair, fa = A.name.split(' ')[0], fb = B.name.split(' ')[0];
    const rec = { a: A.id, b: B.id, dialogue: `${fa}: You carried my basket all the way from the mill. That was kind of you.\n${fb}: It was nothing. I like walking with you.\n${fa}: I'd like that again, tomorrow perhaps.` };
    await warmth(s, rec);
    check('a kind talk warms', rec.warmth?.length === 2 && rec.warmth.every(w => w.how === 'warmer'), JSON.stringify(rec.warmth));
    const rec2 = { a: A.id, b: B.id, dialogue: `${fa}: You lied about my brother to the whole village.\n${fb}: I said what I saw, and I'd say it again.\n${fa}: Then keep away from me.` };
    await warmth(s, rec2);
    const rec3 = { a: A.id, b: B.id, dialogue: `${fa}: The mill was shut again this morning.\n${fb}: Aldred says the wheel is broken.\n${fa}: Then the grain will wait another day.` };
    await warmth(s, rec3);
    check('talk of other things changes nothing', !rec3.warmth?.length, JSON.stringify(rec3.warmth));
    check('a bitter one cools', rec2.warmth?.length === 2 && rec2.warmth.every(w => w.how === 'cooler'), JSON.stringify(rec2.warmth)); }
}
console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
