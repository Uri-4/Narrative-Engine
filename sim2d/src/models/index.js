// Every belief model implements the same interface so they can run side by side:
//   create({ n, topics, claims, rng, p }) → { seed, exchange, tick, view, describe }
//   view(i, topic) → { lean, conviction, dominant, held: [{root, w}], detail }
// Per-topic state is created on first use, because new topics can be born mid-run.
import { GBP } from './gbp.js';
import { RA } from './relativeAgreement.js';
import { MOG } from './mixture.js';
import { EVIDENCE } from './evidence.js';

export const MODELS = [GBP, RA, MOG, EVIDENCE];
