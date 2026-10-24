// Appointments (appointments.js; Uri, 24 Oct): an agreed meeting sends one who chooses to go to the place at its hour; one who
// waited and wasn't met remembers it; the meeting talk would be voiced. The choice itself is the model's: a stand-in here. No LLM.
// node tests/minds/appointments.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { APPT, agree, appointmentLook, meetingNow } = await import(R + 'appointments.js'); const { voiceOdds } = await import(R + 'births.js');
MIND.on = true; WORLD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); while (s.t < 8 * 60) s.step();
const ad = s.agents.filter(a => a.role !== 'child' && !a.gone && a.role !== 'tavernkeeper' && a.role !== 'lord'), [x, y] = ad;
const ap = agree(s, { a: x.id, b: y.id, topic: s.topics[0]?.id }, 'the alehouse', 'this afternoon');
check(ap && ap.at === Math.floor(s.t / 1440) * 1440 + 15 * 60, `agreed for 15:00 at ${ap?.place.label}`);
check(mindOf(s, x.id).memory?.some(m => /agreed to meet/.test(m.text || m)), 'each remembers agreeing');
APPT.decider = async (sim, a) => ({ yes: a.id === x.id, why: a.id === x.id ? 'I gave my word' : 'too much to do' });
let wentIn = false, decided = [];
while (s.t < ap.at + APPT.wait + 5) { s.step(); if (s.t % 10 === 0) decided.push(...await appointmentLook(s)); if (x.inside?.kind === 'tavern' && s.t >= ap.at - APPT.early) wentIn = true; }
check(decided.some(d => d.who === x.id && d.goes) && decided.some(d => d.who === y.id && !d.goes), 'each decided (stand-in): one goes, one does not');
check(wentIn, `${x.name} went to the alehouse for it`);
check(mindOf(s, x.id).memory?.some(m => /never came/.test(m.text || m)), `${x.name} remembers ${y.name} never came`);
check(mindOf(s, y.id).memory?.some(m => /chose not to go/.test(m.text || m)), `${y.name} remembers choosing not to go`);
check(!x.meet, 'and goes about their day again');
// a talk between the two at the meeting is always voiced
const ap2 = agree(s, { a: x.id, b: y.id, topic: s.topics[0]?.id }, 'the well', 'tomorrow morning'); ap2.status = 'on'; s.t = ap2.at;
check(voiceOdds(s, { speaker: x.id, listener: y.id, kind: 'street', topic: s.topics[0]?.id }).must === true && !!meetingNow(s, x.id, y.id), 'their talk there is always voiced');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
