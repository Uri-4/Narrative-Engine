// B (Uri, 3 Nov, yes): the personal-goal ask goes to everyone who holds a view firmly, not the firmest 6 a look; and one who has a
// goal is asked too, about a view held more firmly than their goal by the switch margin (a stronger goal may replace theirs).
// The model is a stub that answers no aim: what is checked is who is asked. No LLM.
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, personalLook, mindOf } = await import(R + 'minds.js');
MIND.on = true; MIND.personal = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
const lens = s.models.find(m => m.def.id === s.lens) || s.models[0], view = lens.inst.view.bind(lens.inst);
const topic = { id: 'tq', label: 'Is Aldred hiding grain?' }; s.topics.push(topic);
const claim = s.baseClaims.add({ id: 'cq', topic: 'tq', label: 'Aldred hides grain from the reeve', value: 0.7, root: 'cq', gen: 0 });
const adults = s.agents.filter(a => !a.gone && a.role !== 'child').map(a => a.id);
// all hold the one view at 0.9; a has a goal at 0.5 (0.9 > 0.65: asked), b a goal at 0.8 (0.9 < 0.95: not asked)
lens.inst.view = (id, t) => t === topic.id ? { dominant: claim.id, conviction: 0.9 } : { dominant: null, conviction: 0 };
const [a, b] = adults;
mindOf(s, a).goal = { aim: 'mend the fence', strength: 0.5, t: 0 }; mindOf(s, b).goal = { aim: 'mend the gate', strength: 0.8, t: 0 };
for (const k of adults) s.dispositions[k] = { ...(s.dispositions[k] || {}), grievance: 0.9, wariness: 0.9 };
const asked = new Set();
await personalLook(s, { generate: async msgs => { asked.add(msgs); return { aim: 'none', needs_others: false }; } });
const who = new Set(Object.keys(s.personalAsked).map(k => +k.split('|')[0]));
let bad = 0;
if (who.size <= 6) { bad++; console.log(`FAIL: ${who.size} asked, the cap of 6 still holds`); }
if (!who.has(a)) { bad++; console.log('FAIL: one with a weaker goal was not asked'); }
if (who.has(b)) { bad++; console.log('FAIL: one with a goal nearly as firm was asked'); }
console.log(`${who.size} of ${adults.length} adults asked`); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
