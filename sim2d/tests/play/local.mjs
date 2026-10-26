// A local agentic player for long headless play runs (Uri, 23 Oct: "haiku is too expensive for a long run", "or the 3b can
// play"): llama3.2:3b, the model already loaded for voicing talk, so no reloads and nothing paid per call. It plays the stranger
// as the Haiku player did, with intent of its own: on the first turn it makes up who it is and one or two wants from what it
// sees; each turn it picks whom to go up to and what to say for them; once a sim day it keeps or changes its wants. Short,
// concrete prompts (a 3B loses the thread in long ones): who it is, its wants, its last few moves, the turn.
//   node tests/play/local.mjs runs/play-x [seed]      (with births-headless --play=runs/play-x)
// Writes player.jsonl beside the turns: each move, its reason, the wants, and the model's GPU seconds (Ollama total_duration).
// PLACEHOLDER: the prompt wordings, the temperature, how many past moves it sees.
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'fs';
const dir = process.argv[2], seed = Number(process.argv[3] || 1);
const MODEL = process.env.PLAYER_MODEL || 'llama3.2:3b', URL = process.env.OLLAMA || 'http://127.0.0.1:11434';
const ME = 'Wilfrith';
let who = null, wants = [], wantsDay = -1, moves = [];
// (Uri, 26 Oct: a player who ACTS) PLAYER_ACTS=1: besides talking it may strike the one it goes up to, or move into a house that
// stands empty, its own choice each turn; and so a test always has both, by turn ACT_BY (default 20) it strikes, by 2 × ACT_BY it
// takes a house, if it hasn't chosen to (logged as forced). PLACEHOLDER
const ACTS = !!process.env.PLAYER_ACTS, ACT_BY = Number(process.env.ACT_BY || 20); let struck = false, took = false, tries = { strike: 0, take: 0 };   // moves: the last few { to, lines, them }

async function ask(system, user, n) {
  const t0 = Date.now();
  try {
    const r = await fetch(`${URL}/api/chat`, { method: 'POST', signal: AbortSignal.timeout(120000), body: JSON.stringify({ model: MODEL, stream: false, format: 'json', keep_alive: '30m',
      options: { seed: seed * 100000 + n, temperature: 0.7, num_predict: 200 }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    const j = await r.json();
    return { out: JSON.parse(j.message?.content || 'null'), gpu: (j.total_duration || 0) / 1e9, wall: (Date.now() - t0) / 1000 };
  } catch (e) { return { out: null, gpu: 0, wall: (Date.now() - t0) / 1000, err: String(e).slice(0, 120) }; }
}
const first = p => p.split(' (')[0].split(' ')[0];
const cut = (x, k) => x.length > k ? x.slice(0, k) + '…' : x;
function seen(t) {   // the turn, briefly and concretely
  const out = [`It is ${t.time}.`];
  if (t.setting) out.push(`Known to all: ${t.setting}.`);
  if (t.came) out.push(`${t.came.by} has come up to you and says: "${cut(t.came.says, 200)}"`);
  if (t.last?.to) for (const s of t.last.said || []) out.push(`Just now ${first(t.last.to)} told you: "${cut(s.them, 160)}"`);
  if (t.last?.did) out.push(`Just now: ${t.last.text}`);
  out.push('Talk of the village: ' + t.saying.slice(0, 4).map(x => cut(x, 100)).join(' | '));
  if (t.plots.length) out.push('Plans afoot: ' + t.plots.slice(0, 3).map(x => cut(x, 100)).join(' | '));
  if (t.overheard?.length) out.push('You overheard: ' + t.overheard.slice(-2).map(x => cut(x, 120)).join(' | '));
  out.push('People about: ' + t.people.filter(p => !p.startsWith(ME)).map(p => p.replace(/ \(([^)]*)\), (.*)$/, ' ($1, $2)')).join('; '));
  return out.join('\n');
}
const log = x => appendFileSync(`${dir}/player.jsonl`, JSON.stringify(x) + '\n');

for (let n = 0; ; n++) {
  const f = `${dir}/turn-${n}.json`;
  for (let s = 0; !existsSync(f); s++) { if (existsSync(`${dir}/ENDED`) || s > 3600 * 6) process.exit(0); await new Promise(r => setTimeout(r, 1000)); }
  await new Promise(r => setTimeout(r, 300));
  const t = JSON.parse(readFileSync(f, 'utf8')), day = Number((t.time.match(/day (\d+)/) || [])[1] || 0), view = seen(t);
  // what the last one answered
  if (moves.length && t.last?.to && first(t.last.to) === moves[moves.length - 1].to) moves[moves.length - 1].them = (t.last.said || []).map(s => s.them).join(' ');
  let gpu = 0;
  // who it is and what it wants: made up on the first turn, looked at again each new day
  if (!who || day !== wantsDay) {
    const r = await ask(`You are ${ME}, a stranger who has just come to the village of Ashwick, in England, in the year 1000.`,
      `${view}\n\n${who ? `You are: ${who}\nWhat you have wanted here: ${wants.join('; ')}\nYour last moves: ${moves.map(m => `to ${m.to}: ${m.lines.join(' ')}`).join(' / ') || 'none'}\n\nA new day. Keep what you want, or change it if it is done or hopeless.` : 'Decide who you are and why you came. You came for your own reasons, and what is going on among its people draws you in: decide what you want here, from what you see.'}\n` +
      `Answer in JSON: {"who": "<what kind of man you are and why you came, one sentence; not a name: you are ${ME}>", "wants": ["<something you want to come about in Ashwick, a short sentence starting with a verb, naming the villager it is about>", "<optionally a second>"], "why": "<a few words>"}`, n * 2 + 1);
    gpu += r.gpu;
    if (r.out?.wants?.length) { who = String(r.out.who || who || 'a wanderer'); const before = wants.join('; '); wants = r.out.wants.slice(0, 2).map(String); wantsDay = day;
      log({ n, time: t.time, wants, who, why: r.out.why, changed: before !== wants.join('; '), gpu: r.gpu }); console.log(`  ★ ${t.time} ${who} · wants: ${wants.join('; ')}`); }
  }
  const names = t.people.filter(p => !p.startsWith(ME)).map(first);
  const sys = `You are ${ME}, a stranger in the village of Ashwick, year 1000. ${who}\nWhat you want here: ${wants.join('; ')}.\nEach turn you go up to one villager and say one or two short lines (a sentence each), plainly, as a man of the year 1000 would. Do what serves what you want: ask, tell, press, persuade, warn. Follow up on what people told you; don't say the same thing twice.`;
  const user = `${view}\n\nYour last moves:\n${moves.map(m => `- to ${m.to}: "${cut(m.lines.join(' '), 90)}"${m.them ? ` → they said: "${cut(m.them, 120)}"` : ''}`).join('\n') || '- none yet'}\n\n` +
    `Answer in JSON: {"to": "<the first name of one of the people about>", "lines": ["<what you say>", "<optionally one more>"], "why": "<a few words: how it serves what you want>"` +
    (ACTS ? `, "act": "talk" or "strike" (you hit them instead of talking) or "take house" (you move into a house that stands empty)}` : '}') +
    (t.came ? `\n(${first(t.came.by)} came to you: you may answer them.)` : '');
  const r = await ask(sys, user, n * 2 + 2);
  gpu += r.gpu;
  // (trial p3b: the 3B said the same lines again, word for word, two turns apart) once more, told so
  // (p3b-trial2: or copied the last line and added to it) a line mostly made of one said before is said again
  const wordsOf = x => new Set(String(x).toLowerCase().match(/[a-z']+/g) || []), before = moves.flatMap(m => m.lines).map(wordsOf);
  const again = l => { const w = wordsOf(l); return before.some(b => b.size && [...b].filter(x => w.has(x)).length >= 0.6 * b.size); };
  if ((Array.isArray(r.out?.lines) ? r.out.lines : []).some(again)) {
    const r2 = await ask(sys, user + `\n\nYou said that before, word for word. Say something new that moves it on.`, n * 2 + 1000); gpu += r2.gpu; if (r2.out) r.out = r2.out;
  }
  let to = r.out?.to && names.find(x => x.toLowerCase() === String(r.out.to).split(' ')[0].toLowerCase());
  // (a line is a line: p3b-trial2's grew to 80 words, speeches) at most ~25 words, cut at a sentence end where there is one
  const short = x => { const w = x.trim().split(/\s+/); if (w.length <= 25) return x.trim(); const c = w.slice(0, 25).join(' '), e = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? '), c.lastIndexOf('! ')); return e > 20 ? c.slice(0, e + 1) : c + '…'; };
  const lines = (Array.isArray(r.out?.lines) ? r.out.lines : [r.out?.lines]).filter(x => typeof x === 'string' && x.trim()).slice(0, 2).map(short);
  if (!to) to = names.find(nm => lines.some(l => new RegExp(`\\b${nm}\\b`).test(l)));   // (named in what it says)
  const full = to && t.people.find(p => first(p) === to)?.split(' (')[0];
  let move = full && lines.length ? { to: full, say: lines } : { pass: true, why: r.out ? `no one about fit (${cut(JSON.stringify(r.out), 80)})` : `no answer (${r.err || 'bad JSON'})` };
  // (done when the sim says so: a blow struck or missed, a house moved into; a forced try at most 3 times each)
  if (t.last?.did === 'strike' && /hit|missed|killed/.test(t.last.result)) struck = true;
  if (t.last?.did === 'take house' && t.last.result === 'yes') took = true;
  const act = ACTS && String(r.out?.act || '').toLowerCase(), any = t.people.filter(p => !p.startsWith(ME) && !/at home|in the |at the /.test(p)).map(p => p.split(' (')[0]);
  let forced = false;
  if (act === 'strike' && full) move = { to: full, strike: true };
  else if (/take/.test(act || '')) move = { take: true };
  else if (ACTS && !struck && n >= ACT_BY && tries.strike < 3 && any[0]) { move = { to: any.includes(full) ? full : any[0], strike: true }; forced = true; tries.strike++; }
  else if (ACTS && !took && n >= 2 * ACT_BY && tries.take < 3) { move = { take: true }; forced = true; tries.take++; }
  writeFileSync(`${dir}/move-${n}.json`, JSON.stringify(move));
  if (!move.pass) moves = [...moves, { to, lines }].slice(-4);
  log({ n, time: t.time, to: move.to || null, lines: move.say || null, act: move.strike ? 'strike' : move.take ? 'take house' : null, forced, why: r.out?.why || move.why, pass: !!move.pass, gpu, wall: r.wall });
  console.log(`  ${t.time} → ${move.to || 'pass'}: ${(move.say || [move.why]).join(' / ')}  [${r.out?.why || ''}] (${gpu.toFixed(1)} s)`);
}
