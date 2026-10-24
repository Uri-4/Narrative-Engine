// A name the stranger gives for themselves, read from what they say (chat.js readForce, nameGiven; Uri, 24 Oct: "im MEAN" had made
// the stranger "Mean"). Lines labelled by Claude: a name given as their name counts; how they are or feel does not. LLM:
// node tests/chat/name.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { registerAuthority } = await import(R + 'authority.js'); const { readForce, CHAT_STATS } = await import(R + 'chat.js');
const lines = [
  ['im MEAN', null], ['I\'m tired', null], ['im lost', null], ['I am nobody', null], ['I\'m Edric\'s cousin', null], ['I\'m NICE', null], ['im a traveller from the coast', null],
  ['hello', null], ['what am i?', null], ['I\'m hungry, can you spare bread?', null],
  ['I\'m Wulfstan', 'Wulfstan'], ['my name is Brand', 'Brand'], ['call me Ash', 'Ash'], ['Brand\'s the name', 'Brand'], ['hello, I\'m Osmund from the coast', 'Osmund'],
  ['they call me Hrothgar', 'Hrothgar'], ['i am alric', 'Alric'],
];
MIND.on = true; WORLD.on = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); registerAuthority(s); while (s.t < 600) s.step();
const a = s.agents.find(x => x.role !== 'child' && !x.gone);
let ok = 0; const bad = [];
for (const [text, want] of lines) {
  const r = await readForce(s, a, text) || {}, got = r.name || null;
  if (got === want) ok++; else bad.push(`want ${want}, got ${got}: ${text}`);
  console.log(got === want ? 'ok' : 'XX', String(got).padEnd(10), text);
}
console.log(`${ok}/${lines.length}, the 7B asked about a name on ${CHAT_STATS.names || 0} lines`); bad.forEach(b => console.log('  ', b));
process.exit(ok >= lines.length - 1 ? 0 : 1);
