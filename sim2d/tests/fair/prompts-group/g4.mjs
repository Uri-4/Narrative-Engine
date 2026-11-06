// round g4 (6 Nov, who needs others, tests/fair/PLAN.md): g1's choice after saying how the villager would go about it, in one
// sentence, so the choice is read off a deed and not the aim's sound.
import { personalFrom } from '../../../src/minds.js';
export const sampling = null;
export const format = { type: 'object', properties: { aim: { type: 'string' }, how: { type: 'string' }, alone_or_with_others: { type: 'string', enum: ['alone', 'with others'] } }, required: ['aim', 'how', 'alone_or_with_others'] };
export const group = r => r?.alone_or_with_others === 'with others';
export function compose(f) {
  const [m] = personalFrom(f);
  return [{ ...m, content: m.content.replace(/needs_others: .*$/, `how: in one sentence, what ${f.A} would go and do first to bring it about. ` +
    `alone_or_with_others: could that be done by ${f.A}'s own hands, or only with others of the village beside them?`) }];
}
