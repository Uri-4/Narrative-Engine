// How often villagers meet at each MOVE.pace (village.js), no LLM: meetings are what belief spread and voiced talk come from.
// Uri, 24 Oct: villagers walked in slow motion at the 16-minute day. node tests/world/pace.mjs
// meetings a day at each pace, no LLM: the village's encounters (what belief spread and voiced talk come from)
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js'); const { MOVE } = await import(R + 'village.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
MIND.on = true; WORLD.on = true;
for (const pace of [1, 2, 3, 4]) {
  MOVE.pace = pace; const out = [];
  for (const seed of [13, 7, 17]) {
    const s = new Sim({ seed, scenario: LORE_RICH, pop: { adults: 3 } }); s.world = createWorld(s);
    let enc = 0, kinds = {}; s.onEncounter = e => { enc++; kinds[e.kind] = (kinds[e.kind] || 0) + 1; };
    for (let i = 0; i < 3 * 1440; i++) s.step();
    out.push({ seed, perDay: Math.round(enc / 3), street: Math.round((kinds.street || 0) / 3), sought: Math.round((kinds.sought || 0) / 3), tavern: Math.round((kinds.tavern || 0) / 3) });
  }
  console.log('pace', pace, JSON.stringify(out));
}
