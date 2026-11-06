// round g1 (6 Nov, who needs others, tests/fair/PLAN.md): the sim's personal-goal prompt (minds.js personalFrom) with its last
// question asked as a choice, alone or with others. The 4B answers false to "does it need several villagers together?" on
// nearly every aim.
import { personalFrom } from '../../../src/minds.js';
export const sampling = null;
export const format = { type: 'object', properties: { aim: { type: 'string' }, alone_or_with_others: { type: 'string', enum: ['alone', 'with others'] } }, required: ['aim', 'alone_or_with_others'] };
export const group = r => r?.alone_or_with_others === 'with others';
export function compose(f) {
  const [m] = personalFrom(f);
  return [{ ...m, content: m.content.replace(/needs_others: .*$/, `alone_or_with_others: could ${f.A} bring it about by ${f.A}'s own hands, or only with others of the village beside them?`) }];
}
