// For a model playing a headless play run (Uri, 21 Oct: Haiku as the player): waits for turn N (up to 15 min), then prints
// what a player would see, briefly; or, with a move, writes it.
//   node tests/play/turn.mjs DIR N                 → the turn, or "ENDED" / "TIMEOUT"
//   node tests/play/turn.mjs DIR N "Name" "line 1" "line 2"   → writes move N
//   node tests/play/turn.mjs DIR N pass "why"                → passes, with a reason (refused without one)
//   node tests/play/turn.mjs DIR N "Name" threaten "demand"  → at bladepoint;  … "Name" command "the food-rent" → an order
import { readFileSync, writeFileSync, existsSync } from 'fs';
const [dir, n, to, ...say] = process.argv.slice(2), f = `${dir}/turn-${n}.json`;
// (a pass needs a reason, saved with it: t8's day-2 player passed 24 of 26 turns, "pass N && fetch N+1", to get the task done)
if (to === 'pass' && (say[0] || '').trim().split(/\s+/).length < 3) { console.log('REFUSED: a pass needs a reason of a few words: pass "why"'); process.exit(1); }
// (authority.js) at bladepoint, or an order: N "Name" threaten "hand over your grain" · N "Name" command "the food-rent"
const act = ['threaten', 'command'].includes(say[0]) && say[1] ? { to, [say[0]]: say[1] } : null;
if (to) { writeFileSync(`${dir}/move-${n}.json`, JSON.stringify(to === 'pass' ? { pass: true, why: say[0] } : act || { to, say: say.slice(0, 2) })); console.log('ok'); process.exit(0); }
for (let s = 0; !existsSync(f); s++) { if (existsSync(`${dir}/ENDED`)) { console.log('ENDED'); process.exit(0); } if (s > 900) { console.log('TIMEOUT'); process.exit(0); } await new Promise(r => setTimeout(r, 1000)); }
await new Promise(r => setTimeout(r, 300));
const t = JSON.parse(readFileSync(f, 'utf8')), cut = (x, k) => x.length > k ? x.slice(0, k) + '…' : x;
console.log(`TURN ${n} · ${t.time}`);
if (t.came) console.log(`${t.came.by} comes up to you and says: "${cut(t.came.says, 240)}"  (answer them: N "${t.came.by.split(' ')[0]}" "line")`);
for (const s of t.last?.said || []) console.log(`last, ${t.last.to?.split(' ')[0]}: "${cut(s.them, 220)}"`);
if (t.last?.did) console.log(`last: ${t.last.text}`);
if (t.you) console.log(`your household: ${t.you.wife ? `wife ${t.you.wife}${t.you.expecting ? ' (with child)' : ''}` : 'unwed'}${t.you.children?.length ? `; children: ${t.you.children.join(', ')}` : ''}`);
if (t.powers) console.log('the lord\'s powers: ' + Object.entries(t.powers).map(([k, v]) => `${k}: ${v}`).join(' · '));
console.log('talk of the village: ' + t.saying.slice(0, 5).map(x => cut(x, 90)).join(' | '));
if (t.plots.length) console.log('plans afoot: ' + t.plots.map(x => cut(x, 90)).join(' | '));
if (t.overheard?.length) console.log('overheard: ' + t.overheard.slice(-3).map(x => cut(x, 120)).join(' | '));
console.log('about: ' + t.people.filter(p => /alehouse|chapel|smithy|hall|talking|home/.test(p)).slice(0, 12).map(p => p.replace(/ \((\w+)\), /, ' ($1) ')).join('; '));
