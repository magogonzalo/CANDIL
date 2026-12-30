// Editor de mapas: mundos, ciudades, mazmorras, investigación y escenario. Zoom con dos dedos, deshacer y vista para jugadores
import { save, nameFor } from './io.js';
import * as D from './mapdraw.js';
import { open3d, is3dFlat } from './map3d.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const C = 50; // lado de una casilla (1,5 m)
// kilómetros al día
const WAYS = { 'A pie': 25, 'A caballo': 50, 'En carro': 35, 'En barco a vela': 150, 'En coche': 600, 'En tren': 900, 'En avión': 8000 };
const PRESETS = {
  cronica: ['Mundo de fantasía', 'Crónica antigua a tinta, como en las grandes sagas', 'mundo', 'cronica'],
  mundo: ['Mundo o región', 'Países, islas y ciudades en color', 'mundo', 'color'],
  mazmorra: ['Mazmorra de rol', 'Cuadrícula, puertas, fichas y niebla', 'mazmorra', 'pergamino'],
  archivo: ['Investigación años 20', 'Calles, pistas e hilo rojo', 'ciudad', 'archivo'],
  ciudad: ['Ciudad o pueblo', 'Calles, manzanas y edificios', 'ciudad', 'pergamino'],
  escena: ['Plano de escenario', 'Objetos, público y ángulos de visión', 'escena', 'pergamino'],
};
const TOOLS = { hand: 'Mover vista', land: 'Tierra', sea: 'Mar', relief: 'Relieve', floor: 'Suelo', wall: 'Muro', water: 'Agua', block: 'Manzanas', stamp: 'Lugares', clue: 'Pistas', token: 'Fichas', line: 'Líneas', cone: 'Ángulo', label: 'Nombre', pin: 'Marca', measure: 'Medir', fog: 'Niebla', select: 'Elegir', erase: 'Goma' };
const SETS = {
  mundo: ['hand', 'land', 'sea', 'relief', 'stamp', 'line', 'label', 'pin', 'select', 'erase'],
  mazmorra: ['hand', 'floor', 'wall', 'water', 'stamp', 'token', 'line', 'label', 'pin', 'measure', 'fog', 'select', 'erase'],
  ciudad: ['hand', 'line', 'block', 'stamp', 'clue', 'land', 'sea', 'relief', 'label', 'pin', 'select', 'erase'],
  escena: ['hand', 'stamp', 'token', 'cone', 'line', 'label', 'pin', 'measure', 'select', 'erase'],
};
const LINE_KINDS = { mundo: ['rio', 'camino', 'frontera', 'tinta'], mazmorra: ['tinta', 'camino'], ciudad: ['calle', 'camino', 'via', 'rio', 'hilo', 'tinta'], escena: ['telon', 'tinta', 'camino'] };
const TOKENS = ['#8b2a1a', '#2f5d8a', '#3f6b3a', '#6b4a86', '#2b251d'];
const OLD = { montaña: 'montaña', colina: 'colina', bosque: 'pino', agua: 'olas', desierto: 'dunas', pantano: 'pantano', casa: 'aldea', castillo: 'castillo', torre: 'torre', templo: 'templo', puerto: 'puerto', puente: 'puente' };

// mapas creados con la versión anterior
function upgrade(m) {
  if (m.v === 2) return m;
  const k = 1.5, items = (m.lines || []).map(l => ({ id: uid(), t: 'line', k: 'tinta', p: l.map(([a, b]) => [a * k, b * k]) }));
  for (const s of m.stamps || []) items.push({ id: s.id, t: 'sym', k: OLD[s.k] || 'aldea', x: s.x * k, y: s.y * k, s: 1.1, seed: 5 });
  return Object.assign(m, { v: 2, kind: 'mundo', style: 'pergamino', base: 'land', w: 1200, h: 1500, items, cells: {}, seen: {}, pins: (m.pins || []).map(q => ({ ...q, x: q.x * k, y: q.y * k })), lines: [], stamps: [] });
}

export function createMaps(root, api, head, render) {
  let mapId = null, tool = 'hand', size = 1, stamp = 'montaña', lineKind = 'rio', labelKind = 'lugar', labelText = '', tokenColor = 0, tokenText = 'A', turn = 0;
  let sel = null, panel = false, play = false, way = 'A pie', from = '', to = '', note = '';
  let view = { z: 1, x: 0, y: 0 }, action = null, queued = false, art = null, base = null, baseKey = '', sharp = null, timer = 0, version = 0, pinch = null;
  const hist = [], redo = [], pointers = new Map();
  const maps = () => api.project().maps ||= [];
  const theMap = () => maps().find(m => m.id === mapId);
  const st = m => D.STYLES[m.style] || D.STYLES.pergamino;
  const el = () => root.querySelector('canvas.mapview');

  // ---------- historial ----------
  const snapshot = m => JSON.stringify({ items: m.items, pins: m.pins, cells: m.cells, seen: m.seen, gen: m.gen, base: m.base });
  const mark = m => { hist.push(snapshot(m)); if (hist.length > 40) hist.shift(); redo.length = 0; };
  const travelBack = (a, b) => { const m = theMap(); if (!a.length) return; b.push(snapshot(m)); Object.assign(m, JSON.parse(a.pop())); sel = null; done(); };

  // ---------- dibujo ----------
  // el terreno se calcula una vez; todo lo demás es vectorial y se vuelve a dibujar a la resolución que haga falta
  function ground(m, cache) {
    const key = [m.id, m.style, m.base, m.kind, m.w, JSON.stringify(m.gen), JSON.stringify(m.items.filter(i => i.t === 'land' || i.t === 'sea'))].join('|');
    if (cache && key === baseKey && base) return base;
    const S = st(m), flat = m.kind === 'mazmorra' || m.kind === 'escena';
    const g = flat ? { ground: D.paper(m.w, m.h, S, S.paper), path: null, land: () => true } : D.terrain(m, S);
    if (cache) { base = g; baseKey = key; }
    return g;
  }
  function build(m, { players = false, output = false, cache = true, scale = 1 } = {}) {
    const c = D.canvas(m.w * scale, m.h * scale), x = c.getContext('2d');
    x.scale(scale, scale);
    scene(x, m, { players, output, cache, detail: scale > 1 && m.kind === 'mundo' });
    return c;
  }
  function scene(x, m, { players = false, output = false, cache = true, detail = false, bare = false, rect = [0, 0, m.w, m.h] } = {}) {
    const S = st(m), g = ground(m, cache);
    D.drawTerrain(x, m, S, g, detail);
    const seen = (a, b, d = 110) => a > rect[0] - d && b > rect[1] - d && a < rect[2] + d && b < rect[3] + d;
    if (m.bg) x.drawImage(m.bg, ...fit(m.bg, m));
    if (m.kind === 'mazmorra') dungeon(x, m, S);
    if (m.kind === 'escena') grid(x, m, S, .12);
    const of = t => m.items.filter(i => i.t === t && !(players && i.secret));
    // las calles se dibujan en dos pasadas (bordes y luego calzada) para que los cruces queden limpios
    for (const it of of('line')) if (it.k !== 'hilo' && it.k !== 'calle') D.drawLine(x, it, S);
    for (const pass of ['borde', 'fondo']) for (const it of of('line')) if (it.k === 'calle') D.drawLine(x, it, S, pass);
    for (const b of bare ? [] : of('block')) {
      // la forma puede ser cualquier polígono, guardado respecto a la esquina para que mover siga funcionando
      const outline = () => { x.beginPath(); if (!b.pts) return x.rect(b.x, b.y, b.w, b.h); b.pts.forEach(([i, j], n) => x[n ? 'lineTo' : 'moveTo'](b.x + i, b.y + j)); x.closePath(); };
      x.save(); x.strokeStyle = S.ink; x.lineJoin = 'round';
      if (b.k === 'noble') { outline(); x.fillStyle = S.accent; x.globalAlpha = .82; x.fill(); x.globalAlpha = 1; x.lineWidth = 3.5; x.stroke(); }
      else {
        outline(); x.fillStyle = S.tint ? '#c9b48c' : S.land; x.fill(); x.lineWidth = 2.2; x.stroke(); outline(); x.clip(); x.lineWidth = 1; x.globalAlpha = .45; x.beginPath();
        for (let i = -b.h; i < b.w; i += 8) { x.moveTo(b.x + i, b.y + b.h); x.lineTo(b.x + i + b.h, b.y); }
        x.stroke();
      }
      x.restore();
    }
    for (const q of of('cone')) {
      x.save(); x.fillStyle = S.accent; x.globalAlpha = .16; x.beginPath(); x.moveTo(q.x, q.y); x.arc(q.x, q.y, q.len, q.a - .5, q.a + .5); x.closePath(); x.fill();
      x.globalAlpha = .7; x.strokeStyle = S.accent; x.lineWidth = 2; x.stroke(); x.restore();
    }
    // en 3D el terreno solo lleva lo que es plano: lo demás se levanta
    const syms = of('sym').filter(s => !bare || is3dFlat(s.k)).sort((a, b) => a.y - b.y);
    if (detail && !bare) D.details(x, m, S, g, syms.filter(s => s.k !== 'ficha'), rect);
    for (const it of syms) if (seen(it.x, it.y, 110 * Math.max(1, it.s))) it.k === 'ficha' ? token(x, it) : D.symbol(x, it.k, it.x, it.y, it.s * (D.SIZES[it.k] || 1), it.seed, S, it.turn);
    for (const it of of('line')) if (it.k === 'hilo') D.drawLine(x, it, S);
    // en pantalla y muy cerca, los rótulos se achican para no tapar el dibujo
    const shrink = !output && rect[2] - rect[0] < m.w * .6 ? Math.max(.4, (rect[2] - rect[0]) / (m.w * .6)) : 1;
    for (const it of of('label')) { const box = D.drawLabel(x, it, S, shrink); if (shrink === 1) it.box = box; }
    for (const q of bare ? [] : m.pins) {
      if (players && q.secret) continue;
      x.save(); x.translate(q.x, q.y); x.fillStyle = S.accent; x.strokeStyle = S.land; x.lineWidth = 3;
      x.beginPath(); x.moveTo(0, -15); x.lineTo(13, 0); x.lineTo(0, 15); x.lineTo(-13, 0); x.closePath(); x.fill(); x.stroke();
      x.restore();
      if (q.name) D.drawLabel(x, { text: q.name, p: [[q.x, q.y + 36]], k: 'lugar', s: .85 }, S, shrink);
    }
    if (m.kind !== 'mazmorra') D.frame(x, m.w, m.h, S);
    if (m.kind === 'mundo') D.scaleBar(x, m, S);
    if (players && m.fog && m.kind === 'mazmorra') {
      x.fillStyle = '#0d0b09';
      for (let i = 0; i < m.w / C; i++) for (let j = 0; j < m.h / C; j++) if (!m.seen[i + ',' + j]) x.fillRect(i * C - .5, j * C - .5, C + 1, C + 1);
    } else if (!output && m.fog && tool === 'fog') {
      x.fillStyle = 'rgba(20,15,10,.45)';
      for (const k of Object.keys(m.cells)) if (!m.seen[k]) { const [i, j] = k.split(',').map(Number); x.fillRect(i * C, j * C, C, C); }
    }
  }
  // al detener el dedo se redibuja lo visible con toda la nitidez de la pantalla
  const viewKey = c => [mapId, view.z, view.x, view.y, c.width, c.height, version].join();
  function sharpen() {
    const c = el(), m = theMap();
    if (!c || !m || action || pinch || !c.clientWidth) return;
    const r = devicePixelRatio || 1, g = geometry(c, m), k = r * g.k, out = D.canvas(c.width, c.height), x = out.getContext('2d');
    x.setTransform(k, 0, 0, k, r * g.ox, r * g.oy);
    const rect = [-g.ox / g.k, -g.oy / g.k, (c.clientWidth - g.ox) / g.k, (c.clientHeight - g.oy) / g.k];
    x.beginPath(); x.rect(0, 0, m.w, m.h); x.clip();
    scene(x, m, { players: play, detail: view.z >= 1.8 && m.kind === 'mundo', rect });
    sharp = { key: viewKey(c), img: out }; paint();
  }
  const fit = (img, m) => { const s = Math.min(m.w / img.width, m.h / img.height); return [(m.w - img.width * s) / 2, (m.h - img.height * s) / 2, img.width * s, img.height * s]; };
  function grid(x, m, S, a) {
    x.save(); x.strokeStyle = S.ink; x.globalAlpha = a; x.lineWidth = 1.2; x.beginPath();
    for (let i = 0; i <= m.w; i += C) { x.moveTo(i, 0); x.lineTo(i, m.h); }
    for (let j = 0; j <= m.h; j += C) { x.moveTo(0, j); x.lineTo(m.w, j); }
    x.stroke(); x.restore();
  }
  function dungeon(x, m, S) {
    const floor = S === D.STYLES.plano ? '#e8eef0' : S.tint ? '#f5ecd4' : S.land;
    const cells = Object.entries(m.cells).map(([k, v]) => [...k.split(',').map(Number), v]);
    // roca rayada alrededor
    x.save(); x.strokeStyle = S === D.STYLES.plano ? '#bcd2e0' : S.ink; x.lineWidth = 1.6; x.globalAlpha = .55;
    const done = new Set();
    for (const [i, j] of cells) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const k = (i + a) + ',' + (j + b);
      if (m.cells[k] || done.has(k)) continue;
      done.add(k);
      const r = D.rng((i + a) * 977 + (j + b) * 131), ax = (i + a) * C, ay = (j + b) * C;
      for (let n = 0; n < 3; n++) { const px = ax + 6 + r() * 38, py = ay + 6 + r() * 38, t = r() * 3.14; for (let q = -1; q <= 1; q++) { x.beginPath(); x.moveTo(px - Math.cos(t) * 11 - Math.sin(t) * q * 6, py - Math.sin(t) * 11 + Math.cos(t) * q * 6); x.lineTo(px + Math.cos(t) * 11 - Math.sin(t) * q * 6, py + Math.sin(t) * 11 + Math.cos(t) * q * 6); x.stroke(); } }
    }
    x.restore();
    x.save();
    for (const [i, j, v] of cells) { x.fillStyle = v === 2 ? (S.tint ? '#a9ccd8' : '#cfe0e8') : floor; x.fillRect(i * C, j * C, C, C); }
    x.strokeStyle = S.ink; x.globalAlpha = .22; x.lineWidth = 1;
    for (const [i, j, v] of cells) { x.strokeRect(i * C, j * C, C, C); if (v === 2) { x.beginPath(); x.moveTo(i * C + 8, j * C + 24); x.quadraticCurveTo(i * C + 17, j * C + 15, i * C + 25, j * C + 24); x.quadraticCurveTo(i * C + 33, j * C + 33, i * C + 42, j * C + 24); x.stroke(); } }
    x.globalAlpha = 1; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath();
    for (const [i, j] of cells) {
      const a = i * C, b = j * C;
      if (!m.cells[i + ',' + (j - 1)]) { x.moveTo(a, b); x.lineTo(a + C, b); }
      if (!m.cells[i + ',' + (j + 1)]) { x.moveTo(a, b + C); x.lineTo(a + C, b + C); }
      if (!m.cells[(i - 1) + ',' + j]) { x.moveTo(a, b); x.lineTo(a, b + C); }
      if (!m.cells[(i + 1) + ',' + j]) { x.moveTo(a + C, b); x.lineTo(a + C, b + C); }
    }
    x.stroke(); x.restore();
  }
  function token(x, it) {
    x.save(); x.translate(it.x, it.y); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 7; x.shadowOffsetY = 4;
    x.fillStyle = it.color; x.beginPath(); x.arc(0, 0, 21 * it.s, 0, 7); x.fill(); x.shadowColor = 'transparent'; x.lineWidth = 3; x.strokeStyle = '#f3e7c9'; x.stroke();
    x.fillStyle = '#fff'; x.font = `700 ${22 * it.s}px Alegreya, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(it.letter, 0, 1); x.restore();
  }

  // ---------- pantalla ----------
  const geometry = (c, m) => { const k = Math.min(c.clientWidth / m.w, c.clientHeight / m.h) * view.z; return { k, ox: (c.clientWidth - m.w * k) / 2 + view.x, oy: (c.clientHeight - m.h * k) / 2 + view.y }; };
  function paint() {
    const c = el(), m = theMap();
    if (!c || !m || !art) return;
    const r = devicePixelRatio || 1;
    if (c.width !== Math.round(c.clientWidth * r) || c.height !== Math.round(c.clientHeight * r)) { c.width = c.clientWidth * r; c.height = c.clientHeight * r; }
    const x = c.getContext('2d'), { k, ox, oy } = geometry(c, m), S = st(m);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    x.setTransform(r * k, 0, 0, r * k, r * ox, r * oy);
    x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 24; x.drawImage(art, 0, 0); x.shadowColor = 'transparent';
    clearTimeout(timer);
    if (sharp?.key === viewKey(c)) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(sharp.img, 0, 0); x.restore(); }
    else if (!action && r * k > .85) timer = setTimeout(sharpen, 180);
    const a = action;
    if (a?.p && (a.type === 'paint')) {
      x.save(); x.globalAlpha = .45; x.strokeStyle = tool === 'land' ? S.ink : S.river; x.lineWidth = a.r * 2; x.lineCap = x.lineJoin = 'round'; x.beginPath(); a.p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); if (a.p.length === 1) x.lineTo(a.p[0][0] + .1, a.p[0][1]); x.stroke(); x.restore();
    }
    if (a?.type === 'line') D.drawLine(x, { k: lineKind, p: a.p }, S);
    if (a?.type === 'label' && a.p.length > 1) { x.save(); x.setLineDash([8, 8]); x.strokeStyle = S.accent; x.lineWidth = 2; x.beginPath(); a.p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.stroke(); x.restore(); }
    if (a?.type === 'block') { x.strokeStyle = S.accent; x.lineWidth = 3; x.strokeRect(a.p[0][0], a.p[0][1], a.to[0] - a.p[0][0], a.to[1] - a.p[0][1]); }
    if (a?.type === 'measure') {
      const [p, q] = [a.p[0], a.to], n = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / C;
      x.save(); x.strokeStyle = S.accent; x.lineWidth = 4; x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); x.restore();
      note = `${Math.round(n)} casillas, ${(Math.round(n) * 1.5).toLocaleString('es')} m (${Math.round(n) * 5} pies)`;
      const out = root.querySelector('.mapnote'); if (out) out.textContent = note;
    }
    const o = sel && find(m, sel);
    if (o && !play) { const [px, py] = anchor(o); x.save(); x.strokeStyle = S.accent; x.lineWidth = 3 / k; x.setLineDash([9 / k, 6 / k]); x.beginPath(); x.arc(px, py, 40, 0, 7); x.stroke(); x.restore(); }
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
  const redraw = () => { const m = theMap(); if (!m) return; (version++, art = build(m, { players: play })); soon(); };
  function done() { api.save(); render(); }
  // los dibujos ilustrados llegan un instante después: se repinta una sola vez cuando están
  let artTimer = 0;
  D.onArt(() => { artSeen++; clearTimeout(artTimer); artTimer = setTimeout(() => {
    const m = theMap();
    if (!m || !el()) return;
    redraw();
    root.querySelectorAll('[data-mp=stamp]').forEach(b => { const img = b.querySelector('img'); if (img) img.src = D.icon(b.dataset.id, st(m)); });
  }, 60); });
  function show() {
    const m = theMap();
    if (!m) return;
    requestAnimationFrame(() => { (version++, art = build(m, { players: play })); paint(); });
    document.fonts?.load(`40px "${st(m).font}"`).then(() => setTimeout(redraw, 60)).catch(() => {});
    if (m.image && m.bg?.src !== m.image) { const img = new Image(); img.onload = () => { Object.defineProperty(m, 'bg', { value: img, writable: true, configurable: true }); redraw(); }; img.src = m.image; }
  }

  // ---------- paneles ----------
  const chip = (a, id, label, on) => `<button data-mp="${a}" data-id="${id}" class="${on ? 'on' : ''}">${label}</button>`;
  const icons = (list, m) => list.map(k => `<button data-mp="stamp" data-id="${k}" class="sym ${stamp === k ? 'on' : ''}" title="${k}" aria-label="${k}"><img src="${D.icon(k, st(m))}" alt=""></button>`).join('');
  const sizes = () => ['Fino', 'Medio', 'Ancho'].map((n, i) => chip('size', i, n, size === i)).join('');
  function options(m) {
    if (tool === 'land' || tool === 'sea' || tool === 'erase') return sizes() + (tool === 'erase' ? '<span class="hint">Pasa el dedo sobre lo que quieras borrar</span>' : '');
    if (tool === 'relief') return icons(D.PICK.relieve, m) + sizes();
    if (tool === 'stamp') return icons(D.PICK[m.kind] || D.PICK.mundo, m) + (m.kind === 'mundo' ? '' : chip('turn', '', 'Girar', false)) + sizes();
    if (tool === 'clue') return icons(D.PICK.pistas, m) + sizes();
    if (tool === 'token') return TOKENS.map((c, i) => `<button data-mp="color" data-id="${i}" class="dot ${tokenColor === i ? 'on' : ''}" style="background:${c}" aria-label="Color ${i + 1}"></button>`).join('') + `<input data-mf="token" value="${esc(tokenText)}" maxlength="2" aria-label="Letra de la ficha">`;
    if (tool === 'line') return (LINE_KINDS[m.kind]).map(k => chip('linekind', k, D.LINES[k], lineKind === k)).join('');
    if (tool === 'label') return `<input data-mf="label" value="${esc(labelText)}" placeholder="Escribe el nombre">` + Object.entries(D.LABELS).map(([k, v]) => chip('labelkind', k, v[0], labelKind === k)).join('') + '<span class="hint">Toca, o arrastra para curvarlo</span>';
    if (tool === 'fog') return chip('fogon', '', m.fog ? 'Niebla activada' : 'Activar niebla', m.fog) + (m.fog ? chip('unsee', '', 'Tapar todo', false) + '<span class="hint">Arrastra para descubrir</span>' : '');
    if (tool === 'select') {
      const o = sel && find(m, sel);
      if (!o) return '<span class="hint">Toca algo para moverlo, cambiarlo o borrarlo</span>';
      return (o.t === 'sym' || o.t === 'label' ? chip('bigger', '', 'Agrandar') + chip('smaller', '', 'Achicar') : '') + (o.t === 'sym' ? chip('rotate', '', 'Girar') + chip('copy', '', 'Duplicar') : '') + (o.t === 'label' ? `<input data-mf="relabel" value="${esc(o.text)}">` : '') + chip('secret', '', o.secret ? 'Secreto: sí' : 'Secreto: no', o.secret) + chip('remove', '', 'Borrar');
    }
    if (tool === 'measure') return `<span class="mapnote">${note || 'Arrastra entre dos puntos'}</span>`;
    if (tool === 'floor' || tool === 'wall' || tool === 'water') return `<span class="hint">${{ floor: 'Arrastra para excavar salas y pasillos', wall: 'Arrastra para volver a tapar con roca', water: 'Arrastra para inundar' }[tool]}</span>`;
    if (tool === 'block') return '<span class="hint">Arrastra para dibujar una manzana</span>';
    if (tool === 'cone') return '<span class="hint">Arrastra desde el espectador hacia donde mira</span>';
    if (tool === 'pin') return '<span class="hint">Toca para marcar un lugar. El nombre se escribe en Ajustes</span>';
    return '<span class="hint">Arrastra para moverte. Con dos dedos, acerca o aleja</span>';
  }
  const pinOptions = (m, v, empty) => `<option value="">${empty}</option>` + m.pins.map((q, i) => `<option value="${q.id}" ${q.id === v ? 'selected' : ''}>${i + 1}. ${esc(q.name || 'sin nombre')}</option>`).join('');
  function travel(m) {
    const a = m.pins.find(q => q.id === from), b = m.pins.find(q => q.id === to);
    if (!a || !b) return '';
    if (!+m.km) return '<p class="hint">Indica cuántos kilómetros mide el mapa de lado a lado.</p>';
    const d = Math.hypot(a.x - b.x, a.y - b.y) * +m.km / m.w, days = d / WAYS[way];
    return `<p class="lead">${Math.round(d).toLocaleString('es')} km — ${days >= 1 ? `${days.toFixed(1).replace('.', ',')} días` : `${Math.max(.1, days * 8).toFixed(1).replace('.', ',')} horas de marcha`}</p>`;
  }
  function settings(m) {
    const cards = (api.project().cards || []).filter(c => c.kind === 'Lugar' && c.name.trim());
    return `<div class="mappanel"><div class="row"><h3>Ajustes del mapa</h3><button data-mp="panel" data-back>Listo</button></div>
      <label class="field">Nombre<input data-mf="name" value="${esc(m.name)}"></label>
      <label class="field">Estilo<select data-mf="style">${Object.entries(D.STYLES).map(([k, s]) => `<option value="${k}" ${k === m.style ? 'selected' : ''}>${s.n}</option>`).join('')}</select></label>
      <div class="row">${m.kind === 'mundo' ? '<button data-mp="generate">Generar un mundo</button>' : ''}${m.kind === 'mazmorra' ? '<button data-mp="generate">Generar una mazmorra</button>' : ''}${m.kind === 'ciudad' ? '<button data-mp="generate">Generar una ciudad</button>' : ''}${m.kind === 'mundo' || m.kind === 'ciudad' ? `<button data-mp="fill">${m.base === 'land' ? 'Fondo de mar' : 'Fondo de tierra'}</button>` : ''}<label class="filebtn">Calcar una imagen<input type="file" accept="image/*" data-mf="bg" hidden></label>${m.image ? '<button data-mp="nobg">Quitar imagen</button>' : ''}</div>
      <h3>Marcas</h3>${m.pins.length ? '' : '<p class="hint">Usa la herramienta Marca para señalar lugares.</p>'}
      ${m.pins.map((q, i) => `<div class="pinrow" data-row="${q.id}"><b>${i + 1}</b><input data-mf="pin" value="${esc(q.name)}" placeholder="Nombre del lugar">${cards.length ? `<select data-mf="card" aria-label="Ficha"><option value="">Sin ficha</option>${cards.map(c => `<option value="${c.id}" ${c.id === q.card ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}${q.card ? `<button data-mp="open" data-id="${q.card}">Ficha</button>` : ''}<button data-mp="pinsecret" data-id="${q.id}" class="${q.secret ? 'on' : ''}">Secreto</button><button data-mp="unpin" data-id="${q.id}">Quitar</button></div>`).join('')}
      ${m.pins.length > 1 && m.kind === 'mundo' ? `<h3>Tiempo de viaje</h3><label class="field">Ancho del mapa en kilómetros<input type="number" min="0" data-mf="km" value="${esc(m.km)}"></label>
        <div class="row rel"><select data-mf="from">${pinOptions(m, from, 'Desde')}</select><select data-mf="to">${pinOptions(m, to, 'Hasta')}</select><select data-mf="way">${Object.keys(WAYS).map(w => `<option ${w === way ? 'selected' : ''}>${w}</option>`).join('')}</select></div>${travel(m)}` : ''}
      <h3>Terminar</h3><div class="row"><button data-mp="insert" class="primary">Poner en el texto</button><button data-mp="png">Guardar imagen</button><button data-mp="pngplayers">Imagen sin secretos</button></div>
      <button data-mp="delete">Borrar este mapa</button></div>`;
  }
  function page() {
    const m = theMap();
    if (!m) {
      mapId = null;
      return head('Mapas') + `<div class="showbody">${maps().length ? `<div class="maplist">${maps().map(x => `<button data-mp="map" data-id="${x.id}"><img src="${thumb(x)}" alt=""><b>${esc(x.name)}</b><span>${x.v === 2 ? D.STYLES[x.style]?.n : 'Pergamino'}</span></button>`).join('')}</div>` : ''}
        <h3>Mapa nuevo</h3><div class="maplist new">${Object.entries(PRESETS).map(([k, p]) => `<button data-mp="new" data-id="${k}"><b>${p[0]}</b><span>${p[1]}</span></button>`).join('')}</div></div>`;
    }
    show();
    if (play) return `<div class="mapapp play"><canvas class="mapview" role="img" aria-label="Mapa: usa las herramientas para dibujar"></canvas><div class="mapfloat"><button data-mp="play" data-back>Salir de la vista de jugadores</button></div></div>`;
    return `<div class="mapapp">
      <div class="mapbar"><button data-mp="list" data-back aria-label="Volver a los mapas">‹</button><b>${esc(m.name)}</b><button data-mp="undo" ${hist.length ? '' : 'disabled'}>Deshacer</button><button data-mp="redo" ${redo.length ? '' : 'disabled'}>Rehacer</button></div>
      <div class="mapstage"><canvas class="mapview" role="img" aria-label="Mapa: usa las herramientas para dibujar"></canvas><div class="mapfloat"><button data-mp="zoomin" aria-label="Acercar">+</button><button data-mp="zoomout" aria-label="Alejar">−</button><button data-mp="home">Encajar</button></div></div>
      <div class="mapopts">${options(m)}</div>
      <div class="maptools">${SETS[m.kind].map(k => chip('tool', k, k === 'stamp' && (m.kind === 'mazmorra' || m.kind === 'escena') ? 'Objetos' : TOOLS[k], tool === k)).join('')}</div>
      <div class="mapfoot"><button data-mp="panel">Ajustes, marcas y exportar</button><button data-mp="three">Ver en 3D</button><button data-mp="play">Vista de jugadores</button></div>
      ${panel ? settings(m) : ''}<button data-close hidden></button></div>`;
  }
  // cada redibujado de la página conserva el desplazamiento de las barras
  const keep = () => { const s = [...root.querySelectorAll('.maptools,.mapopts,.mappanel')].map(e => [e.className, e.scrollLeft, e.scrollTop]); render(); for (const [c, l, t] of s) { const e = root.querySelector('.' + c.split(' ')[0]); if (e) { e.scrollLeft = l; e.scrollTop = t; } } };

  function open(id) { mapId = id; hist.length = redo.length = 0; view = { z: 1, x: 0, y: 0 }; sel = null; panel = play = false; base = null; art = null; note = ''; const m = theMap(); if (m) { upgrade(m); tool = 'hand'; stamp = m.kind === 'mundo' ? 'aldea' : D.PICK[m.kind][0]; lineKind = LINE_KINDS[m.kind][0]; } }
  function create(key) {
    const [name, , kind, style] = PRESETS[key], wide = innerWidth > innerHeight;
    const n = { id: uid(), v: 2, name: `${name} ${maps().length + 1}`, kind, style, w: wide ? 1500 : 1200, h: wide ? 1200 : 1500, base: kind === 'ciudad' ? 'land' : '', items: [], pins: [], cells: {}, seen: {}, image: '', order: [] };
    maps().push(n); open(n.id); api.save(); tool = { mundo: 'land', mazmorra: 'floor', ciudad: 'line', escena: 'stamp' }[kind]; size = 1; render();
  }
  const output = (m, players, scale = 1) => build(m, { players, output: true, scale });
  function view3d(m) {
    const texture = D.canvas(m.w * 1.5, m.h * 1.5), x = texture.getContext('2d');
    x.scale(1.5, 1.5);
    scene(x, m, { players: play, output: true, bare: true });
    const ok = open3d(m, st(m), { texture, land: ground(m, true).land, players: play,
      onSave: blob => { save(nameFor(api.project(), 'png').replace('.png', ` ${m.name.replace(/[\\/:*?"<>|]/g, ' ')} en 3D.png`), blob); api.toast('Imagen guardada'); } });
    if (!ok) api.toast('Este equipo no puede mostrar el mapa en 3D');
  }
  // miniaturas: se rehacen solo si el mapa cambia
  const thumbs = new Map();
  let artSeen = 0;
  function thumb(m) {
    upgrade(m);
    const key = artSeen + snapshot(m) + m.style;
    if (thumbs.get(m.id)?.key !== key) thumbs.set(m.id, { key, url: build(m, { output: true, cache: false, scale: .2 }).toDataURL('image/jpeg', .8) });
    return thumbs.get(m.id).url;
  }
  function exportPng(m, players) { output(m, players, 2).toBlob(x => { save(nameFor(api.project(), 'png').replace('.png', ` ${m.name.replace(/[\\/:*?"<>|]/g, ' ')}${players ? ' (jugadores)' : ''}.png`), x); api.toast('Imagen guardada'); }); }

  function click(b) {
    const a = b.dataset.mp, id = b.dataset.id, m = theMap();
    if (a === 'map') { open(id); return render(); }
    if (a === 'new') return create(id);
    if (a === 'list') { open(null); return render(); }
    const o = sel && m && find(m, sel);
    if (a === 'tool') { tool = id; sel = null; note = ''; if (id === 'relief') stamp = 'montaña'; else if (id === 'clue') stamp = 'pista'; else if (id === 'stamp') stamp = m.kind === 'mundo' ? 'aldea' : D.PICK[m.kind][0]; }
    else if (a === 'stamp') stamp = id;
    else if (a === 'size') size = +id;
    else if (a === 'turn') turn = (turn + 1) % 8;
    else if (a === 'color') tokenColor = +id;
    else if (a === 'linekind') lineKind = id;
    else if (a === 'labelkind') labelKind = id;
    else if (a === 'undo') return travelBack(hist, redo);
    else if (a === 'redo') return travelBack(redo, hist);
    else if (a === 'zoomin' || a === 'zoomout') { view.z = Math.max(.6, Math.min(12, view.z * (a === 'zoomin' ? 1.4 : 1 / 1.4))); return soon(); }
    else if (a === 'home') { view = { z: 1, x: 0, y: 0 }; return soon(); }
    else if (a === 'panel') panel = !panel;
    else if (a === 'play') { play = !play; sel = null; view = { z: 1, x: 0, y: 0 }; }
    else if (a === 'fogon') { mark(m); m.fog = !m.fog; api.save(); }
    else if (a === 'unsee') { mark(m); m.seen = {}; api.save(); }
    else if (o && (a === 'bigger' || a === 'smaller')) { mark(m); o.s = Math.max(.35, Math.min(4, (o.s || 1) * (a === 'bigger' ? 1.2 : 1 / 1.2))); api.save(); }
    else if (o && a === 'rotate') { mark(m); o.turn = ((o.turn || 0) + 1) % 8; api.save(); }
    else if (o && a === 'copy') { mark(m); const n = { ...o, id: uid(), x: o.x + 40, y: o.y + 40 }; m.items.push(n); sel = n.id; api.save(); }
    else if (o && a === 'secret') { mark(m); o.secret = !o.secret; api.save(); }
    else if (o && a === 'remove') { mark(m); remove(m, o.id); sel = null; api.save(); }
    else if (a === 'unpin') { mark(m); remove(m, id); api.save(); }
    else if (a === 'pinsecret') { const q = m.pins.find(p => p.id === id); q.secret = !q.secret; api.save(); }
    else if (a === 'open') return api.card(id);
    else if (a === 'fill') { mark(m); m.base = m.base === 'land' ? '' : 'land'; api.save(); }
    else if (a === 'nobg') { m.image = ''; delete m.bg; base = null; api.save(); }
    else if (a === 'generate') {
      const make = () => { mark(m); const seed = 1 + Math.floor(Math.random() * 99999); Object.assign(m, m.kind === 'mazmorra' ? D.genDungeon(m.w / C, m.h / C, seed, uid) : m.kind === 'ciudad' ? D.genTown(m, seed, uid) : D.genWorld(m, seed, uid)); if (m.kind === 'mazmorra') m.seen = {}; panel = false; api.save(); render(); };
      if (m.items.length || Object.keys(m.cells).length) return api.confirm('Se reemplaza lo dibujado. Puedes deshacerlo.', 'Generar', make);
      return make();
    }
    else if (a === 'delete') return api.confirm('¿Borrar este mapa?', 'Borrar', () => { api.project().maps = maps().filter(x => x !== m); open(null); api.save(); render(); });
    else if (a === 'insert') { const c = output(m, true); panel = false; return api.insertImage(c.toDataURL('image/jpeg', .85), m.w, m.h, m.name); }
    else if (a === 'three') return view3d(m);
    else if (a === 'png' || a === 'pngplayers') return exportPng(m, a === 'pngplayers');
    keep();
  }
  function input(t) {
    const k = t.dataset.mf, m = theMap();
    if (!k || !m) return !!k;
    const pin = () => m.pins.find(q => q.id === t.closest('[data-row]').dataset.row);
    if (k === 'label') labelText = t.value;
    else if (k === 'token') tokenText = t.value;
    else if (k === 'relabel') { const o = find(m, sel); if (o) { o.text = t.value; api.save(); redraw(); } }
    else if (k === 'name') { m.name = t.value; root.querySelector('.mapbar b').textContent = t.value; api.save(); }
    else if (k === 'style') { if (m.style !== t.value) { m.style = t.value; api.save(); keep(); } }
    else if (k === 'pin') { pin().name = t.value; api.save(); redraw(); }
    else if (k === 'card') { const q = pin(), c = api.project().cards.find(x => x.id === t.value); if (q.card !== t.value) { q.card = t.value; if (c && !q.name) q.name = c.name; api.save(); keep(); } }
    else if (k === 'from' || k === 'to' || k === 'way') { const v = { from, to, way }[k]; if (v !== t.value) { if (k === 'from') from = t.value; else if (k === 'to') to = t.value; else way = t.value; keep(); } }
    else if (k === 'km') { m.km = t.value; api.save(); }
    else if (k === 'bg' && t.files[0]) {
      const img = new Image(), url = URL.createObjectURL(t.files[0]);
      img.onload = () => { const s = Math.min(1, 1200 / Math.max(img.width, img.height)), c = D.canvas(img.width * s, img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); m.image = c.toDataURL('image/jpeg', .8); URL.revokeObjectURL(url); t.value = ''; api.save(); keep(); };
      img.src = url;
    }
    return true;
  }

  // ---------- dedos y ratón ----------
  const find = (m, id) => m.items.find(i => i.id === id) || m.pins.find(q => q.id === id);
  const remove = (m, id) => { m.items = m.items.filter(i => i.id !== id); m.pins = m.pins.filter(q => q.id !== id); };
  const anchor = o => o.x !== undefined ? (o.t === 'block' ? [o.x + o.w / 2, o.y + o.h / 2] : [o.x, o.y]) : o.p[Math.floor(o.p.length / 2)];
  const near = (p, q, d) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= d;
  function hits(m, p, d) {
    const under = it => {
      if (it.t === 'land' || it.t === 'sea') return false;
      if (it.t === 'block') return p[0] >= it.x - d / 3 && p[0] <= it.x + it.w + d / 3 && p[1] >= it.y - d / 3 && p[1] <= it.y + it.h + d / 3;
      if (it.t === 'label') { const half = (it.box?.w || 100) / 2; return it.p.length > 1 ? it.p.some(q => near(p, q, d + 20)) : Math.abs(p[0] - it.p[0][0]) < half + d / 2 && Math.abs(p[1] - it.p[0][1]) < 30 + d / 2; }
      if (it.p) { let found = false; D.walk(it.p, 12, (a, b) => { found ||= near(p, [a, b], d); }); return found; }
      return near(p, [it.x, it.y], d + 12 * (it.s || 1));
    };
    return [...m.pins.filter(q => near(p, [q.x, q.y], d + 10)), ...[...m.items].reverse().filter(under)];
  }
  function point(e) { const c = el(), m = theMap(), r = c.getBoundingClientRect(), g = geometry(c, m); return [Math.round((e.clientX - r.left - g.ox) / g.k), Math.round((e.clientY - r.top - g.oy) / g.k)]; }
  const cellAt = p => [Math.floor(p[0] / C), Math.floor(p[1] / C)];
  function dig(m, p) {
    const [i, j] = cellAt(p), k = i + ',' + j;
    if (i < 0 || j < 0 || i >= m.w / C || j >= m.h / C) return;
    if (tool === 'floor') m.cells[k] = 1; else if (tool === 'water') m.cells[k] = 2; else delete m.cells[k];
  }
  function reveal(m, p) { const [i, j] = cellAt(p); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m.seen[(i + a) + ',' + (j + b)] = 1; }
  function scatter(m, a, p) {
    const S = [.55, .8, 1.15][size], gap = (stamp === 'sierra' ? 110 : stamp === 'bosque' ? 62 : ['montaña', 'pico'].includes(stamp) ? 46 : stamp === 'olas' || stamp === 'campo' ? 56 : 27) * S;
    const around = ['montaña', 'pico', 'sierra', 'bosque'].includes(stamp) ? 1 : 4;
    for (let n = 0; n < around; n++) {
      const x = p[0] + (Math.random() - .5) * (around > 1 ? 90 * S : 14), y = p[1] + (Math.random() - .5) * (around > 1 ? 90 * S : 14);
      if (m.items.some(i => i.g === a.g && near([x, y], [i.x, i.y], gap))) continue;
      m.items.push({ id: uid(), t: 'sym', k: stamp, x: Math.round(x), y: Math.round(y), s: +(S * (.85 + Math.random() * .35)).toFixed(2), g: a.g, seed: Math.floor(Math.random() * 1e6) });
    }
  }
  function press(m, p) {
    const brush = [30, 65, 130][size];
    if (tool === 'land' || tool === 'sea') return action = { type: 'paint', p: [p], r: brush };
    if (tool === 'line') return action = { type: 'line', p: [p] };
    if (tool === 'label') return action = { type: 'label', p: [p] };
    if (tool === 'block' || tool === 'measure' || tool === 'cone') return action = { type: tool, p: [p], to: p };
    if (tool === 'relief') { mark(m); action = { type: 'scatter', g: uid(), last: p }; scatter(m, action, p); return redraw(); }
    if (tool === 'floor' || tool === 'wall' || tool === 'water') { mark(m); action = { type: 'dig', last: p }; dig(m, p); return redraw(); }
    if (tool === 'fog' && m.fog) { mark(m); action = { type: 'fog', last: p }; reveal(m, p); return redraw(); }
    if (tool === 'erase') { action = { type: 'erase', last: p, marked: false }; return rub(m, p); }
    if (tool === 'select') { const o = hits(m, p, 26)[0]; sel = o?.id || null; if (o) action = { type: 'move', o, from: p, moved: false }; return soon(); }
    action = { type: 'tap', p: [p] };
  }
  function rub(m, p) {
    const found = hits(m, p, [14, 30, 60][size]);
    if (!found.length) return;
    if (!action.marked) { mark(m); action.marked = true; }
    for (const o of found) remove(m, o.id);
    redraw();
  }
  function drag(m, p) {
    const a = action;
    if (a.type === 'paint' || a.type === 'line' || a.type === 'label') { if (!near(p, a.p[a.p.length - 1], 7)) a.p.push(p); return soon(); }
    if (a.type === 'block' || a.type === 'measure' || a.type === 'cone') { a.to = p; return soon(); }
    if (a.type === 'move') {
      const dx = p[0] - a.from[0], dy = p[1] - a.from[1];
      if (!a.moved && Math.hypot(dx, dy) < 6) return;
      if (!a.moved) { mark(m); a.moved = true; }
      if (a.o.p) a.o.p = a.o.p.map(([x, y]) => [x + dx, y + dy]); else { a.o.x += dx; a.o.y += dy; }
      a.from = p; return redraw();
    }
    if (a.type === 'tap') return;
    // pinceles que dejan algo a cada paso
    D.walk([a.last, p], 14, (x, y) => { if (a.type === 'scatter') scatter(m, a, [x, y]); else if (a.type === 'dig') dig(m, [x, y]); else if (a.type === 'fog') reveal(m, [x, y]); else rub(m, [x, y]); });
    a.last = p;
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; (version++, art = build(m, { players: play })); paint(); }); }
  }
  function release(m) {
    const a = action; action = null;
    if (!a) return;
    const add = it => { mark(m); m.items.push({ id: uid(), ...it }); };
    const long = () => a.p.length > 1;
    if (a.type === 'paint') add({ t: tool, p: a.p, r: a.r });
    else if (a.type === 'line') { if (!long()) return soon(); add({ t: 'line', k: lineKind, p: a.p }); }
    else if (a.type === 'label') {
      if (!labelText.trim()) { api.toast('Escribe primero el nombre abajo'); return soon(); }
      const straight = a.p.length < 4;
      add({ t: 'label', k: labelKind, text: labelText.trim(), p: straight ? [a.p[0]] : a.p }); labelText = '';
    } else if (a.type === 'block') { const [x, y] = a.p[0], w = a.to[0] - x, h = a.to[1] - y; if (Math.abs(w) < 20 || Math.abs(h) < 20) return soon(); add({ t: 'block', x: Math.min(x, a.to[0]), y: Math.min(y, a.to[1]), w: Math.abs(w), h: Math.abs(h) }); }
    else if (a.type === 'cone') { const [x, y] = a.p[0], len = Math.hypot(a.to[0] - x, a.to[1] - y); if (len < 30) return soon(); add({ t: 'cone', x, y, len, a: Math.atan2(a.to[1] - y, a.to[0] - x) }); }
    else if (a.type === 'measure') return soon();
    else if (a.type === 'move') { if (a.moved) api.save(); return keep(); }
    else if (a.type === 'tap') {
      const [x, y] = a.p[0];
      if (tool === 'stamp' || tool === 'clue') add({ t: 'sym', k: stamp, x, y, s: +([.8, 1.15, 1.7][size] * ({ escena: 1.9, ciudad: 1.35 }[m.kind] || 1)).toFixed(2), turn: m.kind === 'mundo' ? 0 : turn, seed: Math.floor(Math.random() * 1e6) });
      else if (tool === 'token') { const snap = m.kind === 'mazmorra' ? [Math.floor(x / C) * C + 25, Math.floor(y / C) * C + 25] : [x, y]; add({ t: 'sym', k: 'ficha', x: snap[0], y: snap[1], s: 1, letter: tokenText || '?', color: TOKENS[tokenColor] }); if (/^\d+$/.test(tokenText)) tokenText = String(+tokenText + 1); }
      else if (tool === 'pin') { mark(m); m.pins.push({ id: uid(), x, y, name: '' }); panel = true; api.save(); keep(); return [...root.querySelectorAll('.pinrow input[data-mf=pin]')].pop()?.focus(); }
      else return;
    } else if (a.type === 'erase' && !a.marked) return;
    api.save(); keep();
  }
  const two = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  root.addEventListener('pointerdown', e => {
    const c = e.target.closest('canvas.mapview'), m = theMap();
    if (!c || !m) return;
    e.preventDefault();
    try { c.setPointerCapture(e.pointerId); } catch {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      // el segundo dedo cancela el trazo empezado
      if (action && ['scatter', 'dig', 'fog'].includes(action.type) && hist.length) Object.assign(m, JSON.parse(hist.pop()));
      action = null; pinch = two(); return redraw();
    }
    if (pointers.size > 2) return;
    if (play) { if (m.fog && m.kind === 'mazmorra') { action = { type: 'fog', last: point(e) }; reveal(m, action.last); return redraw(); } return action = { type: 'pan' }; }
    if (tool === 'hand' || e.button === 1) return action = { type: 'pan' };
    press(m, point(e));
  });
  root.addEventListener('pointermove', e => {
    const last = pointers.get(e.pointerId), m = theMap(), c = el();
    if (!last || !m || !c) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pinch) {
      if (pointers.size < 2) return;
      const n = two(), r = c.getBoundingClientRect(), z = Math.max(.6, Math.min(12, view.z * n.d / pinch.d)), f = z / view.z;
      const cx = n.x - r.left - r.width / 2, cy = n.y - r.top - r.height / 2;
      view = { z, x: cx - (cx - view.x) * f + (n.x - pinch.x), y: cy - (cy - view.y) * f + (n.y - pinch.y) };
      pinch = n; return soon();
    }
    if (!action) return;
    if (action.type === 'pan') { view.x += now.x - last.x; view.y += now.y - last.y; return soon(); }
    drag(m, point(e));
  });
  for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, e => {
    if (!pointers.delete(e.pointerId)) return;
    if (pinch) { if (!pointers.size) pinch = null; return; }
    const m = theMap();
    if (!m) return;
    if (action?.type === 'pan') return action = null;
    release(m);
  });
  root.addEventListener('wheel', e => { if (!e.target.closest('canvas.mapview')) return; e.preventDefault(); view.z = Math.max(.6, Math.min(12, view.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); soon(); }, { passive: false });
  addEventListener('resize', soon);
  return { thumb, view: page, click, input };
}
