// Checks what this folder needs before you run anything. No dependencies. Exits non-zero only if the offline part can't run.
//   node doctor.mjs            everything
//   node doctor.mjs --models   exit non-zero if the model server or a model is missing (demo.sh uses this)
import { execSync } from 'child_process';
const OLLAMA = process.env.OLLAMA_URL || 'http://localhost:11434', MODELS = ['qwen3.5:4b', 'mxbai-embed-large'];
const say = (ok, what, fix) => { console.log(`${ok ? 'ok  ' : 'MISSING'}  ${what}${ok || !fix ? '' : `\n         → ${fix}`}`); return ok; };
const [maj, min] = process.versions.node.split('.').map(Number);
const node = say(maj > 18 || (maj === 18 && min >= 19), `node ${process.versions.node} (18.19 or later)`, 'install a newer node: the test runner uses --import');
let py = false; try { py = /Python 3/.test(execSync('python3 --version', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })); } catch {}
say(py, 'python3 (only for the lab page: python3 serve.py)', 'any python 3; or serve this folder with another static server and no model pass-through');
let tags = null; try { tags = (await (await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) })).json()).models.map(m => m.name); } catch {}
let models = say(!!tags, `Ollama at ${OLLAMA} (only for runs with voiced talk; the tests need none)`, 'install from https://ollama.com and start it (ollama serve)');
for (const m of MODELS) models = say(!!tags?.some(t => t === m || t.startsWith(m + ':')), `model ${m}`, `ollama pull ${m}`) && models;
let gpu = ''; try { gpu = execSync('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
let avail = 0; try { avail = +(execSync('grep MemAvailable /proc/meminfo', { encoding: 'utf8' }).match(/(\d+)/) || [])[1] / 1048576; } catch {}
if (avail) console.log(`note     ${avail.toFixed(1)} GB of RAM free${avail < 6 ? ': tight. A run wants about 6 GB free' : ''}. Ollama's runner keeps up to 8 GB of answered prompts in RAM by default; ./demo.sh starts a server that caps it (LLAMA_ARG_CACHE_RAM=256)`);
console.log(gpu ? `note     GPU: ${gpu} (built on a 6 GB laptop card; the 4B model takes about 4.8 GB with the embedder)` : 'note     no NVIDIA GPU seen: the demo will still run on CPU or another backend, slowly');
console.log(`\n${node ? 'The tests can run: npm test' : 'The tests need a newer node.'}${models ? '  A village can run: ./demo.sh' : '  A voiced village run needs the items marked MISSING.'}`);
process.exit(!node || (process.argv.includes('--models') && !models) ? 1 : 0);
