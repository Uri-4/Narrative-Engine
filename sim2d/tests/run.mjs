// The test runner. No dependencies, node 18.19 or later.
//   node tests/run.mjs            the offline tests (tests/offline.txt): rules of the simulation, no model, the network cut off
//   node tests/run.mjs minds      only those whose path has "minds"
//   node tests/run.mjs --jobs=4   how many at once (default: half the cores)
// Each test is its own script: it prints its checks and exits non-zero if one fails. Here each runs in its own process with
// tests/offline.mjs preloaded, under a time limit; a failing test's output is printed in full.
import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import { cpus } from 'os';
const root = new URL('..', import.meta.url).pathname, flags = process.argv.slice(2).filter(a => a.startsWith('--')), words = process.argv.slice(2).filter(a => !a.startsWith('--'));
const jobs = +(flags.find(f => f.startsWith('--jobs='))?.slice(7) || Math.max(1, cpus().length >> 1)), LIMIT = 180_000;
const all = readFileSync(root + 'tests/offline.txt', 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const list = all.filter(t => words.every(w => t.includes(w)));
if (!list.length) { console.error('no test matches'); process.exit(2); }
const run = t => new Promise(done => {
  const t0 = Date.now(), p = spawn(process.execPath, ['--import', root + 'tests/offline.mjs', t], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  const timer = setTimeout(() => { out += `\n(killed: over ${LIMIT / 1000} s)`; p.kill('SIGKILL'); }, LIMIT);
  p.on('close', code => { clearTimeout(timer); done({ t, ok: code === 0, code, out, ms: Date.now() - t0 }); });
});
const queue = [...list], res = [], t0 = Date.now();
await Promise.all(Array.from({ length: jobs }, async () => { for (let t; (t = queue.shift());) { const r = await run(t); res.push(r); console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${(r.ms / 1000).toFixed(1).padStart(6)} s  ${r.t}`); } }));
const bad = res.filter(r => !r.ok);
for (const r of bad) console.log(`\n──── ${r.t} (exit ${r.code})\n${r.out.trim()}`);
console.log(`\n${res.length - bad.length} of ${res.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s` + (bad.length ? `; failed: ${bad.map(r => r.t).join(', ')}` : ''));
process.exit(bad.length ? 1 : 0);
