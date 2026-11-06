// round g3 (6 Nov, who needs others, tests/fair/PLAN.md): g1's choice, asked as whether it can happen without others joining in.
// g1 caught nearly every aim that needs others but flagged 25 of 41 that don't ("confront Edric", "listen to Osgyth").
import { personalFrom } from '../../../src/minds.js';
export const sampling = null;
export const format = { type: 'object', properties: { aim: { type: 'string' }, alone_or_with_others: { type: 'string', enum: ['alone', 'with others'] } }, required: ['aim', 'alone_or_with_others'] };
export const group = r => r?.alone_or_with_others === 'with others';
export function compose(f) {
  const [m] = personalFrom(f);
  return [{ ...m, content: m.content.replace(/needs_others: .*$/, `alone_or_with_others: if ${f.A} went about it by ${f.A}'s own hands, with no one else joining in, could it still come about? Then it is alone; with others only if it can't.`) }];
}
