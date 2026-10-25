// The village as it stood, kept and put back (Uri, 24 Oct: "if player dies make it restart the day"). snapshot(...roots) walks every
// object reachable from the roots (the sim, the catalogue, whatever else the caller holds) and keeps a shallow copy of each: its own
// properties, an array's items, a Map's or a Set's entries, a random generator's place in its sequence, what a belief model's closure holds (their save and load). restore(snap) puts each
// object's contents back as they were, in place, so whoever holds a reference still holds the right object, and what was made since
// is simply no longer reached. Functions are kept as they are; DOM nodes and promises are not walked.
const isNode = x => typeof Node !== 'undefined' && x instanceof Node;
export function snapshot(...roots) {
  const kept = new Map(), todo = [...roots];
  const walk = v => { if (v && (typeof v === 'object') && !kept.has(v) && !isNode(v) && !(v instanceof Promise)) todo.push(v); };
  while (todo.length) {
    const o = todo.pop(); if (kept.has(o)) continue;
    if (ArrayBuffer.isView(o)) { kept.set(o, { view: o.slice() }); continue; }
    const k = { props: Object.getOwnPropertyDescriptors(o) };
    // (a random generator's place, a belief model's piles: state a closure holds, through the object's save and load)
    if (typeof o.save === 'function' && typeof o.load === 'function') { k.hid = o.save(); walk(k.hid); }
    if (o instanceof Map) k.map = [...o];
    if (o instanceof Set) k.set = [...o];
    kept.set(o, k);
    for (const d of Object.values(k.props)) walk(d.value);
    for (const [a, b] of k.map || []) { walk(a); walk(b); }
    for (const a of k.set || []) walk(a);
  }
  return { kept, t: roots[0]?.t };
}
export function restore(snap) {
  for (const [o, k] of snap.kept) {
    if (k.view) { o.set(k.view); continue; }
    if (Object.isFrozen(o)) continue;
    for (const key of Reflect.ownKeys(o)) if (!(key in k.props) && Object.getOwnPropertyDescriptor(o, key)?.configurable) delete o[key];
    if (Array.isArray(o)) o.length = k.props.length.value;
    for (const key of Reflect.ownKeys(k.props)) { const d = k.props[key]; if (key !== 'length' || !Array.isArray(o)) { const now = Object.getOwnPropertyDescriptor(o, key); if (!now || now.configurable) Object.defineProperty(o, key, d); else if (now.writable) o[key] = d.value; } }
    if (k.map) { o.clear(); for (const [a, b] of k.map) o.set(a, b); }
    if (k.set) { o.clear(); for (const a of k.set) o.add(a); }
    if ('hid' in k) o.load(k.hid);
  }
}
