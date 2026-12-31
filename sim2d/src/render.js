// Pixel renderer. Everything is drawn at native resolution (8px tiles) and scaled up with
// nearest-neighbour by CSS, so edits to the map or sprites stay simple pixel pushing.
import { TILE } from './map.js';
import { makeRng } from './rng.js';

// Categorical slots for a topic's root claims (validated against the dark surface).
export const CLAIM_COLORS = ['#3987e5', '#d95926', '#199e70', '#b5579a', '#c99a1e', '#6a6fd1', '#2f9fb3', '#8a7a5a'];
export const UNDECIDED = '#8a8a86';

const ROOF = { house: '#9a4a32', manor: '#5d6070', chapel: '#c8c0a8', tavern: '#7a3a4a', smithy: '#4a4a4e' };
const WALL = { house: '#c8b08a', manor: '#9a9aa4', chapel: '#e6e0d0', tavern: '#b89a78', smithy: '#7a746a' };

export function buildBackground(map) {
  const c = document.createElement('canvas');
  c.width = map.W * TILE; c.height = map.H * TILE;
  const g = c.getContext('2d');
  const rng = makeRng(42);
  const px = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const speckle = (x0, y0, cols, n) => { for (let k = 0; k < n; k++) px(x0 + rng.int(TILE), y0 + rng.int(TILE), rng.pick(cols)); };

  const buildingAt = new Map();
  for (const b of map.buildings) {
    const xs = b.tiles.map(i => i % map.W), ys = b.tiles.map(i => (i / map.W) | 0);
    b.box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    for (const i of b.tiles) buildingAt.set(i, b);
    if (b.door >= 0) buildingAt.set(b.door, b);
  }

  for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
    const i = y * map.W + x, ch = map.tiles[i], X = x * TILE, Y = y * TILE;
    px(X, Y, '#4f7d3a', TILE, TILE);
    speckle(X, Y, ['#5d8f45', '#44702f'], 6);
    if (ch === '=') { px(X, Y, '#a8905c', TILE, TILE); speckle(X, Y, ['#97804f', '#b9a06a'], 8); }
    else if (ch === 'f' || ch === 'g') {
      px(X, Y, '#6e5230', TILE, TILE);
      const crop = ch === 'f' ? '#c9a94a' : '#7fa33e';
      for (let k = 1; k < TILE; k += 3) for (let j = 1; j < TILE; j++) if (rng.chance(0.8)) px(X + k, Y + j, crop);
    } else if (ch === 'w') {
      px(X, Y, '#2f5f9e', TILE, TILE); speckle(X, Y, ['#4a7fc0'], 3);
    } else if (ch === 'W') {
      px(X + 1, Y + 1, '#8a8a8a', 6, 6); px(X + 2, Y + 2, '#2f5f9e', 4, 4); px(X + 1, Y, '#5a3a1f', 1, 2); px(X + 6, Y, '#5a3a1f', 1, 2);
    } else if (ch === 'T') {
      px(X + 3, Y + 5, '#5a3a1f', 2, 3);
      px(X + 1, Y + 1, '#2f5a2a', 6, 5); px(X + 2, Y, '#2f5a2a', 4, 7);
      px(X + 2, Y + 1, '#3f7a36', 2, 2);
    }
    const b = buildingAt.get(i);
    if (!b) continue;
    const front = y === b.box.y1;
    if (front) {
      px(X, Y, WALL[b.kind], TILE, TILE);
      px(X, Y, ROOF[b.kind], TILE, 2);
      if (i !== b.door && (x + y) % 2 === 0) px(X + 2, Y + 3, '#2a2a3a', 3, 3);
    } else {
      px(X, Y, ROOF[b.kind], TILE, TILE);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      for (let k = 1; k < TILE; k += 3) g.fillRect(X, Y + k, TILE, 1);
      if (y === b.box.y0) px(X, Y, 'rgba(255,255,255,0.15)', TILE, 1);
    }
    if (i === b.door) { px(X + 2, Y + 2, WALL[b.kind], 4, 6); px(X + 3, Y + 3, '#4a2a14', 2, 5); }
  }
  for (const b of map.buildings) {
    const cx = ((b.box.x0 + b.box.x1 + 1) / 2) * TILE, top = b.box.y0 * TILE;
    if (b.kind === 'chapel') { px(cx - 1, top - 5, '#e8e0c8', 2, 7); px(cx - 3, top - 3, '#e8e0c8', 6, 2); }
    if (b.kind === 'smithy') { px(b.box.x1 * TILE + 2, top - 3, '#3a3a3a', 3, 5); }
    if (b.kind === 'tavern') { px(b.box.x0 * TILE - 3, (b.box.y1) * TILE + 1, '#5a3a1f', 1, 6); px(b.box.x0 * TILE - 5, b.box.y1 * TILE + 2, '#d8b040', 4, 3); }
  }
  return c;
}

function claimColor(sim, topic, rootId) {
  const idx = sim.baseClaims.roots(topic).findIndex(c => c.id === rootId);
  return idx >= 0 ? CLAIM_COLORS[idx % CLAIM_COLORS.length] : UNDECIDED;
}

export const spriteTop = (a, cy) => a.role === 'child' ? cy - 5 : cy - 7;

export function agentScreenPos(a, alpha) {
  const x = a.px + (a.x - a.px) * alpha, y = a.py + (a.y - a.py) * alpha;
  return { cx: Math.round(x * TILE + TILE / 2 + ((a.id % 3) - 1) * 2), cy: Math.round(y * TILE + TILE / 2) };
}

export function drawFrame(g, bg, sim, lens, alpha) {
  const px = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  g.drawImage(bg, 0, 0);
  const model = sim.models[lens.model];

  // occupants of buildings: one pixel each above the door, coloured by their belief
  const occupants = new Map();
  for (const a of sim.agents) if (a.inside && !a.gone) {
    const list = occupants.get(a.inside) || [];
    list.push(a); occupants.set(a.inside, list);
  }
  for (const [b, list] of occupants) {
    // a row of pixels drawn along the roof ridge, 2px apart
    const perRow = (b.box.x1 - b.box.x0 + 1) * 4 - 1;
    list.forEach((a, k) => {
      const v = model.inst.view(a.id, lens.topic);
      const col = v.dominant ? claimColor(sim, lens.topic, v.dominant) : UNDECIDED;
      const row = Math.floor(k / perRow), n = k % perRow;
      const mark = a.id === lens.selected ? '#ffe066' : lens.pinned.has(a.id) ? '#ffffff' : col;
      px(b.box.x0 * TILE + 1 + n * 2, b.box.y0 * TILE + 2 + row * 3, mark, 1, 2);
    });
  }

  // creatures (world version): a body by kind, a red mark when angry
  for (const c of sim.creatures || []) {
    if (c.dead || c.state === 'hidden') continue;   // lying low in the thicket, past finding (world.js): not seen either
    const x = (c.px + (c.x - c.px) * alpha) * TILE + TILE / 2, y = (c.py + (c.y - c.py) * alpha) * TILE + TILE / 2;
    px(x - 3, y + 2, 'rgba(0,0,0,0.25)', 7, 1);
    px(x - 3, y - 1, '#4a3424', 6, 3); px(x + 3, y, '#5e4430', 1, 2); px(x - 2, y + 2, '#2e2016', 1, 1); px(x + 1, y + 2, '#2e2016', 1, 1);
    if (c.state === 'angry') px(x, y - 4, '#e03030', 2, 2);
  }
  // bodies (world.js, 14 Dec): the dead lying where they fell, until buried, hidden, eaten or rotted away; their clothes fade and
  // darken as they rot (the colour goes brown toward bones). Inside a building or hidden: not drawn
  for (const b of sim.bodies || []) {
    if (b.inside || b.hidden) continue;
    const f = Math.min(1, (sim.t - b.at) / 1440), x = b.x * TILE + TILE / 2, y = b.y * TILE + TILE / 2;
    const fade = (hex, to) => { const n = parseInt((hex || '#777777').slice(1), 16), t = parseInt(to.slice(1), 16), m = (a, b) => Math.round(a + (b - a) * f);
      return `rgb(${m(n >> 16, t >> 16)},${m((n >> 8) & 255, (t >> 8) & 255)},${m(n & 255, t & 255)})`; };
    px(x - 4, y + 2, 'rgba(0,0,0,0.3)', 9, 1);
    px(x - 4, y, fade(b.skin, '#d8d0b8'), 2, 2);          // head
    px(x - 2, y, fade(b.shirt, '#5a4a32'), 4, 2);         // body
    px(x + 2, y, fade('#3a2a20', '#d8d0b8'), 2, 1);       // legs
    if (f > 0.25 && f < 0.6) px(x, y - 2, '#4a5a2a', 1, 1);   // flies
  }
  const outdoor = sim.agents.filter(a => !a.inside && !a.gone).sort((a, b) => a.y - b.y);
  for (const a of outdoor) {
    const { cx, cy } = agentScreenPos(a, alpha);
    // (24 Oct, "scale animations") legs move two steps a tile walked on screen, as the player's (main.js moveYou), so the walk keeps
    // pace with how fast they go at any clock speed and stops when they stop; a jump of over a tile (fast clock, coming out of a
    // door) isn't walked. Drawing only: the sim's walkPhase is untouched
    const moved = a.drawnAt ? Math.hypot(cx - a.drawnAt[0], cy - a.drawnAt[1]) / TILE : 0;
    a.drawnAt = [cx, cy]; if (moved < 1) a.legs = (a.legs || 0) + moved * 2;
    const step = a.busy ? 0 : Math.floor(a.legs || 0) % 2;
    px(cx - 3, cy + 4, 'rgba(0,0,0,0.25)', 6, 1);
    px(cx - 2, cy + 1, '#3a2a20', 1, 3 - step);
    px(cx + 1, cy + 1, '#3a2a20', 1, 2 + step);
    const top = spriteTop(a, cy);
    const small = a.role === 'child';
    px(cx - 2, top + 4, a.shirt, 4, small ? 2 : 4);
    px(cx - 2, top, a.skin, 4, 4);
    px(cx - 2, top, a.hair, 4, 1);
    px(cx - 1, top + 2, '#222', 1, 1); px(cx + 1, top + 2, '#222', 1, 1);
    if (a.role === 'priest') px(cx - 2, top + 4, '#222', 4, 4), px(cx - 1, top + 4, '#eee', 2, 1);

    const v = model.inst.view(a.id, lens.topic);
    if (v.dominant) {
      const col = claimColor(sim, lens.topic, v.dominant);
      const size = v.conviction > 0.5 ? 3 : 2;
      px(cx - 1, top - 2 - size, col, size, size);
      const latent = v.held.find(h => h.root !== v.dominant && h.w >= 0.1);
      if (latent) px(cx + 3, top - 3, claimColor(sim, lens.topic, latent.root), 1, 1);
    }
    if (a.fight) px(cx - 4, top - 4, '#e03030', 2, 2);   // fighting (world version)
    if (sim.population?.sick[a.id]) px(cx + 3, top + 1, '#8fbf4f', 2, 2);   // sick
    if (a.busy) { px(cx + 3, top - 6, '#fff', 4, 3); px(cx + 3, top - 3, '#fff', 1, 1); px(cx + 4, top - 5, '#555', 2, 1); }
    if (a.id === lens.selected || lens.pinned.has(a.id)) {
      g.strokeStyle = a.id === lens.selected ? '#ffe066' : '#ffffff'; g.lineWidth = 1;
      g.strokeRect(cx - 3.5, top - 1.5, 8, cy - top + 7);
    }
  }

  // day/night
  const { hour, minute } = sim.clock;
  const h = hour + minute / 60;
  const dark = h < 5 || h >= 21 ? 0.5 : h < 7 ? 0.5 * (7 - h) / 2 : h >= 19 ? 0.5 * (h - 19) / 2 : 0;
  if (dark > 0) { g.fillStyle = `rgba(10,14,40,${dark})`; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
  if (lens.focus) drawFocus(g, sim, lens, alpha);
}

// Following one claim: dim the village, then ring everyone who holds it (solid) or quietly doubts it (corners only).
function drawFocus(g, sim, lens, alpha) {
  const model = sim.models[lens.model], topic = sim.baseClaims.get(lens.focus)?.topic;
  if (!topic) return;
  const col = claimColor(sim, topic, lens.focus);
  const stance = a => {
    const v = model.inst.view(a.id, topic);
    return v.dominant === lens.focus ? 2 : v.held.some(h => h.root === lens.focus && h.w >= 0.1) ? 1 : 0;
  };
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  const inside = new Map();
  for (const a of sim.agents) {
    if (a.gone) continue;   // dead, driven out, left (world version)
    const s = stance(a);
    if (!s) continue;
    if (a.inside) { inside.set(a.inside, (inside.get(a.inside) || []).concat(s)); continue; }
    const { cx, cy } = agentScreenPos(a, alpha), top = spriteTop(a, cy);
    const x = cx - 4.5, y = top - 2.5, w = 10, h = cy - top + 9;
    g.strokeStyle = col; g.lineWidth = 1;
    if (s === 2) g.strokeRect(x, y, w, h);
    else for (const [dx, dy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      g.beginPath(); g.moveTo(x + dx, y + dy + (dy ? -3 : 3)); g.lineTo(x + dx, y + dy); g.lineTo(x + dx + (dx ? -3 : 3), y + dy); g.stroke();
    }
  }
  // people indoors: a bright pixel per holder along the roof, dimmer for doubters
  for (const [b, list] of inside) list.forEach((s, k) => {
    g.fillStyle = s === 2 ? col : 'rgba(255,255,255,0.55)';
    g.fillRect(b.box.x0 * TILE + 1 + k * 2, b.box.y0 * TILE + 2, 1, 3);
  });
}

// hit test in native pixel space
export function pick(sim, mx, my, alpha) {
  let best = null, bestD = 7;
  for (const a of sim.agents) {
    if (a.gone) continue;   // dead, driven out, left (world version)
    if (a.inside) continue;
    const { cx, cy } = agentScreenPos(a, alpha);
    const d = Math.hypot(mx - cx, my - (cy - 2));
    if (d < bestD) { bestD = d; best = a; }
  }
  if (best) return { agent: best };
  const tx = Math.floor(mx / TILE), ty = Math.floor(my / TILE), i = ty * sim.map.W + tx;
  const b = sim.map.buildings.find(b => b.door === i || b.tiles.includes(i));
  return b ? { building: b } : null;
}

// Names are drawn on the full-resolution canvas after the pixel frame is scaled up, so text stays crisp.
// `scale` = display pixels per native pixel (already multiplied by devicePixelRatio).
// A household picked by clicking its house (the user, 17 Oct): the house outlined, and a ring round each of them who is
// out and about, with their names; those indoors elsewhere are named where they are by the lab's note
export function drawHousehold(g, sim, house, alpha, scale) {
  if (!house) return;
  const W = sim.map.W, xs = house.tiles.map(i => i % W), ys = house.tiles.map(i => (i / W) | 0);
  g.strokeStyle = '#7fd4ff'; g.lineWidth = Math.max(2, scale * 0.6);
  g.strokeRect(Math.min(...xs) * TILE * scale, Math.min(...ys) * TILE * scale, (Math.max(...xs) - Math.min(...xs) + 1) * TILE * scale, (Math.max(...ys) - Math.min(...ys) + 1) * TILE * scale);
  for (const a of sim.agents) {
    if (a.gone || a.home !== house || a.inside) continue;
    const { cx, cy } = agentScreenPos(a, alpha);
    g.beginPath(); g.arc(cx * scale, (cy - 3) * scale, 7 * scale, 0, Math.PI * 2); g.stroke();
  }
}
// Building labels (the user, 17 Oct): a house by the family who live there, the rest by what they are
export function drawBuildings(g, sim, scale) {
  const dpr = window.devicePixelRatio || 1, size = Math.round(Math.max(9, Math.min(13, scale / dpr * 3)) * dpr);
  g.font = `italic 600 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = Math.max(2, size / 4); g.strokeStyle = 'rgba(0,0,0,0.8)'; g.fillStyle = 'rgba(255,236,190,0.92)';
  const W = sim.map.W, KIND = { manor: 'Hall', chapel: 'Chapel', tavern: 'Alehouse', smithy: 'Smithy' };
  for (const b of sim.map.buildings) {
    const fam = b.kind === 'house' ? sim.agents.find(a => a.home === b && !a.gone && a.role !== 'stranger')?.family : null;
    const label = b.kind === 'house' ? (fam ? `${fam} house` : 'Empty house') : KIND[b.kind] || b.kind;
    const xs = b.tiles.map(i => i % W), ys = b.tiles.map(i => (i / W) | 0);
    const x = (Math.min(...xs) + Math.max(...xs) + 1) / 2 * TILE * scale, y = (Math.min(...ys) + 0.5) * TILE * scale;
    g.strokeText(label, x, y); g.fillText(label, x, y);
  }
}
export function drawNames(g, sim, lens, alpha, scale, only = null, tagOf = null) {   // only: who may be named (play mode: those near you); tagOf: a => their tag (status.js) or null
  const size = Math.round(Math.max(10, Math.min(14, scale / (window.devicePixelRatio || 1) * 3.4)) * (window.devicePixelRatio || 1));
  g.font = `600 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.lineJoin = 'round'; g.lineWidth = Math.max(2, size / 4);
  g.strokeStyle = 'rgba(0,0,0,0.85)';
  // selected first, then pinned, then everyone else; a name that would overlap one already drawn is skipped
  // (12 Nov) then those with a tag, before the plain names: in a crowd the tagged are the ones named
  const tags = new Map(); if (tagOf) for (const a of sim.agents) if (!a.inside && !a.gone) { const t = tagOf(a); if (t) tags.set(a.id, t); }
  const rank = a => a.id === lens.selected ? 0 : lens.pinned.has(a.id) ? 1 : tags.has(a.id) ? 2 : 3;
  const outdoor = sim.agents.filter(a => !a.inside && !a.gone && (!only || only(a))).sort((a, b) => rank(a) - rank(b));
  const drawn = [], pad = size * 0.15;
  for (const a of outdoor) {
    const { cx, cy } = agentScreenPos(a, alpha);
    const x = cx * scale, y = (spriteTop(a, cy) - 6) * scale;
    const name = a.name.split(' ')[0];
    const tag = tags.get(a.id), tagText = tag ? `[${tag.text}]` : '';
    const w = Math.max(g.measureText(name).width, tag ? g.measureText(tagText).width : 0);
    const box = { l: x - w / 2 - pad, r: x + w / 2 + pad, t: y - size * (tag ? 2 : 1) - pad, b: y + pad };
    if (rank(a) >= 2 && drawn.some(d => box.l < d.r && box.r > d.l && box.t < d.b && box.b > d.t)) continue;
    drawn.push(box);
    g.fillStyle = a.id === lens.selected ? '#ffe066' : lens.pinned.has(a.id) ? '#ffffff' : 'rgba(255,255,255,0.78)';
    g.strokeText(name, x, y);
    g.fillText(name, x, y);
    if (tag) { g.fillStyle = tag.color; g.strokeText(tagText, x, y - size); g.fillText(tagText, x, y - size); }   // the tag, a line above the name
  }
}
