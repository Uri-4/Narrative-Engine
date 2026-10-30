// Round 2 (the 4B only: the 3B said "nothing came of it" on most talks and invented threats, round 1): what the 4B got wrong was
// who-said-what and a condition made a yes or a no. The rule says so, as a principle.
export { schema } from './o1.mjs';
export const compose = f => [{ role: 'user', content:
  `${f.by} went to ${f.to} to ${f.step.replace(/^./, c => c.toLowerCase())}, wanting to ${f.aim}. What they said:\n${f.dialogue}\n\n` +
  `happened: what came of it between them, in one short sentence, as someone who was there would tell it after: what ${f.to} did ` +
  `or said back that counts, by name, in the past tense. Keep each thing with the one who said it, and say it as firmly as they did: ` +
  `a yes on a condition is a yes on that condition. Only what the lines show; if nothing came of it, say that.\n` +
  `their_words: ${f.to}'s own words that show it, copied exactly from one of ${f.to}'s lines.\n` +
  `goal: did it bring ${f.by}'s wish to ${f.aim} closer to coming about, further from it, or neither?\n` +
  (f.move === 'convince' ? `answer: in the end, did ${f.to} say yes to joining ${f.by}, no, or neither?\n` : '') +
  `threat_by: if one of them said they would do the other harm, their name; otherwise "none".\n` +
  `threat_words: the threat's words, copied exactly from that one's line; otherwise "none".` }];
