// Dibujo de mapas: estilos, papel, costas, símbolos, rótulos y generadores. Todo en lienzo y sin conexión
import { art, onArt } from './mapart.js';
export { onArt };

// ancho de cada dibujo y posición de su base
const WIDE = { montaña: [98, 22], pico: [112, 22], colina: [70, 14], pino: [28, 18], arbol: [34, 18], palmera: [46, 20], pantano: [48, 14], dunas: [70, 12], volcan: [96, 22], aldea: [78, 22], ciudad: [100, 24], castillo: [104, 26], monasterio: [86, 24], campamento: [80, 22], templo: [84, 24], torre: [66, 24] };
function picture(x, k, seed, st) {
  const a = WIDE[k] && art(k, seed, st);
  if (!a) return false;
  const [w, base] = WIDE[k], h = w * a.ratio;
  x.drawImage(a.canvas, -w / 2, base - h, w, h);
  return true;
}

export const STYLES = {
  cronica: { n: 'Crónica antigua', paper: '#e7d6ac', sea: '#dcc795', land: '#eddfba', ink: '#33251a', accent: '#8b2a1a', river: '#33251a', font: 'Sorts Mill Goudy', caps: true, frame: true },
  pergamino: { n: 'Pergamino', paper: '#efe2c0', sea: '#d3d0b4', land: '#f2e5c2', ink: '#4a3620', accent: '#7c2430', river: '#4f7488', font: 'Cormorant Garamond', tint: true, frame: true },
  color: { n: 'Color', paper: '#dfe0b4', sea: '#9fc6d4', land: '#dde0ae', ink: '#42432f', accent: '#8c2f2f', river: '#4f8ca8', font: 'Alegreya', tint: true },
  tinta: { n: 'Tinta para imprimir', paper: '#ffffff', sea: '#ffffff', land: '#ffffff', ink: '#111111', accent: '#111111', river: '#111111', font: 'EB Garamond' },
  archivo: { n: 'Archivo 1920', paper: '#d9c7a0', sea: '#a9a893', land: '#dccba4', ink: '#2b251d', accent: '#96201a', river: '#54646a', font: 'Special Elite', aged: true },
  plano: { n: 'Plano azul', paper: '#2c5a80', sea: '#2c5a80', land: '#e8eef0', ink: '#14293d', accent: '#a4342a', river: '#3d7ea6', font: 'Alegreya' },
  noche: { n: 'Noche', paper: '#1c2230', sea: '#141a27', land: '#2a3244', ink: '#d9cda9', accent: '#e0a04a', river: '#6fa3c4', font: 'Cormorant Garamond' },
};
export const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = t => t * t * (3 - 2 * t);
export function noise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * .5 + noise(x * 2.1, y * 2.1, s + 1) * .25 + noise(x * 4.3, y * 4.3, s + 2) * .14 + noise(x * 9, y * 9, s + 3) * .07 + noise(x * 19, y * 19, s + 4) * .04;
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- papel ----------
export function paper(w, h, st, color) {
  const c = canvas(w, h), x = c.getContext('2d'), r = rng(7);
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  if (st === STYLES.tinta) return c;
  for (let i = 0; i < 70; i++) {
    const cx = r() * w, cy = r() * h, R = 60 + r() * 260, g = x.createRadialGradient(cx, cy, 0, cx, cy, R);
    const tone = r() < .5 ? '90,60,20' : '255,248,220';
    g.addColorStop(0, `rgba(${tone},${.03 + r() * .06})`); g.addColorStop(1, `rgba(${tone},0)`);
    x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  for (let i = 0; i < w * h / 260; i++) { x.fillStyle = r() < .5 ? 'rgba(70,45,15,.09)' : 'rgba(255,250,230,.10)'; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r()); }
  if (st.aged) for (let i = 0; i < 4; i++) { x.strokeStyle = 'rgba(110,70,25,.16)'; x.lineWidth = 3 + r() * 6; x.beginPath(); x.arc(r() * w, r() * h, 50 + r() * 70, r() * 6, r() * 6 + 4); x.stroke(); }
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .38, w / 2, h / 2, Math.hypot(w, h) * .56);
  g.addColorStop(0, 'rgba(80,45,10,0)'); g.addColorStop(1, `rgba(80,45,10,${st.aged || st === STYLES.cronica ? .42 : .22})`);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  return c;
}

// ---------- tierra y costas ----------
function blob(x, px, py, r) {
  x.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2, bx = px + Math.cos(a) * r, by = py + Math.sin(a) * r;
    const k = .55 + .9 * fbm(bx / 70, by / 70, 11);
    x[i ? 'lineTo' : 'moveTo'](px + Math.cos(a) * r * k, py + Math.sin(a) * r * k);
  }
  x.fill();
}
export function walk(p, step, fn) {
  if (!p.length) return;
  fn(p[0][0], p[0][1]);
  let left = step;
  for (let i = 1; i < p.length; i++) {
    let [ax, ay] = p[i - 1]; const [bx, by] = p[i]; let d = Math.hypot(bx - ax, by - ay);
    while (d >= left) { const t = left / d; ax += (bx - ax) * t; ay += (by - ay) * t; fn(ax, ay); d -= left; left = step; }
    left -= d;
  }
}
// altura del mundo generado: continente hacia el centro, con islas
export function height(px, py, w, h, seed) {
  const nx = px / w * 2 - 1, ny = py / h * 2 - 1, warp = fbm(px / 260, py / 260, seed + 9) - .5;
  return fbm(px / 310 + warp, py / 310 - warp, seed) - Math.pow(Math.hypot(nx, ny) / 1.25, 3) * .55;
}
export function landMask(m) {
  const { w, h } = m, c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#000';
  if (m.base === 'land') x.fillRect(0, 0, w, h);
  if (m.gen) {
    const s = canvas(w / 2, h / 2), sx = s.getContext('2d'), d = sx.createImageData(s.width, s.height);
    for (let j = 0; j < s.height; j++) for (let i = 0; i < s.width; i++) {
      const v = height(i * 2, j * 2, w, h, m.gen.seed);
      d.data[(j * s.width + i) * 4 + 3] = Math.max(0, Math.min(255, (v - m.gen.level) * 9000 + 128));
    }
    sx.putImageData(d, 0, 0); x.drawImage(s, 0, 0, w, h);
  }
  for (const it of m.items) {
    if (it.t !== 'land' && it.t !== 'sea') continue;
    x.globalCompositeOperation = it.t === 'sea' ? 'destination-out' : 'source-over';
    walk(it.p, it.r * .35, (a, b) => blob(x, a, b, it.r));
  }
  // bordes netos: los medios tonos se acumulaban en manchas oscuras al trazar la costa
  const d = x.getImageData(0, 0, w, h);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] < 128 ? 0 : 255;
  x.putImageData(d, 0, 0);
  return c;
}
// contorno de la máscara (cuadrados en marcha) a un cuarto de resolución
function contour(m, mask) {
  const Q = 4, PAD = 14, gw = Math.ceil(m.w / Q), gh = Math.ceil(m.h / Q), s = canvas(gw, gh), sx = s.getContext('2d');
  sx.drawImage(mask, 0, 0, gw, gh);
  const a = sx.getImageData(0, 0, gw, gh).data, W = gw + PAD * 2 + 2, H = gh + PAD * 2 + 2, f = new Float32Array(W * H);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) f[j * W + i] = a[(Math.max(0, Math.min(gh - 1, j - 1 - PAD)) * gw + Math.max(0, Math.min(gw - 1, i - 1 - PAD))) * 4 + 3];
  const pts = new Map(), adj = new Map();
  const edge = (i, j, vert) => {
    const id = (j * W + i) * 2 + vert;
    if (!pts.has(id)) {
      const v0 = f[j * W + i], v1 = vert ? f[(j + 1) * W + i] : f[j * W + i + 1], k = (128 - v0) / (v1 - v0 || 1);
      pts.set(id, [(i - 1 - PAD + .5 + (vert ? 0 : k)) * Q, (j - 1 - PAD + .5 + (vert ? k : 0)) * Q]);
    }
    return id;
  };
  const link = (p, q) => { (adj.get(p) || adj.set(p, []).get(p)).push(q); (adj.get(q) || adj.set(q, []).get(q)).push(p); };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const n = (f[j * W + i] >= 128) | ((f[j * W + i + 1] >= 128) << 1) | ((f[(j + 1) * W + i + 1] >= 128) << 2) | ((f[(j + 1) * W + i] >= 128) << 3);
    if (n === 0 || n === 15) continue;
    const T = () => edge(i, j, 0), B = () => edge(i, j + 1, 0), L = () => edge(i, j, 1), R = () => edge(i + 1, j, 1);
    const seg = { 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[T, B]], 10: [[T, R], [B, L]], 11: [[R, B]], 12: [[R, L]], 13: [[T, R]], 14: [[L, T]] }[n];
    for (const [u, v] of seg) link(u(), v());
  }
  const path = new Path2D(), seen = new Set();
  // irregularidad fina para que de cerca la costa siga teniendo detalle
  const jig = ([x, y]) => [x + (noise(x / 9, y / 9, 5) - .5) * 5 + (noise(x / 3.5, y / 3.5, 8) - .5) * 1.8, y + (noise(x / 9, y / 9, 6) - .5) * 5 + (noise(x / 3.5, y / 3.5, 9) - .5) * 1.8];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let cur = start, prev = -1;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur); loop.push(pts.get(cur));
      const next = adj.get(cur).find(q => q !== prev && !seen.has(q)); prev = cur; cur = next;
    }
    if (loop.length < 4) continue;
    const fine = [];
    loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length]; fine.push(jig(p), jig([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])); });
    fine.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    path.closePath();
  }
  const land = (x, y) => f[(Math.max(0, Math.min(H - 1, Math.floor(y / Q) + 1 + PAD))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / Q) + 1 + PAD))] >= 128;
  return { path, land };
}
export function terrain(m, st) {
  const water = m.base !== 'land' || m.items.some(i => i.t === 'sea');
  const sea = paper(m.w, m.h, st, st.sea), ground = paper(m.w, m.h, st, st.land);
  if (!water) return { sea, ground, path: null, land: () => true };
  return { sea, ground, ...contour(m, landMask(m)) };
}
export function drawTerrain(x, m, st, t, detail) {
  if (!t.path) return void x.drawImage(t.ground, 0, 0);
  x.save();
  x.beginPath(); x.rect(0, 0, m.w, m.h); x.clip();
  x.drawImage(t.sea, 0, 0);
  x.lineJoin = x.lineCap = 'round';
  const bands = detail ? [[44, .14], [34, .2], [25, .27], [17, .36], [10, .5]] : [[34, .2], [22, .34], [11, .55]];
  const plain = x.createPattern(t.sea, 'no-repeat');
  for (const [d, a] of bands) {
    x.globalAlpha = a; x.strokeStyle = st.ink; x.lineWidth = d * 2; x.stroke(t.path);
    x.globalAlpha = 1; x.strokeStyle = plain; x.lineWidth = d * 2 - (detail ? 2.6 : 4.4); x.stroke(t.path);
  }
  x.strokeStyle = st.ink; x.lineWidth = 7; x.stroke(t.path);
  x.save(); x.clip(t.path, 'evenodd'); x.drawImage(t.ground, 0, 0);
  // sombra de la orilla hacia tierra adentro
  if (st !== STYLES.tinta) { x.strokeStyle = st.ink; for (const [w, a] of [[34, .05], [18, .07], [8, .09]]) { x.globalAlpha = a; x.lineWidth = w; x.stroke(t.path); } }
  x.restore(); x.restore();
}

// ---------- símbolos ----------
const P = (x, pts, close) => { x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (close) x.closePath(); };
const shape = (x, pts, fill) => { P(x, pts, true); x.fillStyle = fill; x.fill(); x.stroke(); };
const line = (x, ...pts) => { P(x, pts); x.stroke(); };
const box = (x, a, b, w, h, fill) => shape(x, [[a, b], [a + w, b], [a + w, b + h], [a, b + h]], fill);
const oval = (x, a, b, rx, ry, fill) => { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); if (fill) { x.fillStyle = fill; x.fill(); } x.stroke(); };
const path = (x, d, fill) => { const p = new Path2D(d); if (fill) { x.fillStyle = fill; x.fill(p); } x.stroke(p); };
// cada símbolo: (ctx, c) con c(color) = relleno según el estilo
const S = {
  montaña(x, c, r, gemela) {
    const h = 34 + r() * 22, w = 30 + r() * 13, px = r() * 14 - 7, twin = r() < .45;
    if (twin && !gemela) { const d = r() < .5 ? -1 : 1; x.save(); x.translate(d * w * .72, 4); x.scale(.62, .62); S.montaña(x, c, rng(Math.floor(r() * 900) * 2 + 1), true); x.restore(); }
    const ridge = [[px, -h], [px + 5, -h * .66], [px - 3, -h * .4], [px + 6, -h * .14], [px + 1, 18]];
    const left = [[-w, 18], [px - w * .62, -h * .14], [px - w * .45, -h * .42], [px - w * .24, -h * .5], [px, -h]];
    const right = [[px, -h], [px + w * .22, -h * .62], [px + w * .34, -h * .58], [px + w * .62, -h * .14], [w, 18]];
    x.beginPath(); [...left, ...right].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.fillStyle = c('#d8c7a2'); x.fill();
    // cara en sombra
    P(x, [...right, ...ridge.slice().reverse()], true); x.fillStyle = c('#ac9571'); x.fill();
    x.save(); x.lineWidth *= .5;
    for (let i = 1; i < 11; i++) { const t = i / 11, a = px + (w - px) * t * .92, b = -h + (h + 18) * t; line(x, [a, b], [a - (w * .42) * t - 3, b + 8 + r() * 7]); }
    x.globalAlpha = .65;
    for (let i = 1; i < 5; i++) { const t = i / 5, a = px - (px + w) * t * .8, b = -h + (h + 18) * t; line(x, [a, b + 3], [a + 3 + r() * 4, b + 10 + r() * 6]); }
    x.restore();
    P(x, left); x.stroke(); P(x, right); x.stroke(); x.save(); x.lineWidth *= .7; P(x, ridge); x.stroke(); x.restore();
    // estribaciones
    x.save(); x.lineWidth *= .6; path(x, `M${-w - 14} 22 q 9 -10 18 -1`); path(x, `M${w - 5} 21 q 9 -9 18 1`); x.restore();
  },
  sierra(x, c, r) { for (const [a, b, k] of [[-44, -4, .62], [42, -8, .66], [-18, -14, .85], [20, 2, .74], [-4, 6, 1]]) { x.save(); x.translate(a, b); x.scale(k, k); const s = Math.floor(r() * 900); if (!picture(x, 'montaña', s, c.st)) S.montaña(x, c, rng(s)); x.restore(); } },
  bosque(x, c, r) { for (const [a, b] of [[-20, -16], [0, -20], [20, -14], [-30, 0], [-9, -3], [12, -1], [31, 3], [-18, 14], [3, 16], [22, 17]]) { x.save(); x.translate(a + r() * 8 - 4, b + r() * 6 - 3); x.scale(.85, .85); const k = r() < .5 ? 'pino' : 'arbol', s = Math.floor(r() * 900); if (!picture(x, k, s, c.st)) S[k](x, c, rng(s)); x.restore(); } },
  molino(x, c) { shape(x, [[-10, 20], [-7, -8], [7, -8], [10, 20]], c('#e2d4b0')); shape(x, [[-10, -8], [0, -18], [10, -8]], c('#8d4b3f')); for (let i = 0; i < 4; i++) { x.save(); x.translate(0, -10); x.rotate(i * Math.PI / 2 + .5); line(x, [0, 0], [0, -26]); box(x, 1, -26, 7, 18, c.paper); x.restore(); } box(x, -3, 10, 6, 10, c.ink); },
  granja(x, c) { box(x, -24, -2, 30, 18, c('#e9d9b4')); shape(x, [[-28, -2], [-9, -17], [10, -2]], c('#a8624a')); box(x, 10, 4, 16, 12, c('#d8c49a')); shape(x, [[8, 4], [18, -5], [28, 4]], c('#8d6a48')); x.save(); x.lineWidth *= .6; for (let i = -26; i <= 26; i += 8) line(x, [i, 20], [i, 27]); line(x, [-28, 23], [28, 23]); x.restore(); },
  monasterio(x, c) { box(x, -28, -2, 56, 22, c('#ded2b4')); shape(x, [[-31, -2], [-14, -14], [3, -2]], c('#8d4b3f')); box(x, 8, -28, 14, 48, c('#e8ddc0')); shape(x, [[5, -28], [15, -46], [25, -28]], c('#8d4b3f')); line(x, [15, -56], [15, -46]); line(x, [10, -52], [20, -52]); for (const a of [-22, -12, -2]) path(x, `M${a} 14 V7 Q${a + 3} 2 ${a + 6} 7 V14 Z`, c.ink); },
  muralla(x, c) { oval(x, 0, 6, 46, 24, c('#d6c9a8')); for (let i = 0; i < 12; i++) { const a = i / 12 * 7; box(x, Math.cos(a) * 46 - 4, 6 + Math.sin(a) * 24 - 10, 8, 11, c('#e2d8c0')); } for (const [a, b] of [[-20, 4], [16, 8], [-2, 14]]) { x.save(); x.translate(a, b); x.scale(.55, .55); S.casa(x, c); x.restore(); } x.save(); x.translate(0, -8); x.scale(.7, .7); S.castillo(x, c); x.restore(); },
  mina(x, c) { path(x, 'M-34 18 Q -10 -30 34 18 Z', c('#c6b08a')); path(x, 'M-11 18 V-2 H11 V18 Z', c.ink); line(x, [-15, -3], [15, -3]); line(x, [-13, 18], [-13, -4]); line(x, [13, 18], [13, -4]); line(x, [14, -28], [34, -10]); path(x, 'M8 -22 q 10 -12 22 -10'); },
  campamento(x, c) { for (const [a, b, k] of [[-18, 6, 1], [16, 10, .85], [2, -10, .7]]) { x.save(); x.translate(a, b); x.scale(k, k); shape(x, [[-17, 12], [0, -16], [17, 12]], c('#d9c8a0')); shape(x, [[-5, 12], [0, -2], [5, 12]], c.ink); line(x, [0, -16], [0, -24]); shape(x, [[0, -24], [9, -21], [0, -18]], c.accent); x.restore(); } },
  menhir(x, c) { for (const [a, b, k] of [[-20, 4, .9], [0, -6, 1.2], [20, 6, .8], [-4, 14, .6]]) { x.save(); x.translate(a, b); x.scale(k, k); path(x, 'M-6 14 Q -9 -16 0 -18 Q 9 -15 6 14 Z', c('#c9c3b4')); x.restore(); } },
  palmera(x, c) { path(x, 'M2 20 Q -4 4 2 -12'); for (const d of ['M2 -12 Q -16 -24 -26 -8', 'M2 -12 Q -8 -30 -20 -26', 'M2 -12 Q 18 -28 28 -14', 'M2 -12 Q 12 -30 22 -26', 'M2 -12 Q 14 -12 20 2']) path(x, d); oval(x, -1, -9, 3, 3, c.ink); },
  pico(x, c, r) { const h = 52; P(x, [[-38, 18], [-20, -14], [-12, -18], [0, -h], [14, -22], [21, -24], [40, 18]], true); x.fillStyle = c('#cfc0a2'); x.fill(); x.stroke(); P(x, [[0, -h], [14, -22], [21, -24], [40, 18], [6, 18], [8, -10], [-2, -26]], true); x.fillStyle = c('#9d8a6c'); x.fill(); shape(x, [[-12, -31], [0, -h], [11, -28], [5, -31], [1, -23], [-4, -32]], c.paper); x.save(); x.lineWidth *= .5; for (let i = 1; i < 9; i++) { const t = i / 9; line(x, [t * 38, -h + 70 * t], [t * 14 - 4, -h + 70 * t + 10]); } x.restore(); },
  volcan(x, c) { shape(x, [[-40, 18], [-12, -30], [12, -30], [40, 18]], c('#b79b86')); line(x, [-4, -30], [-9, -8]); x.strokeStyle = c.accent; path(x, 'M0 -34 q -10 -10 2 -18 q 10 -8 0 -18'); x.strokeStyle = c.ink; },
  colina(x, c, r) { const w = 24 + r() * 10; path(x, `M${-w} 10 Q 0 ${-18 - r() * 10} ${w} 10`, c('#d5c79e')); x.lineWidth *= .6; line(x, [w * .3, -4], [w * .2, 6]); line(x, [w * .55, 0], [w * .45, 9]); },
  pino(x, c, r) { line(x, [0, 8], [0, 16]); shape(x, [[0, -22], [10, -4], [5, -5], [13, 9], [-13, 9], [-5, -5], [-10, -4]], c(r() < .5 ? '#8aa06f' : '#9db07e')); x.lineWidth *= .6; line(x, [1, -14], [6, 5]); },
  arbol(x, c, r) { line(x, [0, 4], [0, 16]); path(x, 'M-6 6 C -18 8 -19 -8 -9 -9 C -10 -20 8 -22 9 -11 C 20 -12 20 6 8 6 C 5 11 -3 11 -6 6 Z', c(r() < .5 ? '#97ab74' : '#aaba85')); x.lineWidth *= .6; path(x, 'M5 -6 q 6 4 0 9'); },
  pantano(x, c) { line(x, [-24, 8], [24, 8]); line(x, [-14, 8], [-14, -10]); line(x, [-14, 0], [-21, -7]); line(x, [-14, -2], [-8, -9]); line(x, [8, 8], [8, -16]); line(x, [8, -4], [17, -12]); line(x, [-6, 15], [14, 15]); },
  dunas(x, c, r) { path(x, `M-30 8 Q -10 ${-10 - r() * 6} 8 6 Q 16 -4 30 8`); x.fillStyle = c.ink; for (let i = 0; i < 5; i++) x.fillRect(r() * 44 - 22, r() * 8 + 8, 2.5, 2.5); },
  campo(x) { x.lineWidth *= .6; for (let i = -2; i <= 2; i++) line(x, [i * 9 - 8, 14], [i * 9 + 8, -12]); line(x, [-30, 14], [12, 14]); },
  olas(x) { path(x, 'M-30 -4 q 7 -9 15 0 t 15 0 t 15 0 t 15 0 M-18 10 q 7 -9 15 0 t 15 0 t 15 0'); },
  casa(x, c) { box(x, -12, -4, 24, 18, c('#e9d9b4')); shape(x, [[-16, -3], [0, -18], [16, -3]], c('#a8624a')); box(x, -3, 4, 7, 10, c.ink); },
  aldea(x, c) { for (const [a, b, k] of [[-18, 2, .8], [16, 4, .75], [0, -8, .95]]) { x.save(); x.translate(a, b); x.scale(k, k); S.casa(x, c); x.restore(); } },
  ciudad(x, c) { box(x, -34, 2, 68, 18, c('#d8ccb0')); for (let i = -34; i < 34; i += 12) box(x, i, -3, 6, 5, c('#d8ccb0')); for (const [a, k] of [[-18, 1], [2, 1.45], [20, .95]]) { box(x, a - 7, 2 - 22 * k, 14, 22 * k, c('#e9dcbc')); shape(x, [[a - 9, 2 - 22 * k], [a, -12 - 22 * k], [a + 9, 2 - 22 * k]], c('#a8624a')); } path(x, 'M-6 20 V12 Q0 5 6 12 V20', c.ink); },
  castillo(x, c) { box(x, -14, -14, 28, 34, c('#dcd3bf')); for (const a of [-30, 16]) { box(x, a, -22, 14, 42, c('#e6ddc8')); shape(x, [[a - 3, -22], [a + 7, -40], [a + 17, -22]], c('#8d4b3f')); } for (let i = -14; i < 14; i += 11) box(x, i, -19, 6, 5, c('#dcd3bf')); path(x, 'M-6 20 V9 Q0 0 6 9 V20', c.ink); line(x, [0, -19], [0, -36]); shape(x, [[0, -36], [14, -32], [0, -28]], c.accent); },
  torre(x, c) { shape(x, [[-11, 22], [-8, -16], [8, -16], [11, 22]], c('#d8d0c0')); box(x, -12, -24, 24, 8, c('#d8d0c0')); shape(x, [[-13, -24], [0, -44], [13, -24]], c('#8d4b3f')); box(x, -2.5, -8, 5, 9, c.ink); },
  templo(x, c) { shape(x, [[-30, -10], [0, -30], [30, -10]], c('#e9e2d0')); for (let i = -23; i <= 19; i += 14) box(x, i, -8, 6, 24, c('#f1ebdc')); line(x, [-32, 18], [32, 18]); line(x, [-36, 23], [36, 23]); },
  ruinas(x, c) { shape(x, [[-26, 18], [-26, -20], [-21, -14], [-17, -22], [-16, 18]], c('#cfc6b1')); shape(x, [[-4, 18], [-4, -2], [2, -8], [6, 0], [6, 18]], c('#cfc6b1')); shape(x, [[16, 18], [16, -14], [22, -10], [26, -16], [26, 18]], c('#cfc6b1')); line(x, [-32, 18], [34, 18]); oval(x, 8, 22, 5, 3, c('#cfc6b1')); },
  cueva(x, c) { path(x, 'M-30 18 Q -26 -22 0 -22 Q 26 -22 30 18 Z', c('#cdbb98')); path(x, 'M-11 18 Q -11 -6 1 -6 Q 12 -6 12 18 Z', c.ink); },
  puerto(x) { line(x, [0, -20], [0, 20]); path(x, 'M-20 4 Q -16 22 0 20 Q 16 22 20 4 M-10 -10 H10'); oval(x, 0, -25, 5, 5); },
  puente(x, c) { path(x, 'M-34 14 Q 0 -22 34 14 L 24 14 Q 0 -6 -24 14 Z', c('#d8d0c0')); line(x, [-38, 2], [-16, -8], [16, -8], [38, 2]); },
  barco(x, c) { path(x, 'M-30 6 H30 Q 22 22 0 22 Q -20 22 -30 6 Z', c('#b98e62')); line(x, [0, 6], [0, -34]); path(x, 'M2 -32 Q 28 -18 2 -2 Z', c.paper); path(x, 'M-2 -26 Q -22 -14 -2 -4 Z', c.paper); path(x, 'M-38 26 q 8 -6 16 0 t 16 0 t 16 0 t 16 0 t 16 0'); },
  serpiente(x, c) { path(x, 'M-44 14 Q -34 -22 -20 14 Z M-10 14 Q 2 -16 14 14 Z', c('#8fa07c')); path(x, 'M24 14 C 24 -30 40 -36 46 -22 L 54 -18 L 44 -14 C 36 -22 34 -8 36 14 Z', c('#8fa07c')); oval(x, 41, -23, 1.5, 1.5); path(x, 'M-52 18 q 8 -5 16 0 M-8 19 q 8 -5 16 0 M20 19 q 8 -5 16 0'); },
  rosa(x, c) {
    oval(x, 0, 0, 34, 34); oval(x, 0, 0, 29, 29);
    for (let i = 7; i >= 0; i--) { x.save(); x.rotate(i * Math.PI / 4); const L = i % 2 ? 34 : 56; shape(x, [[0, -L], [7, -8], [0, 0]], c.ink); shape(x, [[0, -L], [-7, -8], [0, 0]], c.paper); x.restore(); }
    x.fillStyle = c.ink; x.font = `700 18px "${c.font}"`; x.textAlign = 'center'; x.fillText('N', 0, -62);
  },
  // ciudad e investigación
  iglesia(x, c) { box(x, -18, -2, 30, 20, c('#dfd2b0')); shape(x, [[-22, -2], [-3, -16], [16, -2]], c('#8d4b3f')); box(x, 10, -20, 13, 38, c('#e6dabb')); shape(x, [[8, -20], [16.5, -42], [25, -20]], c('#8d4b3f')); line(x, [16.5, -52], [16.5, -42]); line(x, [12, -48], [21, -48]); },
  faro(x, c) { shape(x, [[-10, 20], [-6, -20], [6, -20], [10, 20]], c.paper); box(x, -8, -30, 16, 10, c('#e6c35a')); shape(x, [[-10, -30], [0, -40], [10, -30]], c.accent); line(x, [-30, -34], [-12, -26]); line(x, [30, -34], [12, -26]); line(x, [-8, -2], [8, -2]); },
  cementerio(x, c) { for (const [a, b] of [[-18, 4], [2, -4], [20, 8]]) { path(x, `M${a - 7} ${b + 14} V${b - 4} Q${a} ${b - 16} ${a + 7} ${b - 4} V${b + 14} Z`, c('#c9c3b4')); line(x, [a, b - 5], [a, b + 5]); line(x, [a - 3, b - 2], [a + 3, b - 2]); } },
  mansion(x, c) { box(x, -30, -6, 60, 24, c('#d9cba8')); shape(x, [[-34, -6], [-22, -22], [22, -22], [34, -6]], c('#5d5348')); shape(x, [[-10, -6], [0, -30], [10, -6]], c('#d9cba8')); for (const a of [-23, -13, 8, 18]) box(x, a, 0, 5, 9, c.ink); box(x, -4, 4, 8, 14, c.ink); },
  fabrica(x, c) { shape(x, [[-30, 18], [-30, -6], [-14, 4], [-14, -6], [2, 4], [2, -6], [18, 4], [18, 18]], c('#b9a88c')); box(x, 20, -28, 9, 46, c('#a8624a')); path(x, 'M24 -32 q -8 -8 2 -14 q 10 -4 4 -14'); },
  coche(x, c) { path(x, 'M-26 8 V-2 H-14 L-8 -14 H10 L16 -2 H28 V8 Z', c('#6d665c')); oval(x, -14, 10, 7, 7, c.paper); oval(x, 17, 10, 7, 7, c.paper); },
  pista(x, c) { x.strokeStyle = c.accent; x.lineWidth *= 2; oval(x, -5, -6, 15, 15); line(x, [6, 6], [22, 22]); x.strokeStyle = c.ink; },
  cruz(x, c) { x.strokeStyle = c.accent; x.lineWidth = 7; line(x, [-16, -16], [16, 16]); line(x, [16, -16], [-16, 16]); },
  mancha(x, c, r) { x.fillStyle = c.accent; x.globalAlpha = .75; for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * r() * 34; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(1, (34 - d) / (3 + r() * 5)), 0, 7); x.fill(); } x.globalAlpha = 1; },
  calavera(x, c) { path(x, 'M-16 6 C -24 -26 24 -26 16 6 L 9 9 V 18 H -9 V 9 Z', c.paper); oval(x, -7, -4, 4.5, 5, c.ink); oval(x, 7, -4, 4.5, 5, c.ink); line(x, [-3, 12], [-3, 18]); line(x, [3, 12], [3, 18]); },
  signo(x, c) { x.strokeStyle = c.accent; oval(x, 0, 0, 30, 30); path(x, 'M0 -30 L18 24 L-28 -9 L28 -9 L-18 24 Z M-13 2 Q0 -10 13 2 Q0 14 -13 2 Z'); oval(x, 0, 2, 3, 3, c.accent); x.strokeStyle = c.ink; },
  foto(x, c) { box(x, -20, -24, 40, 46, c.paper); box(x, -16, -20, 32, 30, c('#8d8578')); oval(x, 0, -9, 6, 7, c.ink); path(x, 'M-11 10 Q 0 -8 11 10', c.ink); oval(x, 0, -24, 3, 3, c.accent); },
  // mazmorra
  puerta(x, c) { box(x, -22, -7, 44, 14, c('#c08a54')); line(x, [0, -7], [0, 7]); box(x, -26, -10, 5, 20, c.ink); box(x, 21, -10, 5, 20, c.ink); },
  secreta(x, c) { box(x, -22, -8, 44, 16, c.paper); x.fillStyle = c.accent; x.font = `700 24px "${c.font}"`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('S', 0, 1); },
  escaleras(x, c) { box(x, -22, -22, 44, 44, c.paper); for (let i = 0; i < 7; i++) line(x, [-22 + i * 3, -18 + i * 6.5], [22 - i * 3, -18 + i * 6.5]); },
  trampa(x, c) { x.strokeStyle = c.accent; box(x, -18, -18, 36, 36, c.paper); line(x, [-18, -18], [18, 18]); line(x, [18, -18], [-18, 18]); x.strokeStyle = c.ink; },
  cofre(x, c) { box(x, -18, -6, 36, 20, c('#b57f47')); path(x, 'M-18 -6 Q 0 -22 18 -6 Z', c('#c99257')); box(x, -3, -9, 6, 9, c('#e6c35a')); },
  mesa(x, c) { box(x, -22, -14, 44, 28, c('#c79c6b')); for (const [a, b] of [[-17, -9], [13, -9], [-17, 5], [13, 5]]) box(x, a, b, 4, 4, c.ink); },
  silla(x, c) { box(x, -10, -8, 20, 20, c('#c79c6b')); box(x, -12, -13, 24, 6, c.ink); },
  cama(x, c) { box(x, -16, -24, 32, 48, c('#d9c9b0')); box(x, -12, -20, 24, 11, c.paper); line(x, [-16, -3], [16, -3]); },
  columna(x, c) { oval(x, 0, 0, 14, 14, c('#cfc8b8')); oval(x, 0, 0, 8, 8); },
  altar(x, c) { box(x, -24, -10, 48, 20, c('#cfc8b8')); for (const a of [-18, 18]) { oval(x, a, -15, 3, 5, c('#e6a03c')); } oval(x, 0, 0, 6, 6); },
  hoguera(x, c) { line(x, [-16, 16], [16, 8]); line(x, [-16, 8], [16, 16]); path(x, 'M0 10 C -16 4 -8 -10 -2 -20 C 0 -10 14 -8 10 2 C 8 8 4 10 0 10 Z', c('#e38b35')); },
  barril(x, c) { oval(x, 0, 0, 14, 14, c('#b57f47')); oval(x, 0, 0, 9, 9); line(x, [-13, -3], [13, -3]); line(x, [-13, 4], [13, 4]); },
  estatua(x, c) { box(x, -13, 8, 26, 12, c('#cfc8b8')); oval(x, 0, -14, 7, 7, c('#ddd6c6')); shape(x, [[-11, 8], [-6, -6], [6, -6], [11, 8]], c('#ddd6c6')); },
  pozo(x, c) { oval(x, 0, 0, 20, 20, c('#cfc8b8')); oval(x, 0, 0, 12, 12, c.ink); },
  // escenario
  mago(x, c) { oval(x, 0, 6, 17, 13, c.accent); box(x, -13, -12, 26, 5, c.ink); box(x, -8, -30, 16, 18, c.ink); },
  espectador(x, c) { path(x, 'M-17 16 Q -17 -2 0 -2 Q 17 -2 17 16 Z', c('#9aa6b5')); oval(x, 0, -11, 9, 9, c('#e2c4a0')); },
  altavoz(x, c) { box(x, -14, -20, 28, 40, c('#5d564c')); oval(x, 0, 6, 9, 9, c.paper); oval(x, 0, -11, 4, 4, c.paper); },
  micro(x, c) { oval(x, 0, -18, 8, 10, c('#b9b4aa')); line(x, [0, -8], [0, 18]); line(x, [-12, 20], [12, 20]); },
  foco(x, c) { shape(x, [[-10, -16], [10, -16], [17, 4], [-17, 4]], c('#6d665c')); oval(x, 0, 4, 17, 5, c('#f2d46b')); line(x, [-20, 12], [-26, 22]); line(x, [0, 13], [0, 24]); line(x, [20, 12], [26, 22]); },
  camara(x, c) { box(x, -18, -10, 28, 20, c('#6d665c')); shape(x, [[10, -5], [22, -12], [22, 12], [10, 5]], c('#b9b4aa')); },
};
// mazmorra y escenario, vistos desde arriba: vetas de la madera, herrajes, sillería y volumen
const vol = (x, c, r, light, base) => { if (!c.st.tint) return c.st.land; const g = x.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r * 1.25); g.addColorStop(0, light); g.addColorStop(1, base); return g; };
const fine = (x, fn, a = .55) => { x.save(); x.lineWidth *= .45; x.globalAlpha = a; fn(); x.restore(); };
const planks = (x, a, b, w, h, step) => fine(x, () => { for (let j = b + step; j < b + h - 2; j += step) line(x, [a + 1.5, j], [a + w - 1.5, j]); for (let j = b, n = 0; j < b + h - 2; j += step, n++) path(x, `M${a + w * (n % 2 ? .3 : .68)} ${j + 1} v${step - 2} M${a + 5} ${j + step / 2} q ${w * .12} -2.5 ${w * .24} 0`); });
const nail = (x, c, ...pts) => { x.fillStyle = c.ink; for (const [a, b] of pts) { x.beginPath(); x.arc(a, b, 1.5, 0, 7); x.fill(); } };
Object.assign(S, {
  puerta(x, c) { for (const a of [-29, 20]) { box(x, a, -11, 9, 22, vol(x, c, 12, '#d9d2c2', '#8f877a')); fine(x, () => line(x, [a, 0], [a + 9, 0])); } box(x, -20, -7, 40, 14, c('#b98150')); fine(x, () => { for (let i = -12; i < 20; i += 8) line(x, [i, -7], [i, 7]); }); box(x, -18, -4, 11, 2.5, c.ink); box(x, -18, 2, 11, 2.5, c.ink); oval(x, 12, 0, 2.6, 2.6, c('#e6c35a')); },
  secreta(x, c) { box(x, -24, -9, 48, 18, vol(x, c, 26, '#d5cdbd', '#948b7d')); fine(x, () => { line(x, [-24, 0], [24, 0]); for (const a of [-12, 6]) line(x, [a, -9], [a, 0]); for (const a of [-18, -2, 15]) line(x, [a, 0], [a, 9]); }, .7); x.fillStyle = c.accent; x.font = `700 22px "${c.font}"`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('S', 0, 1); },
  escaleras(x, c) { box(x, -24, -24, 48, 48, c.paper); for (let i = 0; i < 7; i++) { const w = 22 - i * 1.9, j = -23 + i * 6.6; x.fillStyle = c.ink; x.globalAlpha = .06 + i * .075; x.fillRect(-w, j, w * 2, 6.6); x.globalAlpha = 1; line(x, [-w, j], [w, j]); } box(x, -26, -26, 4, 52, c.ink); box(x, 22, -26, 4, 52, c.ink); },
  trampa(x, c) { box(x, -21, -21, 42, 42, c('#cdbb98')); x.fillStyle = c.ink; x.globalAlpha = .82; x.fillRect(-16, -16, 32, 32); x.globalAlpha = 1; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) shape(x, [[i * 10 - 3.5, j * 10 + 4], [i * 10, j * 10 - 5], [i * 10 + 3.5, j * 10 + 4]], c('#e2ded2')); x.strokeStyle = c.accent; P(x, [[-21, -21], [21, -21], [21, 21], [-21, 21]], true); x.stroke(); x.strokeStyle = c.ink; },
  cofre(x, c) { box(x, -22, -13, 44, 27, c('#a8713f')); box(x, -22, -13, 44, 12, c('#c08a54')); planks(x, -22, -1, 44, 15, 5); for (const a of [-15, 10]) { box(x, a, -13, 5, 27, c('#6f675c')); nail(x, c, [a + 2.5, -8], [a + 2.5, 9]); } box(x, -5, -4, 10, 10, c('#e6c35a')); oval(x, 0, 0, 1.6, 1.6, c.ink); line(x, [0, 1], [0, 4]); },
  mesa(x, c) { box(x, -27, -18, 54, 36, c('#b98552')); box(x, -23, -14, 46, 28, c('#cfa06c')); planks(x, -23, -14, 46, 28, 7); oval(x, -11, -4, 6, 6, c('#e9e2d0')); oval(x, -11, -4, 2.5, 2.5); box(x, 4, -8, 13, 10, c.paper); fine(x, () => { line(x, [6, -5], [15, -5]); line(x, [6, -2], [13, -2]); }); oval(x, 10, 8, 3, 3, c('#8c4a3a')); },
  silla(x, c) { for (const [a, b] of [[-13, -12], [9, -12], [-13, 10], [9, 10]]) box(x, a, b, 4, 4, c.ink); box(x, -12, -8, 24, 20, c('#c79c6b')); planks(x, -12, -8, 24, 20, 6.5); path(x, 'M-14 -9 Q 0 -19 14 -9 L 12 -6 Q 0 -13 -12 -6 Z', c('#8d5f38')); },
  cama(x, c) { box(x, -21, -29, 42, 58, c('#8d5f38')); box(x, -17, -25, 34, 50, c('#ded0b4')); for (const a of [-14, 2]) path(x, `M${a} -21 q 6 -3 12 0 q 2 5 0 10 q -6 3 -12 0 q -2 -5 0 -10 Z`, c.paper); path(x, 'M-17 -5 H17 V25 H-17 Z', c('#9c4a46')); path(x, 'M-17 -5 H17 V3 H-17 Z', c('#d8b9a0')); fine(x, () => path(x, 'M-8 6 Q -4 16 -9 25 M7 5 Q 3 14 9 25')); },
  columna(x, c) { box(x, -18, -18, 36, 36, c('#bdb5a5')); oval(x, 0, 0, 15, 15, vol(x, c, 15, '#f1ece0', '#9d9587')); fine(x, () => { oval(x, 0, 0, 10, 10); for (let i = 0; i < 8; i++) line(x, [Math.cos(i * .785) * 10, Math.sin(i * .785) * 10], [Math.cos(i * .785) * 15, Math.sin(i * .785) * 15]); }, .7); },
  altar(x, c) { box(x, -30, -15, 60, 30, c('#a9a193')); box(x, -26, -12, 52, 24, vol(x, c, 32, '#e9e3d5', '#aaa293')); box(x, -8, -12, 16, 24, c.accent); for (const a of [-19, 19]) { oval(x, a, 0, 4.5, 4.5, c('#e9e2d0')); oval(x, a, 0, 1.8, 1.8, c('#f2a93b')); } oval(x, 0, 0, 5, 5, c('#e6c35a')); },
  hoguera(x, c) { for (let i = 0; i < 9; i++) { const a = i * .698; oval(x, Math.cos(a) * 21, Math.sin(a) * 21, 5.5, 4.5, c('#a9a193')); } if (c.st.tint) { const g = x.createRadialGradient(0, 0, 2, 0, 0, 18); g.addColorStop(0, 'rgba(255,200,90,.9)'); g.addColorStop(1, 'rgba(255,150,40,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill(); } line(x, [-13, 12], [13, -4]); line(x, [-13, -4], [13, 12]); path(x, 'M0 9 C -13 5 -9 -8 -2 -18 C -1 -9 11 -10 9 0 C 9 7 5 9 0 9 Z', c('#e8802c')); path(x, 'M0 8 C -6 5 -3 -3 0 -7 C 1 -2 6 -1 4 4 Z', c('#f6d25a')); },
  barril(x, c) { oval(x, 0, 0, 17, 17, vol(x, c, 17, '#d09a62', '#7d4f2c')); x.save(); x.lineWidth = 3.4; oval(x, 0, 0, 13, 13); x.restore(); fine(x, () => { for (const a of [-8, -3, 3, 8]) line(x, [a, -Math.sqrt(169 - a * a)], [a, Math.sqrt(169 - a * a)]); }, .7); oval(x, 4, -4, 2, 2, c.ink); },
  estatua(x, c) { box(x, -18, -18, 36, 36, c('#a9a193')); box(x, -14, -14, 28, 28, c('#cfc8b8')); path(x, 'M-13 3 Q -12 -8 0 -7 Q 12 -8 13 3 Q 8 11 0 8 Q -8 11 -13 3 Z', vol(x, c, 14, '#f1ece0', '#a39b8c')); oval(x, 0, -1, 6.5, 6.5, vol(x, c, 7, '#f6f2e8', '#b1a999')); line(x, [13, 1], [17, -13]); },
  pozo(x, c) { oval(x, 0, 0, 24, 24, vol(x, c, 24, '#e2dccd', '#8f877a')); oval(x, 0, 0, 15, 15, c.ink); fine(x, () => { for (let i = 0; i < 10; i++) line(x, [Math.cos(i * .628) * 15, Math.sin(i * .628) * 15], [Math.cos(i * .628) * 24, Math.sin(i * .628) * 24]); }, .8); if (c.st.tint) oval(x, -2, 2, 8, 6, '#3f6f86'); box(x, -28, -3, 56, 5, c('#9c6b3f')); },
  mago(x, c) { oval(x, 0, 3, 24, 17, vol(x, c, 24, '#b3394b', '#5a1420')); path(x, 'M-6 17 L0 4 L6 17', c.paper); oval(x, 0, -3, 15, 15, c.ink); oval(x, 0, -3, 9.5, 9.5, c('#3c342c')); x.save(); x.strokeStyle = c.accent; x.lineWidth = 3; oval(x, 0, -3, 10, 10); x.restore(); line(x, [15, 10], [30, -8]); line(x, [27, -4.5], [30, -8]); },
  espectador(x, c) { path(x, 'M-19 4 Q -19 -8 0 -8 Q 19 -8 19 4 Q 19 13 0 13 Q -19 13 -19 4 Z', vol(x, c, 20, '#b7c3d3', '#66748a')); oval(x, 0, -1, 9, 9, vol(x, c, 9, '#f0d4b4', '#b88f6c')); path(x, 'M-9 -1 Q -9 -12 0 -11 Q 9 -12 9 -1 Q 4 -6 0 -5 Q -4 -6 -9 -1 Z', c('#5b4433')); box(x, -16, 15, 32, 6, c('#8d5f38')); },
  altavoz(x, c) { box(x, -19, -23, 38, 46, c('#4a443c')); box(x, -15, -19, 30, 38, c('#5d564c')); for (const [b, r] of [[7, 10.5], [-10, 5.5]]) { oval(x, 0, b, r, r, c('#8f887c')); oval(x, 0, b, r * .45, r * .45, c.ink); } nail(x, c, [-15, -19], [15, -19], [-15, 19], [15, 19]); },
  micro(x, c) { oval(x, 0, 12, 14, 9, c('#6d665c')); for (const a of [-1, 0, 1]) line(x, [0, 10], [a * 18, a ? 20 : 27]); box(x, -3, -12, 6, 24, c('#8f887c')); oval(x, 0, -16, 10, 11, vol(x, c, 11, '#efece4', '#77716a')); fine(x, () => { line(x, [-10, -16], [10, -16]); line(x, [-8, -22], [8, -22]); line(x, [-8, -10], [8, -10]); line(x, [0, -27], [0, -5]); }, .7); },
  foco(x, c) { if (c.st.tint) { const g = x.createLinearGradient(0, 0, 0, 40); g.addColorStop(0, 'rgba(255,220,110,.55)'); g.addColorStop(1, 'rgba(255,220,110,0)'); x.fillStyle = g; P(x, [[-13, 2], [13, 2], [30, 40], [-30, 40]], true); x.fill(); } line(x, [-19, -8], [-19, -22], [19, -22], [19, -8]); shape(x, [[-12, -19], [12, -19], [17, 2], [-17, 2]], vol(x, c, 18, '#9a9388', '#3d3831')); oval(x, 0, 2, 17, 5.5, c('#f6db72')); oval(x, -19, -8, 2.5, 2.5, c.ink); oval(x, 19, -8, 2.5, 2.5, c.ink); },
  camara(x, c) { for (const [a, b] of [[-24, 22], [20, 22], [-4, 28]]) line(x, [-5, 4], [a, b]); box(x, -21, -11, 29, 22, c('#4a443c')); shape(x, [[8, -6], [24, -13], [24, 13], [8, 6]], c('#8f887c')); oval(x, -12, -17, 7, 7, c('#6d665c')); oval(x, 2, -16, 6, 6, c('#6d665c')); oval(x, -12, -17, 2, 2, c.ink); oval(x, 2, -16, 2, 2, c.ink); oval(x, -15, -5, 2.5, 2.5, c.accent); },
});
const FURNITURE = new Set(['puerta', 'cofre', 'mesa', 'silla', 'cama', 'columna', 'altar', 'barril', 'estatua', 'pozo', 'mago', 'espectador', 'altavoz', 'micro', 'foco', 'camara']);
export const SIZES = { rosa: 1.3 };
export const PICK = {
  relieve: ['montaña', 'sierra', 'pico', 'colina', 'bosque', 'pino', 'arbol', 'palmera', 'pantano', 'dunas', 'campo', 'olas'],
  mundo: ['aldea', 'ciudad', 'muralla', 'granja', 'molino', 'monasterio', 'mina', 'campamento', 'menhir', 'castillo', 'torre', 'templo', 'ruinas', 'cueva', 'volcan', 'puente', 'puerto', 'barco', 'serpiente', 'rosa'],
  ciudad: ['casa', 'mansion', 'iglesia', 'fabrica', 'faro', 'puerto', 'puente', 'cementerio', 'arbol', 'coche', 'barco', 'rosa'],
  pistas: ['pista', 'cruz', 'mancha', 'calavera', 'signo', 'foto'],
  mazmorra: ['puerta', 'secreta', 'escaleras', 'trampa', 'cofre', 'mesa', 'silla', 'cama', 'columna', 'altar', 'estatua', 'hoguera', 'barril', 'pozo', 'calavera', 'signo'],
  escena: ['mago', 'espectador', 'silla', 'mesa', 'micro', 'altavoz', 'foco', 'camara', 'escaleras', 'cofre'],
};
export function symbol(x, k, px, py, s, seed, st, turn = 0) {
  if (!S[k]) return;
  const c = color => st.tint ? color : st.land;
  c.st = st; c.ink = st.ink; c.accent = st.accent; c.paper = st.tint ? '#f6edd4' : st.land; c.font = st.font;
  x.save(); x.translate(px, py); x.rotate(turn * Math.PI / 4); x.scale(s, s);
  x.strokeStyle = st.ink; x.lineWidth = 2.6; x.lineJoin = x.lineCap = 'round';
  // si el dibujo ilustrado aún se está preparando, se ve el trazo sencillo y luego se repinta
  // los muebles y las personas proyectan una sombra corta sobre el suelo
  if (FURNITURE.has(k)) { x.lineWidth = 1.9; x.shadowColor = 'rgba(30,18,8,.4)'; x.shadowBlur = 5; x.shadowOffsetX = 2.5; x.shadowOffsetY = 3.5; }
  if (!picture(x, k, seed, st)) S[k](x, c, rng(seed));
  x.restore();
}
const icons = {};
export function icon(k, st) {
  const ready = !WIDE[k] || art(k, 1, st);
  if (icons[k + st.n]) return icons[k + st.n];
  const url = (() => { const c = canvas(96, 96), x = c.getContext('2d'); x.fillStyle = st.land; x.fillRect(0, 0, 96, 96); symbol(x, k, 48, 52, k === 'rosa' ? .62 : ['serpiente', 'barco', 'ciudad', 'castillo', 'muralla', 'bosque', 'monasterio', 'granja', 'campamento'].includes(k) ? .85 : k === 'sierra' ? .55 : 1.15, 5, st); return c.toDataURL(); })();
  if (ready) icons[k + st.n] = url;
  return url;
}

// ---------- líneas y rótulos ----------
export function curve(p, k = 5) {
  if (p.length < 3) return p;
  const s = [p[0]];
  walk(p, 14, (a, b) => s.push([a, b])); s.push(p[p.length - 1]);
  for (let n = 0; n < k; n++) for (let i = 1; i < s.length - 1; i++) s[i] = [(s[i - 1][0] + s[i][0] * 2 + s[i + 1][0]) / 4, (s[i - 1][1] + s[i][1] * 2 + s[i + 1][1]) / 4];
  return s;
}
export const LINES = { rio: 'Río', camino: 'Camino', frontera: 'Frontera', calle: 'Calle', via: 'Vía de tren', hilo: 'Hilo rojo', telon: 'Telón', tinta: 'Trazo libre' };
export function drawLine(x, it, st, pass) {
  const p = curve(it.p);
  if (p.length < 2) return;
  x.save(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = st.ink;
  const stroke = (w, color, dash = []) => { x.lineWidth = w; x.strokeStyle = color; x.setLineDash(dash); P(x, p); x.stroke(); };
  if (it.k === 'rio') {
    // nace fino y se ensancha
    if (!st.tint) for (let i = 1; i < p.length; i++) { x.lineWidth = 1.5 + 6 * i / p.length; line(x, p[i - 1], p[i]); }
    else for (const [extra, color] of [[3, st.ink], [0, '#8db6c4']]) for (let i = 1; i < p.length; i++) { x.strokeStyle = color; x.lineWidth = 1.5 + 11 * i / p.length + extra; line(x, p[i - 1], p[i]); }
  } else if (it.k === 'camino') { x.globalAlpha = .75; stroke(3, st.ink, [9, 8]); }
  else if (it.k === 'frontera') { x.globalAlpha = .3; stroke(20, st.accent); x.globalAlpha = 1; stroke(3, st.accent, [18, 9, 3, 9]); }
  else if (it.k === 'calle') { const wide = it.w || 20; if (pass !== 'fondo') stroke(wide + 6, st.ink); if (pass !== 'borde') { stroke(wide, st.tint ? '#efe4c6' : st.land); if (wide > 24) stroke(1.5, st.ink, [10, 14]); } }
  else if (it.k === 'ria') { const wide = it.w || 80; stroke(wide + 9, st.ink); stroke(wide, st.sea); for (const [f, a] of [[.72, .4], [.45, .25]]) { x.globalAlpha = a; stroke(wide * f + 2, st.ink); stroke(wide * f, st.sea); } x.globalAlpha = 1; }
  else if (it.k === 'via') { x.lineCap = 'butt'; stroke(14, st.ink, [3, 11]); stroke(3, st.ink); }
  else if (it.k === 'hilo') { x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 6; x.shadowOffsetY = 5; x.lineWidth = 3.5; x.strokeStyle = st.accent; const a = it.p[0], b = it.p[it.p.length - 1]; line(x, a, b); for (const q of [a, b]) oval(x, q[0], q[1], 7, 7, st.accent); }
  else if (it.k === 'telon') { x.strokeStyle = st.accent; x.lineWidth = 9; let i = 0, last; walk(it.p, 16, (a, b) => { if (last) { x.beginPath(); x.moveTo(...last); x.quadraticCurveTo((a + last[0]) / 2 + (i % 2 ? 12 : -12), (b + last[1]) / 2 + (i % 2 ? 12 : -12), a, b); x.stroke(); } last = [a, b]; i++; }); }
  else stroke(4, st.ink);
  x.restore();
}
export const LABELS = { lugar: ['Lugar', 42], region: ['Región', 54], mar: ['Mar', 50], titulo: ['Título', 82] };
export function drawLabel(x, it, st, shrink = 1) {
  const k = it.k || 'lugar', size = LABELS[k][1] * (it.s || 1) * shrink, text = k !== 'lugar' || st.caps ? it.text.toLocaleUpperCase('es') : it.text;
  x.save();
  x.font = `${k === 'mar' || (k === 'lugar' && !st.caps) ? 'italic ' : ''}${k === 'lugar' || k === 'mar' ? 400 : 700} ${st.caps && k === 'lugar' ? size * .82 : size}px "${st.font}", Georgia, serif`;
  x.fillStyle = k === 'region' || (st.caps && k === 'lugar') ? st.accent : st.ink;
  x.strokeStyle = k === 'mar' ? st.sea : st.land; x.lineWidth = size / 6; x.lineJoin = 'round'; x.textBaseline = 'middle'; x.textAlign = 'center';
  const gap = k === 'lugar' ? size * .02 : size * .18, chars = [...text], widths = chars.map(ch => x.measureText(ch).width + gap), total = widths.reduce((a, b) => a + b, 0);
  let p = it.p.length > 1 ? curve(it.p, 12) : [[it.p[0][0] - total / 2, it.p[0][1]], [it.p[0][0] + total / 2, it.p[0][1]]];
  if (p[p.length - 1][0] < p[0][0]) p = [...p].reverse();
  const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const len = L[L.length - 1];
  const at = d => {
    let i = 1; while (i < p.length - 1 && L[i] < d) i++;
    const a = p[i - 1], b = p[i], t = (d - L[i - 1]) / (L[i] - L[i - 1] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
  };
  if (k === 'titulo' && st.frame && it.p.length < 2) {
    const [cx, cy] = it.p[0], hw = total / 2 + size * .55, hh = size * .68;
    x.save(); x.lineWidth = 3; x.strokeStyle = st.ink; x.fillStyle = st.land;
    for (const d of [-1, 1]) shape(x, [[cx + d * (hw - 14), cy - hh * .55], [cx + d * (hw + size * .7), cy - hh * .55], [cx + d * (hw + size * .42), cy + 4], [cx + d * (hw + size * .7), cy + hh * .9], [cx + d * (hw - 14), cy + hh * .9]], st.land);
    box(x, cx - hw, cy - hh, hw * 2, hh * 2, st.land); x.lineWidth = 1.2; x.strokeRect(cx - hw + 8, cy - hh + 8, hw * 2 - 16, hh * 2 - 16); x.restore();
  }
  // letras espaciadas para llenar el trazo, sin pasarse
  const spread = it.p.length > 1 && chars.length > 1 ? Math.max(0, Math.min((len - total) / (chars.length - 1), size * 1.4)) : 0;
  let d = (len - total - spread * (chars.length - 1)) / 2;
  chars.forEach((ch, i) => {
    const [a, b, ang] = at(d + widths[i] / 2);
    x.save(); x.translate(a, b); x.rotate(ang); x.strokeText(ch, 0, 0); x.fillText(ch, 0, 0); x.restore();
    d += widths[i] + spread;
  });
  x.restore();
  return { w: Math.max(total, len), h: size };
}
export function frame(x, w, h, st) {
  if (!st.frame) return;
  x.save(); x.strokeStyle = st.ink;
  for (const [d, lw] of [[16, 5], [27, 1.5]]) { x.lineWidth = lw; x.strokeRect(d, d, w - 2 * d, h - 2 * d); }
  for (const [a, b, i, j] of [[27, 27, 1, 1], [w - 27, 27, -1, 1], [27, h - 27, 1, -1], [w - 27, h - 27, -1, -1]]) {
    x.save(); x.translate(a, b); x.scale(i, j); x.lineWidth = 2;
    path(x, 'M0 46 C 6 22 22 6 46 0 M0 30 C 12 28 28 12 30 0 M10 10 q 16 -2 14 14 q -16 2 -14 -14'); x.restore();
  }
  x.restore();
}

export function scaleBar(x, m, st) {
  const km = +m.km;
  if (!km) return;
  const raw = km / 6, unit = 10 ** Math.floor(Math.log10(raw)), nice = [1, 2, 5, 10].map(n => n * unit).filter(n => n <= raw).pop(), len = nice / km * m.w;
  const a = 60, b = m.h - 62;
  x.save(); x.strokeStyle = x.fillStyle = st.ink; x.lineWidth = 2;
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? st.land : st.ink; x.fillRect(a + i * len / 4, b, len / 4, 10); x.strokeRect(a + i * len / 4, b, len / 4, 10); }
  x.fillStyle = st.ink; x.font = `600 24px "${st.font}", Georgia, serif`; x.textAlign = 'center'; x.fillText('0', a, b - 8); x.fillText(`${nice} km`, a + len, b - 8); x.restore();
}
const TOWNS = { aldea: 7, ciudad: 16, castillo: 6, torre: 3, muralla: 18, granja: 2, monasterio: 3, puerto: 6, templo: 3 };
// lo que solo se ve de cerca: casas, sembrados, árboles sueltos, hierba, rocas y olas
export function details(x, m, st, t, syms, rect) {
  const cell = 90, grid = new Map(), key = (a, b) => Math.floor(a / cell) + ',' + Math.floor(b / cell);
  for (const s of syms) (grid.get(key(s.x, s.y)) || grid.set(key(s.x, s.y), []).get(key(s.x, s.y))).push(s);
  const near = (a, b, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of grid.get(key(a + i * cell, b + j * cell)) || []) if (Math.hypot(s.x - a, s.y - b) < d) return true; return false; };
  const inside = (a, b, d) => a > rect[0] - d && b > rect[1] - d && a < rect[2] + d && b < rect[3] + d && a > 34 && b > 34 && a < m.w - 34 && b < m.h - 34;
  x.save(); x.strokeStyle = st.ink; x.lineCap = 'round';
  const G = 24;
  for (let j = Math.max(0, Math.floor(rect[1] / G)); j <= Math.min(m.h / G, rect[3] / G); j++) for (let i = Math.max(0, Math.floor(rect[0] / G)); i <= Math.min(m.w / G, rect[2] / G); i++) {
    const h = hash(i, j, 41), a = i * G + hash(i, j, 42) * G, b = j * G + hash(i, j, 43) * G;
    if (!inside(a, b, 30) || near(a, b, 34)) continue;
    x.lineWidth = 1; x.globalAlpha = .55;
    if (!t.land(a, b)) { if (h < .05) { x.beginPath(); x.moveTo(a - 7, b); x.quadraticCurveTo(a - 3.5, b - 4, a, b); x.quadraticCurveTo(a + 3.5, b - 4, a + 7, b); x.stroke(); } continue; }
    if (h < .16) { for (let k = -1; k <= 1; k++) { x.beginPath(); x.moveTo(a + k * 3, b); x.lineTo(a + k * 4.5, b - 5 + Math.abs(k)); x.stroke(); } }
    else if (h < .2) { x.globalAlpha = .9; symbol(x, hash(i, j, 44) < .5 ? 'arbol' : 'pino', a, b, .26, i * 31 + j, st); }
    else if (h < .23) { x.beginPath(); x.ellipse(a, b, 2.6, 1.6, 0, 0, 7); x.ellipse(a + 6, b + 2, 1.6, 1.1, 0, 0, 7); x.stroke(); }
  }
  x.globalAlpha = 1;
  for (const s of syms) {
    if (!inside(s.x, s.y, 130)) continue;
    const r = rng(s.seed + 17), n = TOWNS[s.k];
    if (n) {
      const reach = (s.k === 'muralla' || s.k === 'ciudad' ? 78 : 56) * s.s;
      // sembrados en damero alrededor
      x.lineWidth = .9;
      for (let k = 0; k < Math.ceil(n / 3) + 2; k++) {
        const ang = r() * 7, d = reach * (1.05 + r() * .5), a = s.x + Math.cos(ang) * d, b = s.y + Math.sin(ang) * d * .6 + 8;
        if (!t.land(a, b) || near(a, b, 26)) continue;
        x.save(); x.translate(a, b); x.rotate(r() * 1.2 - .6); const w = 20 + r() * 16, h = 13 + r() * 9; x.globalAlpha = .7; x.strokeRect(-w / 2, -h / 2, w, h);
        x.beginPath(); for (let q = -w / 2 + 4; q < w / 2; q += 4) { x.moveTo(q, -h / 2); x.lineTo(q, h / 2); } x.globalAlpha = .4; x.stroke(); x.restore();
      }
      const houses = [];
      for (let k = 0; k < n * 3 && houses.length < n; k++) {
        const ang = r() * 7, d = reach * (.55 + r() * .6), a = s.x + Math.cos(ang) * d, b = s.y + Math.sin(ang) * d * .62 + 6;
        if (t.land(a, b) && !(Math.abs(b - s.y - 46) < 16 && Math.abs(a - s.x) < 70) && houses.every(q => Math.hypot(q[0] - a, q[1] - b) > 11)) houses.push([a, b]);
      }
      for (const [a, b] of houses.sort((p, q) => p[1] - q[1])) symbol(x, 'casa', a, b, .24 + r() * .07, 1, st);
    } else if (s.k === 'pino' || s.k === 'arbol') {
      for (let k = 0; k < 3; k++) { const a = s.x + (r() - .5) * 40, b = s.y + (r() - .5) * 30 + 6; if (t.land(a, b)) symbol(x, s.k, a, b, .3 + r() * .12, Math.floor(r() * 999), st); }
    } else if (s.k === 'montaña' || s.k === 'pico' || s.k === 'sierra') {
      x.lineWidth = .9;
      for (let k = 0; k < 9; k++) { const a = s.x + (r() - .5) * 90 * s.s, b = s.y + 18 * s.s + r() * 18; if (!t.land(a, b)) continue; x.beginPath(); x.moveTo(a - 5, b + 2); x.lineTo(a - 1, b - 2 - r() * 3); x.lineTo(a + 4, b + 2); x.stroke(); }
    }
  }
  x.restore();
}

// ---------- generadores ----------
const PRE = ['Al', 'Bel', 'Cor', 'Dra', 'El', 'Far', 'Gal', 'Har', 'Is', 'Kar', 'Lor', 'Mor', 'Nar', 'Or', 'Pel', 'Quel', 'Ros', 'Sil', 'Tor', 'Val', 'Vel', 'Zar'];
const MID = ['a', 'ad', 'an', 'ar', 'e', 'en', 'i', 'il', 'o', 'or', 'u', ''];
const END = ['dor', 'mar', 'vell', 'thas', 'gard', 'mont', 'rion', 'vik', 'lun', 'dia', 'res', 'wen', 'burgo', 'nía'];
export function placeName(r) { const pick = a => a[Math.floor(r() * a.length)]; return pick(PRE) + pick(MID) + pick(END); }
// camino entre dos pueblos, sin cruzar el agua y rodeando las montañas
function route(from, to, w, h, cost) {
  const G = 28, W = Math.ceil(w / G), H = Math.ceil(h / G), id = p => Math.floor(p[1] / G) * W + Math.floor(p[0] / G);
  const goal = id(to), start = id(from), dist = new Map([[start, 0]]), back = new Map(), open = [[0, start]];
  while (open.length) {
    let best = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
    const [, cur] = open.splice(best, 1)[0];
    if (cur === goal) { const p = [to]; for (let c = back.get(cur); c !== undefined && c !== start; c = back.get(c)) p.unshift([(c % W) * G + G / 2, Math.floor(c / W) * G + G / 2]); p.unshift(from); return p; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = cur % W + di, j = Math.floor(cur / W) + dj;
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const n = j * W + i, c = cost(i * G + G / 2, j * G + G / 2);
      if (c === Infinity) continue;
      const d = dist.get(cur) + c * Math.hypot(di, dj);
      if (d < (dist.get(n) ?? Infinity)) { dist.set(n, d); back.set(n, cur); open.push([d + Math.hypot(i - goal % W, j - Math.floor(goal / W)), n]); }
    }
  }
  return null;
}
export function genWorld(m, seed, uid) {
  const r = rng(seed), { w, h } = m, gen = { seed: seed % 100000, level: .42 }, lines = [], lakes = [], syms = [], labels = [];
  const H = (a, b) => height(a, b, w, h, gen.seed);
  const levels = []; for (let b = 20; b < h; b += 30) for (let a = 20; a < w; a += 30) levels.push(H(a, b));
  levels.sort((a, b) => a - b); gen.level = +levels[Math.floor(levels.length * .52)].toFixed(4);
  const land = (a, b, d = 0) => H(a, b) > gen.level + d && lakes.every(l => Math.hypot(l[0] - a, l[1] - b) > l[2] * 1.5);
  const spots = [], free = (a, b, d) => spots.every(s => Math.hypot(s[0] - a, s[1] - b) > d);
  const reserve = (a, b, half) => { for (let q = -half; q <= half; q += 40) spots.push([a + q, b]); };
  const add = (k, a, b, s, g) => { syms.push({ id: uid(), t: 'sym', k, x: Math.round(a), y: Math.round(b), s: +s.toFixed(2), g, seed: Math.floor(r() * 1e6) }); spots.push([a, b]); };
  const title = placeName(r);
  reserve(w / 2, 112, 250);
  // lagos
  for (let n = 0; n < 800 && lakes.length < 1 + seed % 3; n++) { const a = 200 + r() * (w - 400), b = 240 + r() * (h - 440), R = 20 + r() * 20; if (H(a, b) > gen.level + .09 && lakes.every(l => Math.hypot(l[0] - a, l[1] - b) > 250)) { lakes.push([a, b, R]); reserve(a, b, 40); } }
  // cordilleras: cadenas de picos siguiendo una dirección
  const peaks = [], ranges = [];
  for (let n = 0; n < 1500 && ranges.length < 3; n++) {
    let a = 130 + r() * (w - 260), b = 220 + r() * (h - 360), ang = r() * 7;
    if (!land(a, b, .09) || ranges.some(q => Math.hypot(q[0][0] - a, q[0][1] - b) < 260)) continue;
    const chain = [];
    for (let i = 0; i < 11; i++) {
      for (let k = 0; k < 2; k++) { const px = a + (r() - .5) * 110, py = b + (r() - .5) * 80; if (land(px, py, .05) && free(px, py, 62)) { add(k === 0 && r() < .18 ? 'pico' : 'montaña', px, py, k ? .55 + r() * .25 : .8 + r() * .35, 'm'); chain.push([px, py]); } }
      ang += (r() - .5) * .8; a += Math.cos(ang) * 54; b += Math.sin(ang) * 54;
      if (!land(a, b, .04)) break;
    }
    if (chain.length > 5) { ranges.push(chain); peaks.push(...chain); }
  }
  for (const [a, b] of peaks.filter((_, i) => i % 3 === 0)) for (let k = 0; k < 1; k++) { const px = a + (r() - .5) * 170, py = b + (r() - .5) * 140; if (land(px, py, .03) && free(px, py, 55)) add('colina', px, py, .55 + r() * .3, 'h'); }
  // ríos y afluentes
  const flow = [];
  const trace = (a, b, join) => {
    let cx = a, cy = b + 24, ang = null; const p = [[cx, cy]];
    for (let i = 0; i < 100; i++) {
      let best = null;
      for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2; if (ang !== null && Math.cos(t - ang) < .1) continue; const nx = cx + Math.cos(t) * 40, ny = cy + Math.sin(t) * 40; if (p.slice(0, -3).some(q => Math.hypot(q[0] - nx, q[1] - ny) < 34)) continue; const v = H(nx, ny) + r() * .025; if (!best || v < best[0]) best = [v, t]; }
      if (!best) return null;
      ang = best[1] + Math.sin(i * .9) * .25; cx += Math.cos(ang) * 20; cy += Math.sin(ang) * 20; p.push([Math.round(cx), Math.round(cy)]);
      if (join) { const hit = flow.find(q => Math.hypot(q[0] - cx, q[1] - cy) < 34); if (hit && i > 5) { p.push(hit); return p; } }
      else if (!land(cx, cy)) return p.length > 10 ? p : null;
    }
    return null;
  };
  for (const [a, b] of [...peaks].sort(() => r() - .5)) { if (lines.length >= 5) break; if (flow.some(q => Math.hypot(q[0] - a, q[1] - b) < 120)) continue; const p = trace(a, b, false); if (p) { lines.push({ id: uid(), t: 'line', k: 'rio', p }); flow.push(...p.slice(0, -4)); } }
  for (const [a, b] of [...peaks].sort(() => r() - .5)) { if (lines.length >= 7) break; if (flow.some(q => Math.hypot(q[0] - a, q[1] - b) < 90)) continue; const p = trace(a, b, true); if (p) lines.push({ id: uid(), t: 'line', k: 'rio', p }); }
  spots.push(...flow);
  // pueblos
  const towns = [], kinds = ['muralla', 'castillo', 'ciudad', 'aldea', 'aldea', 'monasterio', 'torre', 'granja', 'ruinas', 'aldea', 'molino', 'mina', 'menhir'];
  for (let n = 0; n < 9000 && towns.length < 11; n++) {
    const a = 160 + r() * (w - 320), b = 210 + r() * (h - 340);
    if (!land(a, b, .02) || !free(a, b, 66) || !free(a, b + 48, 34) || towns.some(t => Math.hypot(t[0] - a, t[1] - b) < 160)) continue;
    const k = towns.length < 9 ? kinds[towns.length] : kinds[9 + Math.floor(r() * 4)];
    add(k, a, b, k === 'muralla' ? 1 : k === 'castillo' || k === 'ciudad' ? .95 : .78, 'c'); towns.push([a, b]);
    labels.push({ id: uid(), t: 'label', k: 'lugar', s: towns.length < 4 ? 1 : .78, text: (k === 'ruinas' ? 'Ruinas de ' : '') + placeName(r), p: [[Math.round(a), Math.round(b + 56)]] });
    reserve(a, b + 50, 75);
  }
  // caminos: cada pueblo se une al más cercano ya unido
  const linked = [0], cost = (a, b) => !land(a, b) ? Infinity : 1 + (peaks.some(p => Math.hypot(p[0] - a, p[1] - b) < 42) ? 6 : 0);
  const left = towns.map((_, i) => i).slice(1);
  while (left.length && towns.length) {
    let best = null;
    for (const i of left) for (const j of linked) { const d = Math.hypot(towns[i][0] - towns[j][0], towns[i][1] - towns[j][1]); if (!best || d < best[0]) best = [d, i, j]; }
    const [d, i, j] = best; left.splice(left.indexOf(i), 1); linked.push(i);
    if (d > 620) continue;
    const p = route(towns[j].map(Math.round), towns[i].map(Math.round), w, h, cost);
    if (p) { lines.push({ id: uid(), t: 'line', k: 'camino', p }); spots.push(...p); }
  }
  // bosques
  const woods = [];
  for (let n = 0; n < 26000 && syms.length < 480; n++) {
    const a = 50 + r() * (w - 100), b = 50 + r() * (h - 100), f = noise(a / 140, b / 140, gen.seed + 77);
    if (land(a, b, .012) && f > .6 && free(a, b, 31)) { const pine = noise(a / 380, b / 380, gen.seed + 5) > .5; add(pine ? 'pino' : 'arbol', a, b, .62 + r() * .28, 'f'); woods.push([a, b]); }
  }
  // nombres de cordilleras, bosques y mares
  const named = [];
  const region = (text, a, b, k, s) => { if (named.some(q => Math.hypot(q[0] - a, q[1] - b) < 260 || (Math.abs(q[0] - a) < 560 && Math.abs(q[1] - b) < 80)) || labels.some(l => Math.abs(l.p[0][0] - a) < 330 && Math.abs(l.p[0][1] - b) < 58) || b < 215) return false; named.push([a, b]); labels.push({ id: uid(), t: 'label', k, s, text, p: [[Math.round(Math.max(190, Math.min(w - 190, a))), Math.round(b)]] }); return true; };
  const mid = list => [list.reduce((s, q) => s + q[0], 0) / list.length, list.reduce((s, q) => s + q[1], 0) / list.length];
  ranges.slice(0, 2).forEach((c, i) => { const [a, b] = mid(c); region((i ? 'Sierra de ' : 'Montes ') + placeName(r), a, b - 62, 'region', .62); });
  const clusters = woods.map(q => [q, woods.filter(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 85)]).sort((a, b) => b[1].length - a[1].length);
  let forests = 0;
  for (const [, c] of clusters) { if (forests >= 2 || c.length < 12) break; const [a, b] = mid(c); if (region('Bosque de ' + placeName(r), a, b, 'region', .55)) forests++; }
  const open = (a, b) => [-200, -100, 0, 100, 200].every(d => H(a + d, b) < gen.level - .03 && H(a + d, b - 40) < gen.level && H(a + d, b + 40) < gen.level);
  const seas = [];
  for (let n = 0; n < 3000 && seas.length < 2; n++) { const a = 340 + r() * (w - 680), b = 240 + r() * (h - 320); if (open(a, b) && seas.every(q => Math.hypot(q[0] - a, q[1] - b) > 420) && region((seas.length ? 'Golfo de ' : 'Mar de ') + placeName(r), a, b, 'mar', 1)) { seas.push([a, b]); reserve(a, b, 200); } }
  for (let n = 0, c = 0; n < 4000 && c < 4; n++) { const a = 130 + r() * (w - 260), b = 260 + r() * (h - 400), k = ['rosa', 'barco', 'serpiente', 'barco'][c]; const clear = [0, 1, 2, 3, 4, 5, 6, 7].every(q => H(a + Math.cos(q * .785) * (c ? 55 : 90), b + Math.sin(q * .785) * (c ? 55 : 90)) < gen.level - .02); if (clear && a > 120 && H(a, b) < gen.level - .06 && free(a, b, c ? 120 : 140)) { add(k, a, b, c ? .9 : 1.25, 'd'); c++; } }
  labels.push({ id: uid(), t: 'label', k: 'titulo', text: title, p: [[w / 2, 112]] });
  const items = [...lakes.map(([a, b, R]) => ({ id: uid(), t: 'sea', p: [[Math.round(a), Math.round(b)], [Math.round(a + R), Math.round(b + R * .3)]], r: Math.round(R) })), ...lines, ...syms, ...labels];
  return { gen, items, pins: [], base: '', km: String(400 + (seed % 17) * 100) };
}
export function genDungeon(cols, rows, seed, uid) {
  const r = rng(seed), cells = {}, rooms = [], items = [], C = 50;
  const set = (a, b) => { if (a > 0 && b > 0 && a < cols - 1 && b < rows - 1) cells[a + ',' + b] ||= 1; };
  for (let n = 0; n < 400 && rooms.length < 9; n++) {
    const w = 3 + Math.floor(r() * 5), h = 3 + Math.floor(r() * 4), a = 1 + Math.floor(r() * (cols - w - 2)), b = 1 + Math.floor(r() * (rows - h - 2));
    if (rooms.some(o => a < o.a + o.w + 2 && a + w + 2 > o.a && b < o.b + o.h + 2 && b + h + 2 > o.b)) continue;
    rooms.push({ a, b, w, h, x: a + (w >> 1), y: b + (h >> 1) });
  }
  rooms.sort((p, q) => p.y - q.y || p.x - q.x);
  rooms.forEach(o => { for (let i = 0; i < o.w; i++) for (let j = 0; j < o.h; j++) set(o.a + i, o.b + j); });
  for (let i = 1; i < rooms.length; i++) {
    let { x, y } = rooms[i - 1]; const to = rooms[i];
    while (x !== to.x) { set(x, y); x += Math.sign(to.x - x); }
    while (y !== to.y) { set(x, y); y += Math.sign(to.y - y); }
  }
  const sym = (k, a, b) => items.push({ id: uid(), t: 'sym', k, x: a * C + 25, y: b * C + 25, s: 1.05, seed: n2() });
  const n2 = () => Math.floor(r() * 1e6);
  rooms.forEach((o, i) => {
    sym(i === 0 ? 'escaleras' : ['cofre', 'columna', 'mesa', 'altar', 'barril', 'trampa', 'pozo', 'estatua', 'hoguera'][Math.floor(r() * 9)], o.x, o.y);
    items.push({ id: uid(), t: 'label', k: 'lugar', s: .8, text: String(i + 1), p: [[o.a * C + 24, o.b * C + 26]] });
  });
  return { cells, items };
}

// Una ciudad con ría, calles algo torcidas, manzanas, edificios señalados en planta y vía de tren
export function genTown(m, seed, uid) {
  const r = rng(seed), { w, h } = m, items = [], old = m.style === 'archivo';
  const any = list => list.splice(Math.floor(r() * list.length), 1)[0];
  // todo el plano se deforma a la vez: ninguna calle queda a regla y nada se desencaja
  const p1 = r() * 7, p2 = r() * 7, tilt = (r() - .5) * .09;
  const warp = ([a, b]) => [Math.round(a + Math.sin(b / 235 + p1) * 30 - (b - h / 2) * tilt), Math.round(b + Math.sin(a / 205 + p2) * 26 + (a - w / 2) * tilt)];
  const span = (a, b, n = 16) => Array.from({ length: n + 1 }, (_, i) => warp([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]));
  const line = (k, p, wide) => items.push({ id: uid(), t: 'line', k, p, ...(wide ? { w: wide } : {}) });
  const label = (text, p, s, k = 'lugar') => items.push({ id: uid(), t: 'label', k, s, text, p });
  const sym = (k, a, b, s) => { const [x, y] = warp([a, b]); items.push({ id: uid(), t: 'sym', k, x, y, s: +s.toFixed(2), turn: 0, seed: Math.floor(r() * 1e6) }); };
  const shape = (pts, k) => {
    const q = pts.map(warp), x = Math.min(...q.map(v => v[0])), y = Math.min(...q.map(v => v[1]));
    items.push({ id: uid(), t: 'block', ...(k ? { k } : {}), x, y, w: Math.max(...q.map(v => v[0])) - x, h: Math.max(...q.map(v => v[1])) - y, pts: q.map(v => [v[0] - x, v[1] - y]) });
  };
  const spaced = (from, to, step) => { const n = Math.max(2, Math.round((to - from) / step)), d = (to - from) / n; return Array.from({ length: n + 1 }, (_, i) => from + i * d + (i && i < n ? r() * 56 - 28 : 0)); };
  const xs = spaced(85, w - 85, 190), ys = spaced(215, h - 125, 160);
  const river = 2 + Math.floor(r() * (ys.length - 4));
  const main = river + 1;

  line('ria', span([-60, (ys[river] + ys[river + 1]) / 2], [w + 60, (ys[river] + ys[river + 1]) / 2], 28), Math.round(ys[river + 1] - ys[river] - 62));
  const names = ['del Faro', 'de la Sal', 'del Olmo', 'de los Toneleros', 'Siete Campanas', 'del Reloj', 'de la Aduana', 'del Cuervo', 'del Ahogado', 'de las Lonjas', 'San Telmo', 'del Prado', 'Niebla'];
  ys.forEach((y, i) => line('calle', span([xs[0] - 36, y], [xs[xs.length - 1] + 36, y]), i === main ? 30 : 17));
  xs.forEach((x, i) => line('calle', span([x, ys[0] - 36], [x, ys[ys.length - 1] + 36]), i % 3 === 1 ? 22 : 15));

  const cells = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) if (j !== river) cells.push({ x: xs[i] + 17, y: ys[j] + 19, w: xs[i + 1] - xs[i] - 34, h: ys[j + 1] - ys[j] - 38 });

  // plantas de los edificios notables, en fracciones del solar
  const PLANS = {
    iglesia: [[.38, 0], [.62, 0], [.62, .25], [.86, .25], [.86, .5], [.62, .5], [.62, 1], [.38, 1], [.38, .5], [.14, .5], [.14, .25], [.38, .25]],
    mansion: [[0, .08], [.28, .08], [.28, .34], [.72, .34], [.72, .08], [1, .08], [1, .86], [.6, .86], [.6, 1], [.4, 1], [.4, .86], [0, .86]],
    fabrica: [[0, .2], [.2, .06], [.2, .2], [.4, .06], [.4, .2], [.6, .06], [.6, .2], [1, .2], [1, .8], [.7, .8], [.7, 1], [0, 1]],
    patio: [[0, 0], [1, 0], [1, 1], [.66, 1], [.66, .42], [.34, .42], [.34, 1], [0, 1]],
  };
  const places = old ? [['iglesia', 'Iglesia de San Telmo'], ['mansion', 'Mansión Aldana'], ['fabrica', 'Conservera'], ['cementerio', 'Cementerio viejo'], ['patio', 'Biblioteca'], ['mansion', 'Hotel Miramar'], ['patio', 'Sanatorio'], ['fabrica', 'Imprenta'], ['patio', 'Comisaría']]
    : [['iglesia', 'Catedral'], ['mansion', 'Casa del gremio'], ['fabrica', 'Molinos'], ['cementerio', 'Camposanto'], ['patio', 'Posada'], ['iglesia', 'Ermita']];
  const free = [...cells];
  for (const [kind, name] of places.slice(0, Math.min(places.length, Math.floor(cells.length / 3)))) {
    const c = any(free), pad = 6, inner = { x: c.x + pad, y: c.y + pad, w: c.w - 2 * pad, h: c.h - 30 };
    if (kind === 'cementerio') { for (let i = 0; i < 12; i++) sym('cruz', inner.x + 10 + (i % 4) * (inner.w - 20) / 3, inner.y + 8 + Math.floor(i / 4) * (inner.h - 14) / 2, .34); }
    else shape(PLANS[kind].map(([a, b]) => [inner.x + a * inner.w, inner.y + b * inner.h]), 'noble');
    label(name, [warp([c.x + c.w / 2, c.y + c.h - 7])], .48);
  }
  const park = any(free);
  if (park) {
    for (let i = 0; i < 26; i++) sym('arbol', park.x + 10 + r() * (park.w - 20), park.y + 6 + r() * (park.h - 34), .42 + r() * .14);
    label(old ? 'Parque Hundido' : 'Plaza del Mercado', [warp([park.x + park.w / 2, park.y + park.h - 7])], .48);
  }
  // el resto, casas apretadas con callejones
  const cut = (a, b, cw, ch, depth) => {
    if (depth && (cw > 62 || ch > 62)) {
      const wide = cw > ch, t = .36 + r() * .28, gap = depth > 2 ? 7 : 3;
      if (wide) { cut(a, b, cw * t - gap / 2, ch, depth - 1); cut(a + cw * t + gap / 2, b, cw * (1 - t) - gap / 2, ch, depth - 1); }
      else { cut(a, b, cw, ch * t - gap / 2, depth - 1); cut(a, b + ch * t + gap / 2, cw, ch * (1 - t) - gap / 2, depth - 1); }
    } else if (cw > 14 && ch > 14 && r() > .08) shape([[a, b], [a + cw, b], [a + cw, b + ch], [a, b + ch]]);
  };
  for (const c of free) cut(c.x, c.y, c.w, c.h, 4);
  // muelles sobre la ría
  for (let i = 0; i < 5; i++) { const x = xs[0] + 40 + r() * (xs[xs.length - 1] - xs[0] - 80), top = r() < .5, y = top ? ys[river] + 24 : ys[river + 1] - 24; if (xs.every(v => Math.abs(v - x) > 28)) shape([[x, y], [x + 12, y], [x + 12, y + (top ? 24 : -24)], [x, y + (top ? 24 : -24)]]); }
  sym('barco', xs[1] + (xs[2] - xs[1]) / 2, (ys[river] + ys[river + 1]) / 2, .7);

  xs.slice(1, -1).filter((_, i) => i % 2 === 0).forEach(x => { const n = any(names); if (n) label('Calle ' + n, span([x, ys[0] + 20], [x, ys[Math.max(1, river - 1)] + 60], 6), .36); });
  label((old ? 'Avenida ' : 'Calle ') + (any(names) || 'Mayor'), span([xs[1] + 20, ys[main]], [xs[xs.length - 2] - 20, ys[main]], 8), .42);
  label(old ? 'Ría de los Ahogados' : 'Río ' + placeName(r), span([w * .55, (ys[river] + ys[river + 1]) / 2 + 2], [w - 60, (ys[river] + ys[river + 1]) / 2 + 2], 6), .62, 'mar');
  if (old) line('via', span([-60, ys[ys.length - 1] + 68], [w + 60, ys[ys.length - 1] + 68]));
  label(old ? 'Puerto Umbrío' : placeName(r), [[w / 2, 108]], .9, 'titulo');
  if (old) label('Plano municipal · año 1924', [[w / 2, 164]], .6);
  sym('rosa', w - 104 - (w / 2) * 0, 118, .72);
  return { items };
}
