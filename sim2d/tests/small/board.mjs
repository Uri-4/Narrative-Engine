// The small-sim leaderboard: every run so far, best first (stories, then event → meme), with the flags that made it.
//   node tests/small/board.mjs
import { readFileSync, existsSync } from 'fs';
const f = 'runs/small/index.jsonl'; if (!existsSync(f)) { console.log('no runs yet'); process.exit(0); }
const rows = readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const tweak = a => Object.entries(a || {}).filter(([k]) => !['seed', 'days', 'wall', 'out', 'model', 'voice-model', 'llm-url', 'adults', 'households', 'lore', 'hearsay', 'thoughts', 'hear-said', 'director', 'salience', 'minds', 'world', 'food', 'plan-log', 'timing', 'dissonance', '_'].includes(k)).map(([k, v]) => `${k}=${v}`).join(' ') || '(base)';
rows.sort((a, b) => b.stories - a.stories || b.memePct - a.memePct);
console.log('run'.padEnd(22), 'seed', 'day ', 'meme%', 'ev', 'stories', 'tweak');
for (const r of rows) console.log(r.run.padEnd(22), String(r.seed).padEnd(4), String(r.day).padEnd(4), String(r.memePct).padStart(4) + '%', String(r.events).padStart(3), String(r.stories).padStart(5), ' ', tweak(r.args));
