// Round 3: round 2's errors (cases 25-44 marked blind): a doubt or a caution made a refusal, a refusal of what was never asked,
// a plan to do something told as done, a reason no one gave. The rule puts each as a principle.
export { schema } from './o1.mjs';
export const compose = f => [{ role: 'user', content:
  `${f.by} went to ${f.to} to ${f.step.replace(/^./, c => c.toLowerCase())}, wanting to ${f.aim}. What they said:\n${f.dialogue}\n\n` +
  `happened: what came of it between them, in one short sentence, as someone who was there would tell it after: what ${f.to} did ` +
  `or said back that counts, by name, in the past tense. Tell it as firmly as it was said and no firmer: a doubt or a warning is not a ` +
  `refusal, a yes on a condition is a yes on that condition, someone who says they mean to do a thing has said so and not yet done it, ` +
  `and no one refuses what they were not asked. Keep each thing with the one who said it, and give no reason no one gave. If nothing ` +
  `came of it, say that.\n` +
  `their_words: ${f.to}'s own words that show it, copied exactly from one of ${f.to}'s lines.\n` +
  `goal: did it bring ${f.by}'s wish to ${f.aim} closer to coming about, further from it, or neither?\n` +
  (f.move === 'convince' ? `answer: in the end, did ${f.to} say yes to joining ${f.by}, no, or neither?\n` : '') +
  `threat_by: if one of them said they would do the other harm, their name; otherwise "none".\n` +
  `threat_words: the threat's words, copied exactly from that one's line; otherwise "none".` }];
