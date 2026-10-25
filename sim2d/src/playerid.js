// The player's id was 'you' until 26 Oct (Uri: "'you' is confusing because prompts use 'you' for the villager"); it is 'player'.
// Saved runs, snapshots and replays written before read through this: a value that is exactly 'you' becomes 'player'; a key 'you'
// holding an object or a number (who knew of a deed, a plot's or a faction's player, a refusal) becomes 'player' (a key 'you' holding
// words is the player's line in a play turn, and stays); the sim's you… fields become player… (youInv: playerInv)
export function fromOldIds(x) {
  if (x === 'you') return 'player';
  if (Array.isArray(x)) return x.map(fromOldIds);
  if (!x || typeof x !== 'object') return x;
  const out = {};
  for (const [k, v] of Object.entries(x)) {
    const key = k === 'you' && typeof v !== 'string' ? 'player' : /^you[A-Z]/.test(k) ? `player${k.slice(3)}` : k;
    out[key] = fromOldIds(v);
  }
  return out;
}
