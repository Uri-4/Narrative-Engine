// Fondness (the user, 19 Oct: weddings and new households as events that can happen, but no romance written into the lore:
// "if you hardcode the romance lore that's antithetical to the system"). Two unmarried grown villagers of opposite sex
// (the user: no same-sex relationships in this setting; any age gap, both grown; a stranger too, rarer by wariness) who keep
// meeting may grow fond, each of the other on their own, by a chemistry the pair has by chance: one-sided (often), mutual, or
// two after the same one. It fades when they stop meeting; the fond seek the other out now and then, the shy less.
// Once fond, it colours what they say (minds.js mindText), and from there it can become gossip, a stated aim to wed
// (minds.js MATCH, wed), a rival. Nothing here says who loves whom. PLACEHOLDER numbers, the designer's call.
import { makeRng, hashSeed } from './rng.js';
import { sexOf } from './village.js';
import { generate } from './llm.js';
import { warinessToward } from './familiar.js';

export const FOND = {
  on: true,
  gain: 0.06,     // fondness per meeting, times the pair's chemistry
  fade: 0.9,      // kept per day
  at: 0.5,        // fond enough that it shows in what they say
  deep: 0.85,     // in love
  seek: 0.15,     // chance an hour that someone fond goes to find them (times fondness, less for the anxious)
  click: 3,       // chemistry = u^click: most pairs never get far, a few click
  talk: 0.15,     // (the user, 19 Oct: the model decides in a voiced talk whether the other's words make them fonder) a talk that
                  // warms one toward the other adds this, one that cools takes it away (warmth)
};

// (21 Oct, f5: Hereward, his wife driven out, was told he was widowed) only a death ends a marriage; one driven out is still wed
export const unwed = (sim, a) => a && !a.gone && a.role !== 'child' && !a.raider && (a.spouse == null || sim.agents[a.spouse]?.gone === 'dead');
export const canFond = (sim, a, b) => a !== b && unwed(sim, a) && unwed(sim, b) && sexOf(a) && sexOf(b) && sexOf(a) !== sexOf(b);
// how much a likes b, by chance and for good (a's for b is not b's for a); a stranger, or for a stranger, less by wariness
// (toward a stranger, the wariness eases as they come to know them)
export const chemistry = (sim, a, b) => makeRng(hashSeed(sim.seed, `fond ${a.id} ${b.id}`)).next() ** FOND.click *
  (a.role === 'stranger' || b.role === 'stranger' ? 1 - (b.role === 'stranger' ? warinessToward(sim, a.id, b.id) : sim.dispositions[a.id]?.wariness ?? 0.5) : 1);   // (less wary of a stranger they've come to know: familiar.js)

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
// every hour: the fond go to find the one they're fond of, for an hour or two (unless already seeking someone, for a goal)
export function seekFondly(sim, rng) {
  if (!FOND.on) return;
  for (const [x, m] of Object.entries(sim.fond || {})) {
    const a = sim.agents[+x], [top] = fondOf(sim, +x);
    if (!top || !a || a.gone || a.seek) continue;
    if (rng.chance(FOND.seek * top[1] * (1 - 0.6 * (sim.dispositions[a.id]?.neuroticism ?? 0.5)))) a.seek = { target: top[0], until: sim.t + 60 + rng.int(60), fond: true };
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

// after a voiced talk between two who could grow fond (the user, 19 Oct): the model reads whether what each heard made them
// warmer toward the other, cooler, or neither, and their fondness moves by FOND.talk. Each on their own: one can warm, one cool
// (asked as two yes/no questions, one call for each of them, both at once: one question for both gave the second one backwards;
// "warmer, cooler or the same?" made the 3B call talk of the mill shutting "cooler")
const KIND = { type: 'object', properties: { kind: { type: 'boolean' }, hurtful: { type: 'boolean' } }, required: ['kind', 'hurtful'] };
export async function warmth(sim, rec, opts = {}) {
  const A = sim.agents[rec.a], B = sim.agents[rec.b];
  if (!FOND.on || !rec.dialogue || !canFond(sim, A, B)) return;
  const [na, nb] = [A, B].map(p => p.name.split(' ')[0]);
  // a talk in which neither ever speaks to the other ("you", or their name) is about other things: it moves no one
  if (!new RegExp(`\\b(you|your|yours|yourself|${na}|${nb})\\b`, 'i').test(rec.dialogue.replace(/^\w+:/gm, ''))) return;
  const ask = (x, y) => generate([{ role: 'user', content: `A conversation between ${na} and ${nb}, two villagers:\n${rec.dialogue}\n\n` +
    `kind: is ${y} kind, warm or thoughtful toward ${x}?\nhurtful: is ${y} unkind, cold or hurtful toward ${x}?` }],
    { format: KIND, temperature: 0, seed: opts.seed }).then(q => !q ? null : q.kind && !q.hurtful ? 'warmer' : q.hurtful && !q.kind ? 'cooler' : 'same');
  // (22 Oct speed audit) each speaker's warmth was read with their mind (minds.js readMind, toward): ask only where it wasn't
  const [ra, rb] = await Promise.all([rec.toward?.[B.id] ?? ask(na, nb), rec.toward?.[A.id] ?? ask(nb, na)]);
  const r = (ra || rb) && { a: ra, b: rb };
  if (!r) return;
  const f = (sim.fond ||= {});
  rec.warmth = [];
  for (const [x, y, how] of [[A, B, r.a], [B, A, r.b]]) {
    if (how !== 'warmer' && how !== 'cooler') continue;
    const m = (f[x.id] ||= {});
    m[y.id] = Math.max(0, Math.min(1, (m[y.id] || 0) + (how === 'warmer' ? FOND.talk : -FOND.talk)));
    rec.warmth.push({ who: x.id, to: y.id, how });
  }
}
