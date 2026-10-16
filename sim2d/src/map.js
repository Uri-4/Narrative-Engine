// Ashwick as ASCII. Edit freely — rows are padded/trimmed to WIDTH.
//   .  grass      =  path       f g  fields     T  trees     w  water    W  well
//   H  house      d  house door
//   M  manor      m  manor door      C  chapel   c  chapel door
//   V  tavern     v  tavern door     S  smithy   s  smithy door
export const MAP_ASCII = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T.ffffffffff..T.......MMMMMMMM........TT',
  'T.ffffffffff..........MMMMMMMM.........T',
  'T.ffffffffff..........MMMMMMMM.........T',
  'T.ffffffffff..........MMMmMMMM....T....T',
  'T.ffffffffff.............=.............T',
  'T.ffffffffff.............=.....CCCCC...T',
  'T........................=.....CCCCC...T',
  'T..HHH....HHH....HHH.....=.....CCcCC...T',
  'T..HdH....HdH....HdH.....=.......=.....T',
  'T...=......=......=......=.......=.....T',
  'T=======================================',
  'T...=......=......=...=....W....=......=',
  'T..HdH....HdH....HdH..=.........=......=',
  'T..HHH....HHH....HHH..VVVVV...SSSS.....=',
  'T.....................VVVVV...SSSS.....T',
  'T..T..................VVvVV...SsSS..T..T',
  'T.......................=......=.......T',
  'T.gggggggggg..........===========......T',
  'T.gggggggggg...HdH....=...........HdH..T',
  'T.gggggggggg...HHH....=...........HHH..T',
  'T.gggggggggg........www...........HHH..T',
  'T.gggggggggg.......wwwww...............T',
  'T..................wwwww.......T.......T',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];

export const TILE = 8;
export const WIDTH = 40;

const BLOCKING = new Set(['T', 'w', 'H', 'M', 'C', 'V', 'S']);
const BUILDING_KIND = { H: 'house', M: 'manor', C: 'chapel', V: 'tavern', S: 'smithy' };
const DOOR_OF = { d: 'H', m: 'M', c: 'C', v: 'V', s: 'S' };
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function parseMap(rows = MAP_ASCII) {
  const W = WIDTH, H = rows.length;
  const tiles = rows.map(r => r.padEnd(W, '.').slice(0, W)).join('');
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 'T' : tiles[y * W + x];
  const passable = i => !BLOCKING.has(tiles[i]);

  // flood-fill building footprints, then attach each door to the footprint it touches
  const regionOf = new Int16Array(W * H).fill(-1);
  const buildings = [];
  for (let i = 0; i < tiles.length; i++) {
    const ch = tiles[i];
    if (!BUILDING_KIND[ch] || regionOf[i] !== -1) continue;
    const b = { id: buildings.length, kind: BUILDING_KIND[ch], tiles: [], door: -1 };
    const stack = [i];
    regionOf[i] = b.id;
    while (stack.length) {
      const j = stack.pop();
      b.tiles.push(j);
      const x = j % W, y = (j / W) | 0;
      for (const [dx, dy] of NEIGHBORS.slice(0, 4)) {
        const k = (y + dy) * W + (x + dx);
        if (at(x + dx, y + dy) === ch && regionOf[k] === -1) { regionOf[k] = b.id; stack.push(k); }
      }
    }
    buildings.push(b);
  }
  for (let i = 0; i < tiles.length; i++) {
    const owner = DOOR_OF[tiles[i]];
    if (!owner) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of NEIGHBORS.slice(0, 4)) {
      if (at(x + dx, y + dy) !== owner) continue;
      buildings[regionOf[(y + dy) * W + (x + dx)]].door = i;
      break;
    }
  }

  const tilesOf = chars => [...tiles].map((c, i) => chars.includes(c) ? i : -1).filter(i => i >= 0);
  const fieldTiles = tilesOf('fg');
  const well = tilesOf('W')[0];

  // BFS distance fields, cached per target tile. 8-connected without corner cutting.
  const fields = new Map();
  function distanceField(target) {
    let d = fields.get(target);
    if (d) return d;
    d = new Int16Array(W * H).fill(-1);
    d[target] = 0;
    const q = [target];
    for (let h = 0; h < q.length; h++) {
      const j = q[h], x = j % W, y = (j / W) | 0;
      for (const [dx, dy] of NEIGHBORS) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || d[k] !== -1 || !passable(k)) continue;
        if (dx && dy && (!passable(y * W + nx) || !passable(ny * W + x))) continue;
        d[k] = d[j] + 1;
        q.push(k);
      }
    }
    fields.set(target, d);
    return d;
  }

  function nextStep(from, target) {
    if (from === target) return target;
    const d = distanceField(target);
    const x = from % W, y = (from / W) | 0;
    let best = from, bestD = d[from] === -1 ? Infinity : d[from];
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx, ny = y + dy, k = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || d[k] === -1) continue;
      if (dx && dy && (!passable(y * W + nx) || !passable(ny * W + x))) continue;
      if (d[k] < bestD) { bestD = d[k]; best = k; }
    }
    return best;
  }

  // passable tiles within radius r of a tile — used for loitering
  function near(center, r) {
    const cx = center % W, cy = (center / W) | 0, out = [];
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++)
        if (x > 0 && y > 0 && x < W && y < H && passable(y * W + x) && !DOOR_OF[at(x, y)]) out.push(y * W + x);
    return out;
  }

  return { W, H, tiles, at, passable, buildings, fieldTiles, well, nextStep, near };
}
