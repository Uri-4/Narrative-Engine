// round s2 (6 Nov, the step read): s1 plus where a blade is: s1 made 4 of 48 deeds violent (was 11) but read two "at bladepoint"
// as confronting. A blade or a blow in the words is force; a demand without one is not.
import { compose as s1 } from './s1.mjs';
export function compose(c) {
  return s1(c).replace('(talking with someone to help them is not confronting them)',
    '(talking with someone to help them is not confronting them; a blade or a blow in the words is force, and a demand without one is not)');
}
