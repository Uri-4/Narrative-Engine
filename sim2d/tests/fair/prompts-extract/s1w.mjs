// round s1w (26 Oct): s1 with the fourth wall down, told it reads for a simulated village's story (tests/fair/PLAN.md)
import { compose as s1 } from './s1.mjs';
export const compose = dialogue => s1(dialogue, 'You read for a simulation of a medieval village, picking out what will drive its story. A conversation between two of its villagers, line by line');
