// round g2 (6 Nov, who needs others, tests/fair/PLAN.md): the sim's personal-goal prompt (minds.js personalFrom) with its last
// question asked as whom the villager would want beside them: a group goal if anyone is named.
import { personalFrom } from '../../../src/minds.js';
export const sampling = null;
export const format = { type: 'object', properties: { aim: { type: 'string' }, with_whom: { type: 'string' } }, required: ['aim', 'with_whom'] };
export const group = r => !!r?.with_whom && !/^(no one|nobody|none|alone|-)?\.?$/i.test(r.with_whom.trim());
export function compose(f) {
  const [m] = personalFrom(f);
  return [{ ...m, content: m.content.replace(/needs_others: .*$/, `with_whom: whom of Ashwick would ${f.A} want beside them to bring it about? Their names, or "no one" if ${f.A} can do it alone.`) }];
}
