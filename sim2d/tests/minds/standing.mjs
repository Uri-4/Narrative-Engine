// Standing in someone's eyes (standing.js; Uri, 25 Oct, approved: relational, fading not falling off a cliff).   node tests/minds/standing.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, standingOf } = await import(R + 'minds.js'); const { record } = await import(R + 'ledger.js'); const { STAND } = await import(R + 'standing.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MIND.on = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence';
const F = s.agents.filter(a => a.role === 'farmer' && !a.gone), [L, saw, heard, none, member] = F.map(a => a.id);
const f2 = x => x.toFixed(2);
record(s, { kind: 'deed', text: 'L broke the mill gate', who: [L], known: { [L]: 'did it', [saw]: 'saw it', [heard]: 'heard' } });
const st = v => standingOf(s, L, v);
ok(st(saw) > st(heard) && st(heard) > 0 && st(none) === 0, `a deed: seen ${f2(st(saw))}, heard of ${f2(st(heard))}, unknown ${f2(st(none))}`);
const was = st(saw); s.t += STAND.half * 1440;
ok(Math.abs(st(saw) - was / 2) < 0.01, `fades by half in ${STAND.half} days: ${f2(was)} → ${f2(st(saw))}`);
// a following: a plan L leads, with a member; one who has heard of its question; one who hasn't
const topic = { id: 'tg', label: 'Should the gate be mended?' }; s.topics.push(topic); const plot = { id: 'p1', topic: topic.id, members: { [L]: { part: 'started it' }, [member]: { part: 'joined' } } };
s.plots = [plot]; (s.mind ||= {})[L] = { ...(s.mind[L] || {}), memory: [], goal: { aim: 'mend the gate', strength: 0.9, t: s.t - 2 * 1440, plot: 'p1', topic: topic.id } };
const ev = s.models.find(m => m.def.id === 'evidence'), claim = s.addClaim({ id: 'gx', topic: topic.id, label: 'The gate must be mended', value: 1 });
ev.inst.seed(heard, claim, 5);
ok(st(member) > st(heard) && st(heard) > st(none) && st(none) === 0, `a following: member ${f2(st(member))}, heard of its question ${f2(st(heard))}, neither ${f2(st(none))}`);
ok(standingOf(s, L) > 0 && standingOf(s, L) < st(member), `the village's: the mean, ${f2(standingOf(s, L))}`);
const before = st(member); s.mind[L].goal.strength = 0.3; s.t += 60;
ok(st(member) > 0.8 * before, `the goal falls under 0.5: no cliff, ${f2(before)} → ${f2(st(member))}`);
s.t += STAND.followHalf * 1440;
ok(st(member) < 0.6 * before, `...and it fades: ${f2(st(member))} after ${STAND.followHalf} days`);
const lord = s.agents.find(a => a.role === 'lord');
ok(standingOf(s, lord.id, none) >= 0.6 - 1e-9, `the lord's heft rides on top: ${f2(standingOf(s, lord.id, none))}`);
// a harm, as each viewer takes it (Uri, 25 Oct: negative deeds negatively, each viewer their own)
const V0 = F[5], [V, kin, good, hard] = [V0, s.agents.find(a => a.family === V0.family && a !== V0 && !a.gone && a.role !== 'child'), F[7], F[8]].map(a => a.id);
s.dispositions[good] = { ...s.dispositions[good], good: 0.95 }; s.dispositions[hard] = { ...s.dispositions[hard], good: 0.05 };
STAND.inCharacter = false;   // (the formula; in character below)
const H = F[9].id; record(s, { kind: 'attack', level: 'goal', harm: true, text: 'H struck V', who: [V], by: [H], known: { [V]: 'was there', [kin]: 'heard', [good]: 'saw it', [hard]: 'saw it' } });
const sh = v => standingOf(s, H, v);
ok(sh(V) < 0 && sh(kin) < 0 && sh(good) < 0 && sh(hard) > 0, `a blow: the struck ${f2(sh(V))}, their kin ${f2(sh(kin))}, a moral onlooker ${f2(sh(good))}, a hard one, as strength ${f2(sh(hard))}`);
ok(sh(V) >= -1, 'ill repute bottoms at -1');
// in character (flagged): asked of each who knows of it, a stand-in model; nothing until asked
STAND.inCharacter = true; s._standC = new Map();
ok([V, kin, good, hard].every(v => sh(v) === 0), 'in character: until asked, the harm counts for nothing');
const { judgeHarms } = await import(R + 'standing.js');
const n = await judgeHarms(s, async m => ({ toward: /is .*kin/.test(m[0].content) || /done to/.test(m[0].content) ? 'much worse' : 'better' }), () => 'steady');
ok(n >= 4 && sh(kin) < 0 && sh(V) < 0 && sh(hard) > 0, `asked (${n}): the struck ${f2(sh(V))}, their kin ${f2(sh(kin))}, a hard onlooker ${f2(sh(hard))}`);
// a leader's standing snowballs (gently), and withers with nothing new
const M = F[10]?.id ?? F[1].id, seer = F[11]?.id ?? F[2].id, gains = [];
for (let k = 0; k < 4; k++) { const b0 = standingOf(s, M, seer); record(s, { kind: 'deed', text: 'M helped', who: [], by: [M], known: { [seer]: 'heard' } }); s.t += 10; gains.push(standingOf(s, M, seer) - b0); }
ok(gains.every((g, k) => !k || g > gains[k - 1]), `small deeds heard of build on themselves: ${gains.map(x => x.toFixed(3)).join(', ')}`);
for (let k = 0; k < 20; k++) { record(s, { kind: 'deed', level: 'goal', text: 'M helped', who: [], by: [M], known: { [seer]: 'saw it' } }); s.t += 10; }
ok(standingOf(s, M, seer) < 1, `twenty big deeds seen in an afternoon: ${f2(standingOf(s, M, seer))}, no runaway`);
const top = standingOf(s, M, seer); s.t += 6 * 1440;
ok(standingOf(s, M, seer) < top / 3, `nothing new for six days: withers to ${f2(standingOf(s, M, seer))}`);
STAND.on = false; s.mind[L].goal.strength = 0.9;
ok(standingOf(s, L, saw) === standingOf(s, L, none), 'STAND.on false: one number for all, as before');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
