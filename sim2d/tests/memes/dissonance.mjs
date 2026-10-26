// No contradictory beliefs (Uri, 26 Oct: "they should not hold contradictory memes"). One story runs over many questions; a version
// that goes against the side a villager holds more firmly on the story's other questions weighs less in their mind (MEME.lineage
// dissonance), and if it is all they have heard there, they have heard it but do not believe it. No model.
//   node tests/memes/dissonance.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js'); const { MEME } = await import(R + 'memes.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MEME.on = true; MEME.lineage.on = true;
function build(dissonance) {
  MEME.lineage.dissonance = dissonance;
  const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence'; s.cat = { entries: new Map() };   // (the catalogue: lineage reads from/stance)
  for (const [id, label] of [['q1', 'Did Brand take the corn?'], ['q2', 'Should Brand be made to pay?'], ['q3', 'Is Brand honest?']]) s.topics.push({ id, label });
  const add = (id, topic, value, from, stance) => { s.addClaim({ id, topic, label: id, value }); s.cat.entries.set(id, { id, family: from || id, from, stance, topic, label: id }); };
  add('took', 'q1', 1); add('pay', 'q2', 1, 'took', 'with'); add('honest', 'q3', -1, 'took', 'against'); add('rogue', 'q3', 1, 'took', 'with');
  return s;
}
const L = s => s.models.find(m => m.def.id === 'evidence').inst;
for (const d of [0, 1]) {
  const s = build(d), [a, b] = s.agents.filter(x => x.role === 'farmer').map(x => x.id);
  s.whisper(a, 'took', 6, 'saw it'); s.whisper(a, 'pay', 3, 'heard said'); s.whisper(a, 'honest', 1.5, 'heard said');   // a: firmly that Brand took it; told once he's honest
  s.whisper(b, 'honest', 1.5, 'heard said');   // b: told only that he's honest
  const va = L(s).view(a, 'q3'), vb = L(s).view(b, 'q3'), v1 = L(s).view(a, 'q1');
  if (d === 0) ok(va.dominant === 'honest', `off: a holds Brand took it AND that he's honest (conviction ${va.conviction.toFixed(2)}): the contradiction today`);
  else {
    ok(va.dominant !== 'honest' || va.conviction < 0.5 * L(build(0)).view(a, 'q3').conviction, `on: "honest" weighs less against what a holds (${va.dominant ?? 'no view'}, ${va.conviction.toFixed(2)})`);
    ok(vb.dominant === 'honest', 'on: b, who holds nothing else of the story, believes it as before');
    ok(v1.dominant === 'took' && v1.conviction > 0.5, 'on: what a holds firmly is untouched');
  }
}
// a firmer counter-story can still win a villager over: dissonance is weight, not a wall
{ const s = build(1), [a] = s.agents.filter(x => x.role === 'farmer').map(x => x.id);
  s.whisper(a, 'took', 2, 'heard said'); s.whisper(a, 'honest', 12, 'saw it');
  ok(L(s).view(a, 'q3').dominant === 'honest', 'a counter-story heard far more firmly still takes hold');
}
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
