// Talk events (Uri, 26 Oct: "make talk events basically", approved as a test; tests/fair/PLAN.md, talk events). After a talk one
// of them came for (a step: confront, ask, tell, question, order, convince), a reader, not in character, reads what came of it:
// the other one's own words that show it (copied, checked here against their lines), a sentence of what came of it, and for
// convince a yes or no. The prompt is the test's chosen o2 (tests/fair/talkevents/prompts/o2.mjs), on the 4B.
// What the test found (30 Oct): the copied words are theirs on 152 of 156, and convince's yes/no agrees with a careful read on 10
// of 12 (the phrase lists 3); the sentence is wrong on 1 in 3 held out (it ends the talk more firmly than it ended), and threats
// were invented more often than found. So threats are read but not acted on, and what the news carries is a switch:
//   TALK.news null: today's news, the move alone ("X confronted Y about Z")
//             'words': the move and the other one's words ("...; Y said: '...'"), nothing a reader wrote (my pick, awaiting Uri)
//             'sentence': the move and the reader's sentence ("...; Y denied it and threw him out"), wrong 1 in 3
//   TALK.join: convince's yes or no from the reader, not joinVerdict's phrase lists
//   TALK.toTarget: the one it was done to takes it up as something done to them: their memory has what they said back, and
//             they are asked, at the next minds look, what if anything they mean to do about it (ASK-AT-THRESHOLD: being the one a
//             talk step was aimed at, with news of it; their answer is theirs)
import { generate } from './llm.js';

export const TALK = { news: null, join: false, toTarget: false, model: 'qwen3.5:4b' };
export const talkEventsOn = () => !!(TALK.news || TALK.join || TALK.toTarget);

const SCHEMA = move => ({ type: 'object', properties: {
  happened: { type: 'string' }, their_words: { type: 'string' }, goal: { type: 'string', enum: ['closer', 'further', 'neither'] },
  ...(move === 'convince' ? { answer: { type: 'string', enum: ['yes', 'no', 'undecided'] } } : {}),
  threat_by: { type: 'string' }, threat_words: { type: 'string' } },
  required: ['happened', 'their_words', 'goal', ...(move === 'convince' ? ['answer'] : []), 'threat_by', 'threat_words'] });
// f: { by, to (first names), step, aim, move, dialogue }
export const outcomePrompt = f => [{ role: 'user', content:
  `${f.by} went to ${f.to} to ${f.step.replace(/^./, c => c.toLowerCase())}, wanting to ${f.aim}. What they said:\n${f.dialogue}\n\n` +
  `happened: what came of it between them, in one short sentence, as someone who was there would tell it after: what ${f.to} did ` +
  `or said back that counts, by name, in the past tense. Keep each thing with the one who said it, and say it as firmly as they did: ` +
  `a yes on a condition is a yes on that condition. Only what the lines show; if nothing came of it, say that.\n` +
  `their_words: ${f.to}'s own words that show it, copied exactly from one of ${f.to}'s lines.\n` +
  `goal: did it bring ${f.by}'s wish to ${f.aim} closer to coming about, further from it, or neither?\n` +
  (f.move === 'convince' ? `answer: in the end, did ${f.to} say yes to joining ${f.by}, no, or neither?\n` : '') +
  `threat_by: if one of them said they would do the other harm, their name; otherwise "none".\n` +
  `threat_words: the threat's words, copied exactly from that one's line; otherwise "none".` }];

const norm = s => (s || '').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const linesOf = (d, who) => d.split('\n').filter(l => l.toLowerCase().startsWith(who.toLowerCase() + ':')).map(l => l.slice(l.indexOf(':') + 1).trim());
// the words are in one of the lines, or nearly all of them in order (a dropped "and", a changed ending); returns that line's words as said
export function copiedFrom(q, lines) {
  const w = norm(q).split(' ').filter(Boolean); if (w.length < 2) return null;
  for (const l of lines) { const n = norm(l); if (n.includes(w.join(' '))) return q.trim();
    let i = 0, hit = 0; const lw = n.split(' '); for (const x of w) { const j = lw.indexOf(x, i); if (j >= 0) { hit++; i = j + 1; } }
    if (hit / w.length >= 0.85) return q.trim(); }
  return null;
}
// read a step's talk: { words (theirs, checked, or null), happened, goal, answer ('agreed' | 'refused' | 'undecided' | null), threat }
export async function readOutcome({ by, to, step, aim, move, dialogue }, opts = {}) {
  const r = await (opts.generate || generate)(outcomePrompt({ by, to, step, aim: aim || step, move, dialogue }),
    { format: SCHEMA(move), temperature: 0, seed: opts.seed, model: TALK.model || undefined });
  if (!r) return null;
  const words = copiedFrom(r.their_words, linesOf(dialogue, to)), tb = norm(r.threat_by).split(' ')[0];
  const threatener = [by, to].find(n => norm(n) === tb), tw = threatener && norm(r.threat_words) !== 'none' ? copiedFrom(r.threat_words, linesOf(dialogue, threatener)) : null;
  return { words, happened: (r.happened || '').trim().replace(/\.$/, ''), goal: r.goal || 'neither',
    answer: r.answer === 'yes' ? 'agreed' : r.answer === 'no' ? 'refused' : r.answer ? 'undecided' : null,
    threat: tw ? { by: threatener, words: tw } : null };   // (read and kept, not acted on: invented 3 times to 1 found, held out)
}
// the outcome as the news carries it, after the move ("X confronted Y about Z"), by TALK.news
export function newsTail(out, toFirst) {
  if (!out) return '';
  if (TALK.news === 'words' && out.words) return `; ${toFirst} said: "${clip(out.words, 25)}"`;
  if (TALK.news === 'sentence' && out.happened && !/^nothing came of it/i.test(out.happened)) return `; ${out.happened}`;
  return '';
}
const clip = (s, n) => { const w = s.replace(/^["']|["']$/g, '').split(/\s+/); return w.length > n ? w.slice(0, n).join(' ') + '...' : w.join(' '); };
