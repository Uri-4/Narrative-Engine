// The 4B's personal-goal ask (6 Nov, "who needs others", tests/fair/PLAN.md; was tests/fair/prompts-group/g1.mjs): the sim's own
// prompt (minds.js personalFrom) with its last question asked as a choice, alone or with others. On today's question the 4B
// marked 7 of 60 tuning aims, catching 7 of the 17 that need others; on this one it catches 18 of 19 (held out 6 of 6) but also
// flags most that don't (25 of 41; held out 20 of 33), as the 7B did (24 of 25 of its flags on aims that need no one).
import { personalFrom } from './minds.js';
export const format = { type: 'object', properties: { aim: { type: 'string' }, alone_or_with_others: { type: 'string', enum: ['alone', 'with others'] } }, required: ['aim', 'alone_or_with_others'] };
export const group = r => r?.alone_or_with_others === 'with others';
export function compose(f) {
  const [m] = personalFrom(f);
  return [{ ...m, content: m.content.replace(/needs_others: .*$/, `alone_or_with_others: could ${f.A} bring it about by ${f.A}'s own hands, or only with others of the village beside them?`) }];
}
