// Small-multiple line chart: share of villagers per claim over time, one chart per model.
// Solid = main belief, dashed = held latently, grey = undecided. One y-scale (0–100%).
const PAD = { l: 30, r: 8, t: 6, b: 16 };
const MIN_SPAN = 3 * 1440;

function geometry(canvas, history) {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const tMax = Math.max(MIN_SPAN, history.length ? history[history.length - 1].t : 0);
  return {
    W, H, tMax,
    x: t => PAD.l + (t / tMax) * (W - PAD.l - PAD.r),
    y: v => PAD.t + (1 - v) * (H - PAD.t - PAD.b),
  };
}

export function hoverIndex(canvas, history, clientX) {
  if (!history.length) return null;
  const r = canvas.getBoundingClientRect(), { x } = geometry(canvas, history);
  const mx = clientX - r.left;
  if (mx < PAD.l - 4) return null;
  let best = 0, bestD = Infinity;
  history.forEach((h, i) => { const d = Math.abs(x(h.t) - mx); if (d < bestD) { bestD = d; best = i; } });
  return best;
}

export function drawChart(canvas, { history, modelId, topic, roots, colors, marks, hover, css }) {
  const dpr = window.devicePixelRatio || 1;
  const geo = geometry(canvas, history), { W, H, x, y } = geo;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.font = '10px ui-monospace, monospace';
  g.lineJoin = g.lineCap = 'round';

  // recessive grid
  g.fillStyle = css.muted; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (const v of [0, 0.5, 1]) {
    g.strokeStyle = css.grid; g.lineWidth = 1;
    g.beginPath(); g.moveTo(PAD.l, Math.round(y(v)) + 0.5); g.lineTo(W - PAD.r, Math.round(y(v)) + 0.5); g.stroke();
    g.textBaseline = v === 0 ? 'bottom' : v === 1 ? 'top' : 'middle';
    g.fillText(`${v * 100}%`, PAD.l - 4, y(v));
  }
  const days = geo.tMax / 1440, every = Math.max(1, Math.ceil(days / 6));
  g.textAlign = 'center'; g.textBaseline = 'top';
  for (let d = 0; d <= days; d += every) g.fillText(`day ${d}`, x(d * 1440), H - PAD.b + 4);

  for (const m of marks) {
    g.strokeStyle = css.muted; g.setLineDash([1, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(Math.round(x(m.t)) + 0.5, PAD.t); g.lineTo(Math.round(x(m.t)) + 0.5, H - PAD.b); g.stroke();
  }
  g.setLineDash([]);
  if (!history.length) return;

  // topics and claims can be born mid-run: before they existed they count as 0%
  const at = h => h.snap[modelId][topic] || { dom: {}, lat: {}, undecided: 1 };
  const series = (get, color, width, dash) => {
    g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash);
    g.beginPath();
    history.forEach((h, i) => { const X = x(h.t), Y = y(get(at(h)) ?? 0); i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
    g.stroke();
  };
  series(s => s.undecided, css.undecided, 1, []);
  roots.forEach((r, i) => series(s => s.lat[r], colors[i], 1.5, [4, 3]));
  roots.forEach((r, i) => series(s => s.dom[r], colors[i], 2, []));
  g.setLineDash([]);

  if (hover !== null && history[hover]) {
    const h = history[hover], X = Math.round(x(h.t)) + 0.5;
    g.strokeStyle = css.text2; g.lineWidth = 1;
    g.beginPath(); g.moveTo(X, PAD.t); g.lineTo(X, H - PAD.b); g.stroke();
    roots.forEach((r, i) => {
      g.beginPath(); g.arc(x(h.t), y(at(h).dom[r] ?? 0), 4, 0, Math.PI * 2);
      g.fillStyle = colors[i]; g.fill(); g.strokeStyle = css.surface; g.lineWidth = 2; g.stroke();
    });
  }
}
