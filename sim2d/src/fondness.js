// Fondness (the user, 19 Oct: weddings and new households as events that can happen, but no romance written into the lore:
// "if you hardcode the romance lore that's antithetical to the system"). Two unmarried grown villagers of opposite sex
// (the user: no same-sex relationships in this setting) who keep meeting may grow fond, each of the other on their own,
// by a chemistry the pair has by chance: one-sided, mutual, or two after the same one. It fades when they stop meeting.
// Once fond, it colours what they say (minds.js mindText), and from there it can become gossip, a stated aim to wed
// (minds.js MATCH, wed), a rival. Nothing here says who loves whom. PLACEHOLDER numbers, the designer's call.
import { makeRng, hashSeed } from './rng.js';
import { sexOf } from './village.js';

export const FOND = {
  on: true,
  gain: 0.06,     // fondness per meeting, times the pair's chemistry
  fade: 0.9,      // kept per day
  at: 0.5,        // fond enough that it shows in what they say
  deep: 0.85,     // in love
  ageGap: 12,     // years apart at most
  click: 3,       // chemistry = u^click: most pairs never get far, a few click
};

const free = (sim, a) => a && !a.gone && a.role !== 'child' && a.role !== 'stranger' && !a.raider && (a.spouse == null || sim.agents[a.spouse]?.gone);
export const canFond = (sim, a, b) => a !== b && free(sim, a) && free(sim, b) && sexOf(a) && sexOf(b) && sexOf(a) !== sexOf(b) &&
  Math.abs((a.age ?? 30) - (b.age ?? 30)) <= FOND.ageGap;
// how much a likes b, by chance and for good (a's for b is not b's for a)
export const chemistry = (sim, a, b) => makeRng(hashSeed(sim.seed, `fond ${a.id} ${b.id}`)).next() ** FOND.click;

// each meeting (sim.js step)
export function noteFondness(sim, events) {
  if (!FOND.on) return;
  for (const e of events) {
    const a = sim.agents[e.speaker], b = sim.agents[e.listener];
    if (!canFond(sim, a, b)) continue;
    const f = (sim.fond ||= {});
    for (const [x, y] of [[a, b], [b, a]]) { const m = (f[x.id] ||= {}); m[y.id] = Math.min(1, (m[y.id] || 0) + FOND.gain * chemistry(sim, x, y)); }
  }
}
// once a day
export function fadeFondness(sim) {
  for (const [x, m] of Object.entries(sim.fond || {})) for (const y of Object.keys(m)) {
    if (!canFond(sim, sim.agents[+x], sim.agents[+y])) { delete m[y]; continue; }   // wed to another, gone
    if ((m[y] *= FOND.fade) < 0.05) delete m[y];
  }
}
// who a villager is fond of, most first: [[id, fondness]]
export const fondOf = (sim, id) => Object.entries(sim.fond?.[id] || {}).map(([y, v]) => [+y, v]).filter(([, v]) => v >= FOND.at).sort((p, q) => q[1] - p[1]);
// for their prompt: only their own feeling (they don't know the other's)
export function fondText(sim, a) {
  const [top] = fondOf(sim, a.id);
  if (!top) return '';
  const b = sim.agents[top[0]];
  return top[1] >= FOND.deep ? `You are in love with ${b.name}, and it is hard to hide.` : `You have grown fond of ${b.name}, though you have not said so.`;
}
