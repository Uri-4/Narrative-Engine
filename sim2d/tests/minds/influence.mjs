// The player earns influence (standing.js STAND.player; Uri, 25 Oct, approved: "a small starting boost, faster compounding growth than
// any NPC's standing", per villager, through a leader's channels).   node tests/minds/influence.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, standingOf } = await import(R + 'minds.js'); const { record } = await import(R + 'ledger.js');
const { STAND, influenceWith, youLands, youRaised } = await import(R + 'standing.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MIND.on = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence';
const [a, b, c, n, npc] = s.agents.filter(x => x.role === 'farmer' && !x.gone).map(x => x.id), f2 = x => x.toFixed(3);
ok(Math.abs(influenceWith(s, a) - STAND.player.start) < 1e-9 && STAND.player.start > standingOf(s, npc, a), `a stranger starts a little above a newcomer: ${f2(influenceWith(s, a))} against ${f2(standingOf(s, npc, a))}`);
const deed = (by, known) => { record(s, { kind: 'deed', text: 'a deed', who: [], by: [by], known }); s.t += 30; };
deed('player', { [a]: 'saw it', [b]: 'heard' }); deed(npc, { [a]: 'saw it', [b]: 'heard' });
ok(influenceWith(s, a) > influenceWith(s, b) && influenceWith(s, c) === STAND.player.start, `per villager: saw ${f2(influenceWith(s, a))}, heard of ${f2(influenceWith(s, b))}, neither ${f2(influenceWith(s, c))}`);
const y1 = influenceWith(s, a) - STAND.player.start, n1 = standingOf(s, npc, a);
deed('player', { [a]: 'saw it' }); deed(npc, { [a]: 'saw it' });
const y2 = influenceWith(s, a) - STAND.player.start - y1, n2 = standingOf(s, npc, a) - n1;
ok(y2 > y1 * 1.05 && y2 > n2, `compounds: your second deed seen adds ${f2(y2)} (first ${f2(y1)}); a villager's second adds ${f2(n2)}`);
for (let k = 0; k < 6; k++) deed('player', { [a]: 'saw it' });
const hi = influenceWith(s, a);
ok(hi <= 1, `six more deeds in an afternoon: ${f2(hi)} with them (capped at 1)`);
s.t += STAND.player.half * 1440;
ok(influenceWith(s, a) < hi && influenceWith(s, a) > hi / 2 - 0.05, `fades slowly: ${f2(hi)} → ${f2(influenceWith(s, a))} in ${STAND.player.half} days`);
ok(youLands(s, a) > youLands(s, c) && youRaised(s, a) > youRaised(s, c), `through the channels: what you say lands ×${youLands(s, a).toFixed(2)} with them, ×${youLands(s, c).toFixed(2)} with a stranger to you; raises your matters ×${youRaised(s, a).toFixed(2)}`);
// your deeds are on record as yours
const { playerForce } = await import(R + 'authority.js');
ok(s.ledger.every(e => !e.by || Array.isArray(e.by)), 'deeds carry who did them');
STAND.on = false; ok(youLands(s, a) === 1 && influenceWith(s, a) === 0, 'STAND.on false: one flat weight, as before');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
