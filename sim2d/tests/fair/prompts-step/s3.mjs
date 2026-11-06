// round s3 (6 Nov, the step read): s1 with the want left out: the deed read by its words alone.
import { compose as s1 } from './s1.mjs';
export function compose(c) { return s1(c).replace(/\n\(.+? does it because .+?\)\n/, '\n'); }
