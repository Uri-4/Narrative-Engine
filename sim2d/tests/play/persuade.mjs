// A local player whose one aim is to win a meeting (Uri, 12 Nov: "a player that is good at social engineering results"). It plays
// the stranger in a headless play run (births-headless --play=DIR), on the model already loaded. One villager at a time, in four
// steps: ask what troubles them; say their trouble back and give something first, asking nothing; propose one place and one hour
// with a reason from their trouble; ask for a plain yes. No meeting booked after that: the next villager. A meeting booked: it
// goes there when the hour nears and waits. It measures how often a settled villager agrees, and whether the meeting is kept.
//   node tests/play/persuade.mjs runs/play-x      → runs/play-x/persuade.jsonl, and a summary at the end
// PLACEHOLDER: the steps, their wordings, four turns a villager.
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'fs';
const dir = process.argv[2], MODEL = process.env.PLAYER_MODEL || 'qwen3.5:4b', URL = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
const first = p => p.split(' (')[0].split(' ')[0], log = o => appendFileSync(`${dir}/persuade.jsonl`, JSON.stringify(o) + '\n');
async function line(goal, ctx, n) {
  try {
    const r = await fetch(`${URL}/api/chat`, { method: 'POST', signal: AbortSignal.timeout(120000), body: JSON.stringify({ model: MODEL, stream: false, think: false, keep_alive: '30m',
      format: { type: 'object', properties: { line: { type: 'string' } }, required: ['line'] }, options: { seed: 500 + n, temperature: 0.6, num_predict: 120 },
      messages: [{ role: 'system', content: 'You write what a stranger, newly come to a medieval village, says to a villager. Plain short words, warm and direct, at most two sentences and 35 words. Never a threat, never a lie about who you are.' },
        { role: 'user', content: `${ctx}\n\nWrite the stranger's next line. ${goal}` }] }) });
    return JSON.parse((await r.json()).message?.content || '{}').line?.trim() || null;
  } catch { return null; }
}
const STEPS = [
  (nm) => [`Greet ${nm} by name and ask what troubles them most this season. Ask nothing else.`, null],
  (nm) => [`Say ${nm}'s trouble back to them in a few of their own words, so they know you heard it, and give something for it now, freely: two silver pennies in their hand, with no debt and nothing asked.`, null],
  (nm, place, hour, phrase) => [`Ask ${nm} to meet you ${place} ${phrase}, giving one reason that comes from their own trouble, and ask them to say yes or no.`, `Meet me ${place} ${phrase}. Will you come, yes or no?`],
  (nm, place, hour, phrase) => [`Say only this, kindly: you ask nothing but that they come ${place} ${phrase}, and ask ${nm} for one word, yes.`, `${place[0].toUpperCase() + place.slice(1)}, ${phrase}. Say yes, ${nm}, and I will be there.`],
];
const SKIP = /\((child|lord|stranger)\)/, tried = [], stats = { asked: 0, booked: [], over: [] };
let cur = null, step = 0, said = [], waiting = null;
for (let n = 0; ; n++) {
  const f = `${dir}/turn-${n}.json`;
  for (let s = 0; !existsSync(f); s++) { if (existsSync(`${dir}/ENDED`) || s > 1800) { n = -1; break; } await new Promise(r => setTimeout(r, 500)); }
  if (n < 0) break;
  await new Promise(r => setTimeout(r, 200));
  const t = JSON.parse(readFileSync(f, 'utf8')), [, D, H, M] = t.time.match(/day (\d+) (\d+):(\d+)/).map(Number), now = D * 1440 + H * 60 + M;
  const move = m => { writeFileSync(`${dir}/move-${n}.json`, JSON.stringify(m)); log({ n, time: t.time, ...m, meetings: t.meetings }); };
  for (const m of t.meetings || []) { const key = m.split(':')[0]; if (!stats.booked.includes(key)) { stats.booked.push(key); log({ n, booked: m }); } if (/: over;/.test(m) && !stats.over.some(o => o.startsWith(key))) stats.over.push(m); }
  const open = (t.meetings || []).find(m => !/: over;/.test(m));
  if (open) {   // a meeting is booked: go when its hour nears, and wait there; till then leave the village be
    const [, d, h, mi] = open.match(/day (\d+) at (\d+):(\d+)/).map(Number), at = d * 1440 + h * 60 + mi;
    if (cur) { tried.push(cur); cur = null; }
    move(now >= at - 60 ? { go: true } : { pass: true, why: 'waiting for the hour of the meeting' }); continue;
  }
  const them = t.last?.said?.slice(-1)[0]?.them; if (cur && them) said.push(`${cur}: ${them}`);
  if (cur && (step >= STEPS.length || /turn(s|ed)? away|walk(s|ed)? (off|away)/i.test(t.last?.text || ''))) { tried.push(cur); cur = null; }
  if (!cur) { const p = t.people.find(p => !SKIP.test(p) && !tried.includes(first(p))); if (!p) { move({ pass: true, why: 'no one left to ask' }); continue; }
    cur = first(p); step = 0; said = []; cur && (waiting = /at the (smithy|alehouse|chapel|hall)/.exec(p)?.[1] || null); }
  const place = waiting ? (waiting === 'alehouse' ? 'at the alehouse' : `at the ${waiting}`) : 'at the well';
  const [hour, phrase] = H < 11 ? [12, 'at midday'] : H < 14 ? [15, 'this afternoon'] : H < 17 ? [18, 'at dusk'] : [30, 'tomorrow at dawn'];
  const [goal, fallback] = STEPS[step](cur, place, hour, phrase);
  const text = await line(goal, said.length ? `The talk so far:\n${said.join('\n')}` : `The stranger walks up to ${cur}.`, n) || fallback || `Good day, ${cur}. What troubles you most this season?`;
  if (step === 2) stats.asked++;
  said.push(`Stranger: ${text}`); step++;
  move({ to: cur, say: [text] });
}
const sum = `asked ${stats.asked} villagers to meet · ${stats.booked.length} meetings booked · ${stats.over.length} reached their hour: ${stats.over.join(' | ') || '-'}\nbooked: ${stats.booked.join(' | ') || '-'}\nasked, in turn: ${tried.join(', ')}${cur ? ', ' + cur : ''}`;
console.log(sum); log({ summary: sum });
