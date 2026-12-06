// round s5 (10 Nov, the step read; tests/minds/threatread 'alone'): s4 without the want at all.
import { compose as s4, format as f4 } from './s4.mjs';
export const compose = c => s4(c, false), format = f4;
