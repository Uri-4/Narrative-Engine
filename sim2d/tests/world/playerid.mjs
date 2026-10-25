// Saved runs with the old player id ('you') read as 'player' (playerid.js; Uri, 25 Oct).   node tests/world/playerid.mjs
import { fromOldIds } from '../../src/playerid.js';
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const old = { talks: [{ a: 'you', b: 3, candidates: [{ by: 'you', label: 'You never know' }] }], ledger: [{ who: [2], by: ['you', 2], known: { you: { how: 'did it', t: 5 }, 2: { how: 'saw it', t: 5 } } }],
  plots: [{ members: { 2: {} }, you: { part: 'joined' }, refused: { you: 9 } }], youInv: { coin: 30 }, said: [{ you: 'you there, friend', them: 'Aye' }] };
const n = fromOldIds(old);
ok(n.talks[0].a === 'player' && n.talks[0].candidates[0].by === 'player', 'ids as values');
ok(n.ledger[0].by[0] === 'player' && n.ledger[0].known.player?.how === 'did it' && !n.ledger[0].known.you, 'ids as keys');
ok(n.plots[0].player && n.plots[0].refused.player === 9 && n.playerInv?.coin === 30, 'the player in a plot, a refusal, the sim\'s fields');
ok(n.said[0].you === 'you there, friend' && n.talks[0].candidates[0].label === 'You never know', 'words left alone');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
