// Round 2, the fourth wall down: the same as o2, told what it reads for
import { compose as c2 } from './o2.mjs';
export { schema } from './o1.mjs';
export const compose = f => { const [m] = c2(f); return [{ role: 'user', content: `You read the talk of two villagers in a simulated village, to record what came of it for the village's story.\n\n${m.content}` }]; };
