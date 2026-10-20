// Side aims (minds.js; Uri, 20 Oct: "1 maybe 2"): held beside the goal, never planned, in the prompt; the first takes over
// when the goal ends; capped by wit and standing; fade. No model.  node tests/minds/side.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, addSide, mindText, updateMinds } = await import(R + 'minds.js');
MIND.on = true; MIND.news = false;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 13, scenario: LORE_RICH }); while (s.t < 600) s.step();
const ad = s.agents.filter(a => a.role !== 'child' && a.role !== 'lord' && a.role !== 'stranger'), A = ad[0], B = ad[1], C = ad[2];
s.dispositions[A.id].intelligence = 0.3; s.dispositions[B.id].intelligence = 0.9;
mindOf(s, A.id).goal = { aim: `clear ${B.name.split(' ')[0]}'s name`, strength: 0.8, t: s.t, objectives: [] };
addSide(s, A.id, { aim: `find out who took ${C.name.split(' ')[0]}'s cart`, strength: 0.6 });
addSide(s, A.id, { aim: `make ${C.name.split(' ')[0]} pay what is owed`, strength: 0.6 });
check('one side aim for the slow-witted', mindOf(s, A.id).side.length === 1, mindOf(s, A.id).side.map(x => x.aim).join('; '));
mindOf(s, B.id).goal = { aim: `clear ${A.name.split(' ')[0]}'s name`, strength: 0.8, t: s.t, objectives: [] };
addSide(s, B.id, { aim: `find out who took ${C.name.split(' ')[0]}'s cart`, strength: 0.6 }); addSide(s, B.id, { aim: `make ${C.name.split(' ')[0]} pay what is owed`, strength: 0.6 });
check('two for the quick-witted', mindOf(s, B.id).side.length === 2);
check('not the goal itself', !addSide(s, B.id, { aim: mindOf(s, B.id).goal.aim }));
check('in their prompt', /You also mean to/.test(mindText(s, A)), mindText(s, A).match(/You also mean to[^.]*/)?.[0]);
mindOf(s, A.id).goal = null;
await updateMinds(s, { seed: 1, cat: null, noLLM: true }).catch(e => console.log('updateMinds:', e.message));
check('the side aim takes over when the goal ends', mindOf(s, A.id).goal?.aim === `make ${C.name.split(' ')[0]} pay what is owed`, mindOf(s, A.id).goal?.aim);
s.t += (MIND.sideDays + 1) * 1440; mindOf(s, B.id).goal = null;
await updateMinds(s, { seed: 2, cat: null, noLLM: true }).catch(e => console.log('updateMinds:', e.message));
check('a stale side aim fades', !mindOf(s, B.id).goal || !/owed|cart/.test(mindOf(s, B.id).goal.aim), mindOf(s, B.id).goal?.aim);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
