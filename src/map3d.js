// El mapa en volumen: el terreno se levanta con las montañas dibujadas, los edificios y muros se alzan y lo demás queda de pie.
// Solo dibuja cuando algo cambia, para no gastar batería.
import * as THREE from 'three';
import * as D from './mapdraw.js';

const U = 1 / 100; // 100 puntos del mapa = 1 unidad 3D
const C = 50;
const PEAKS = { montaña: [85, .85], pico: [72, 1.12], sierra: [125, .78], volcan: [95, .95], colina: [72, .28] };
const FLAT = new Set(['olas', 'dunas', 'campo', 'pantano', 'rosa', 'huellas', 'sangre', 'trampa', 'escalera', 'alfombra']);
export const is3dFlat = k => FLAT.has(k);

function sprite(k, seed, st, turn, cache) {
  const key = k + '|' + (seed % 6) + '|' + turn;
  if (cache.has(key)) return cache.get(key);
  const size = 256, c = D.canvas(size, size), x = c.getContext('2d');
  x.translate(128, 140); x.scale(1.9, 1.9);
  D.symbol(x, k, 0, 0, D.SIZES[k] || 1, seed, st, turn);
  // se busca dónde apoya el dibujo para que no flote
  const data = x.getImageData(0, 0, size, size).data;
  let base = 0;
  for (let j = size - 1; j > 0 && !base; j--) for (let i = 0; i < size; i += 2) if (data[(j * size + i) * 4 + 3] > 90) { base = j; break; }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const out = { mat: new THREE.SpriteMaterial({ map: tex, alphaTest: .12 }), anchor: 1 - (base || 200) / size, span: size / 1.9 };
  cache.set(key, out);
  return out;
}

// altura en unidades 3D de cada punto del plano
export function heights(m, land) {
  const peaks = m.items.filter(i => i.t === 'sym' && PEAKS[i.k]).map((i, n) => {
    const [r, h] = PEAKS[i.k], s = i.s || 1;
    return { x: i.x, y: i.y + 6, r: r * s, h: h * s, n };
  });
  const relief = m.kind !== 'mazmorra' && m.kind !== 'escena';
  return (px, py) => {
    if (!relief) return 0;
    let soft = 0;
    for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) soft += land(px + a, py + b) ? .2 : 0;
    if (!soft) return 0;
    let top = 0;
    for (const p of peaks) {
      const d = Math.hypot(px - p.x, (py - p.y) * 1.25) / p.r;
      if (d >= 1) continue;
      // crestas irregulares en lugar de conos lisos
      const ridge = 1 + (D.noise(px / 19, py / 19, p.n + 3) - .5) * .7 + (D.noise(px / 7, py / 7, p.n + 9) - .5) * .25;
      top = Math.max(top, p.h * Math.pow(1 - d, 1.45) * ridge);
    }
    return soft * (.09 + D.noise(px / 90, py / 90, 5) * .08 + top);
  };
}

export function open3d(m, st, { texture, land, players = false, onSave, onClose }) {
  const host = document.createElement('div');
  host.id = 'map3d';
  host.innerHTML = `<canvas></canvas><div class="m3top"><button type="button" data-x="close">Volver al plano</button><button type="button" data-x="turn">Girar solo</button><button type="button" data-x="save">Guardar imagen</button></div><p>Un dedo gira, dos dedos acercan y desplazan</p>`;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: host.querySelector('canvas'), antialias: true, preserveDrawingBuffer: true }); } catch { return null; }
  document.body.append(host);
  const canvas = renderer.domElement, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .1, 400);
  scene.background = new THREE.Color('#0e1526');
  scene.add(new THREE.HemisphereLight('#fff4e0', '#3a3348', 1.9));
  const sun = new THREE.DirectionalLight('#ffd9a0', 1.6);
  sun.position.set(-8, 9, 4); scene.add(sun);

  const W = m.w * U, H = m.h * U, at = (px, py, y = 0) => new THREE.Vector3(px * U - W / 2, y, py * U - H / 2);
  const height = heights(m, land);
  const hidden = i => players && i.secret;
  const unseen = (px, py) => players && m.fog && m.kind === 'mazmorra' && !m.seen[Math.floor(px / C) + ',' + Math.floor(py / C)];

  // terreno
  const step = Math.max(6, Math.max(m.w, m.h) / 230), nx = Math.round(m.w / step), ny = Math.round(m.h / step);
  const geo = new THREE.PlaneGeometry(W, H, nx, ny);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const h = height((pos.getX(i) + W / 2) / U, (pos.getZ(i) + H / 2) / U);
    pos.setY(i, h);
    const rock = Math.min(1, Math.max(0, (h - .35) / .55)), snow = Math.min(1, Math.max(0, (h - 1.05) / .25));
    colors.set([1 - rock * .28 + snow * .6, 1 - rock * .32 + snow * .66, 1 - rock * .3 + snow * .7], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const map = new THREE.CanvasTexture(texture);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, vertexColors: true })));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + .16, .5, H + .16), new THREE.MeshLambertMaterial({ color: '#3a2a1c' }));
  slab.position.y = -.27; scene.add(slab);

  // edificios
  const solid = color => new THREE.MeshLambertMaterial({ color });
  const roofs = [solid('#b98a5e'), solid('#9c7b5c'), solid('#c4a074')], wall = solid('#d9c6a0'), noble = solid(st.accent);
  m.items.filter(i => i.t === 'block' && !hidden(i)).forEach((b, n) => {
    const pts = b.pts || [[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]];
    const shape = new THREE.Shape(pts.map(([i, j]) => new THREE.Vector2((b.x + i) * U - W / 2, -((b.y + j) * U - H / 2))));
    const big = b.k === 'noble', tall = big ? .42 : .14 + D.rng(n * 41 + 7)() * .14;
    const g = new THREE.ExtrudeGeometry(shape, { depth: tall, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, [big ? noble : roofs[n % 3], wall]);
    mesh.position.y = height(b.x + pts[0][0], b.y + pts[0][1]);
    scene.add(mesh);
  });

  // muros de la mazmorra
  if (m.kind === 'mazmorra') {
    const edges = [];
    for (const k of Object.keys(m.cells)) {
      const [i, j] = k.split(',').map(Number);
      if (unseen(i * C + 1, j * C + 1)) continue;
      if (!m.cells[i + ',' + (j - 1)]) edges.push([i + .5, j, 0]);
      if (!m.cells[i + ',' + (j + 1)]) edges.push([i + .5, j + 1, 0]);
      if (!m.cells[(i - 1) + ',' + j]) edges.push([i, j + .5, 1]);
      if (!m.cells[(i + 1) + ',' + j]) edges.push([i + 1, j + .5, 1]);
    }
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(C * U + .09, .36, .09), solid('#8d7a63'), edges.length), o = new THREE.Object3D();
    edges.forEach(([i, j, v], n) => { o.position.copy(at(i * C, j * C, .18)); o.rotation.y = v ? Math.PI / 2 : 0; o.updateMatrix(); walls.setMatrixAt(n, o.matrix); });
    scene.add(walls);
  }

  // lo que queda de pie
  const cache = new Map();
  const stand = (k, px, py, s, seed, turn = 0) => {
    if (m.kind === 'mundo') s *= 1.3;
    const sp = sprite(k, seed, st, turn, cache), mesh = new THREE.Sprite(sp.mat), size = sp.span * s * U;
    mesh.center.set(.5, sp.anchor);
    mesh.scale.set(size, size, 1);
    mesh.position.copy(at(px, py, height(px, py) - .02));
    scene.add(mesh);
  };
  for (const it of m.items) {
    if (it.t !== 'sym' || hidden(it) || unseen(it.x, it.y) || FLAT.has(it.k) || PEAKS[it.k]) continue;
    const s = it.s || 1, seed = it.seed || 1;
    if (it.k === 'ficha') {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.2 * s, .23 * s, .16, 24), solid(it.color));
      disc.position.copy(at(it.x, it.y, .09)); scene.add(disc);
      const c = D.canvas(96, 96), x = c.getContext('2d');
      x.fillStyle = it.color; x.beginPath(); x.arc(48, 48, 44, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#f3e7c9'; x.stroke();
      x.fillStyle = '#fff'; x.font = '700 48px Alegreya, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(it.letter, 48, 52);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
      tag.scale.set(.42 * s, .42 * s, 1); tag.position.copy(at(it.x, it.y, .48)); scene.add(tag);
    } else if (it.k === 'bosque') {
      const r = D.rng(seed);
      for (let n = 0; n < 11; n++) stand(r() < .7 ? 'pino' : 'arbol', it.x + (r() - .5) * 80 * s, it.y + (r() - .5) * 56 * s, s * (.42 + r() * .2), seed + n);
    } else stand(it.k, it.x, it.y, s, seed, it.turn || 0);
  }
  // alfileres
  for (const q of m.pins) {
    if ((players && q.secret) || unseen(q.x, q.y)) continue;
    const y = height(q.x, q.y), stick = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .7, 8), solid('#c8a25a'));
    stick.position.copy(at(q.x, q.y, y + .35)); scene.add(stick);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), noble);
    head.position.copy(at(q.x, q.y, y + .74)); scene.add(head);
  }

  // cámara: órbita propia, pensada para el dedo
  const target = new THREE.Vector3();
  let az = 0, tilt = .82, dist = 0, far = 0, spin = false, frame = 0, closed = false;
  const fit = () => {
    const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const t = Math.tan(camera.fov * Math.PI / 360);
    far = Math.max(W / 2 / (t * camera.aspect), H / 2 / t) * 1.02;
    if (!dist) dist = far;
  };
  const draw = () => {
    frame = 0;
    if (closed) return;
    if (spin) { az += .004; soon(); }
    camera.position.set(target.x + dist * Math.sin(tilt) * Math.sin(az), target.y + dist * Math.cos(tilt), target.z + dist * Math.sin(tilt) * Math.cos(az));
    camera.lookAt(target);
    renderer.render(scene, camera);
  };
  const soon = () => { if (!frame && !closed) frame = requestAnimationFrame(draw); };
  const zoom = f => { dist = Math.min(far * 1.6, Math.max(2.2, dist * f)); soon(); };
  const slide = (dx, dy) => {
    const k = dist / host.clientHeight * .7;
    target.x = Math.max(-W / 2, Math.min(W / 2, target.x - (Math.cos(az) * dx + Math.sin(az) * dy) * k));
    target.z = Math.max(-H / 2, Math.min(H / 2, target.z - (-Math.sin(az) * dx + Math.cos(az) * dy) * k));
    soon();
  };
  const fingers = new Map();
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); spin = false; });
  canvas.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const before = [...fingers.values()].map(p => [...p]);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const now = [...fingers.values()];
    if (now.length === 1) {
      if (e.shiftKey || e.buttons === 2) return slide(e.clientX - was[0], e.clientY - was[1]);
      az -= (e.clientX - was[0]) * .008;
      tilt = Math.max(.08, Math.min(1.32, tilt - (e.clientY - was[1]) * .006));
      return soon();
    }
    const span = p => Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1, mid = p => [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
    zoom(span(before) / span(now));
    slide(mid(now)[0] - mid(before)[0], mid(now)[1] - mid(before)[1]);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => fingers.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : .9); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  const onResize = () => { fit(); soon(); };
  addEventListener('resize', onResize);
  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(frame);
    removeEventListener('resize', onResize);
    scene.traverse(o => { o.geometry?.dispose(); for (const mat of [o.material].flat()) { mat?.map?.dispose(); mat?.dispose(); } });
    renderer.dispose(); renderer.forceContextLoss();
    host.remove();
    onClose?.();
  }
  host.addEventListener('click', e => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'close') close();
    else if (x === 'turn') { spin = !spin; soon(); }
    else if (x === 'save') { draw(); canvas.toBlob(b => onSave(b)); }
  });
  host.close3d = close;
  fit(); soon();
  return { close, info: () => ({ objects: scene.children.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }) };
}
