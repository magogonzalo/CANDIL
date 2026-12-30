// Estudio de la máquina de escribir: carro, varilla, hoja, luz y sonido, con vista previa
import { drawLamp } from './lamp.js';
import { AMBIENTS } from './ambient.js';

const g = (a, b, c) => `linear-gradient(180deg,${a},${b} 55%,${c})`;
const art = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const cards = art('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="24"><g font-size="11" font-family="serif"><text x="3" y="11" fill="#1d1b22">♠</text><text x="23" y="11" fill="#b4232c">♥</text><text x="13" y="22" fill="#b4232c">♦</text><text x="33" y="22" fill="#1d1b22">♣</text></g></svg>');

export const CARRIAGES = {
  Metales: { acero: ['Acero', g('#c9ccd4', '#6a6e79', '#9a9da7')], laton: ['Latón', g('#f4dc9a', '#a67d2c', '#d9b25c')], cobre: ['Cobre', g('#f2b48f', '#97492a', '#c9764e')], cromo: ['Cromo', 'linear-gradient(180deg,#fff,#aeb6c4 35%,#535a68 52%,#e9edf4 70%,#98a0ae)'], hierro: ['Hierro negro', g('#55555c', '#17161a', '#35343a')], oro: ['Oro viejo', g('#e8cf7a', '#7d621c', '#b7973e')] },
  'Piedras y vidrio': {
    vidrio: ['Vidrio de mar', 'radial-gradient(120% 90% at 30% 15%,#e9fff8cc,transparent 55%),' + g('#a9d8cc', '#3f7f76', '#7fbcae')],
    obsidiana: ['Obsidiana', 'radial-gradient(60% 45% at 28% 22%,#cfd3ff99,transparent 70%),' + g('#2b2838', '#08070d', '#1d1a28')],
    tigre: ['Ojo de tigre', 'repeating-linear-gradient(104deg,#5a340d 0 7px,#c8892a 9px 13px,#8a5516 15px 19px,#e6b552 21px 23px)'],
    malaquita: ['Malaquita', 'repeating-radial-gradient(ellipse at 20% 130%,#0d4a32 0 5px,#2f9468 6px 9px,#146043 10px 13px)'],
    lapis: ['Lapislázuli', 'radial-gradient(circle at 20% 35%,#e8c86a 0 1px,transparent 2px),radial-gradient(circle at 70% 65%,#e8c86a 0 1px,transparent 2px),radial-gradient(circle at 55% 20%,#e8c86a 0 .8px,transparent 1.5px),' + g('#3553b8', '#111f5c', '#25398c')],
    agata: ['Ágata azul', 'repeating-radial-gradient(circle at 75% -20%,#cfe4f7 0 3px,#5f8fca 5px 9px,#274f8f 11px 14px,#8fb6e2 16px 18px)'],
    granate: ['Granate', 'radial-gradient(70% 55% at 30% 20%,#ffb3bd88,transparent 70%),' + g('#9a1f36', '#430713', '#731027')],
    ambar: ['Ámbar', 'radial-gradient(90% 70% at 50% 85%,#ffd66bcc,transparent 70%),' + g('#e59a26', '#8a4a05', '#c97912')],
  },
  Oficios: {
    nogal: ['Nogal', 'repeating-linear-gradient(178deg,#4a2a17 0 3px,#6b3f22 4px 6px,#3a2011 8px 9px)'],
    cuero: ['Cuero', 'radial-gradient(circle at 30% 30%,#ffffff22 0 1px,transparent 2px) 0 0/5px 5px,' + g('#8a5a37', '#4c2c17', '#6d4226')],
    porcelana: ['Porcelana', 'radial-gradient(circle at 25% 60%,#2e56a6 0 3px,transparent 4px),radial-gradient(circle at 75% 35%,#2e56a6 0 3px,transparent 4px),' + g('#fff', '#d6d9e2', '#f4f4f6')],
    laca: ['Laca roja', 'linear-gradient(180deg,#ff8a7a,#a81420 30%,#6e0a12 70%,#a81420)'],
  },
  'De escenario': {
    chistera: ['Chistera', 'linear-gradient(180deg,#2a2830 0 52%,#a81d2c 52% 74%,#151419 74%)'],
    baraja: ['Baraja', cards + ',' + g('#fffdf6', '#e8e2d2', '#fffdf6')],
    terciopelo: ['Telón', 'repeating-linear-gradient(90deg,#4d0712 0 4px,#9d1a2c 7px 9px,#4d0712 12px)'],
    estrellas: ['Noche estrellada', 'radial-gradient(circle,#fff 0 .8px,transparent 1.6px) 0 0/13px 11px,radial-gradient(circle,#ffe9a8 0 1px,transparent 2px) 5px 4px/19px 17px,' + g('#27305c', '#0b0f26', '#1b2247')],
  },
};
const BODY = Object.fromEntries(Object.values(CARRIAGES).flatMap(x => Object.entries(x).map(([k, v]) => [k, v[1]])));
export const TINTS = ['#b4472f', '#8a4a3a', '#7d8a74', '#2f55a4', '#1f4a46', '#2b2a30', '#c9962a', '#6d3f6e', '#c56a86', '#a2ad2f'];

const rod = (a, b, c) => `linear-gradient(180deg,${a},${b} 45%,${c})`;
export const RODS = { acero: ['Acero', rod('#c3c7d2', '#5a5d68', '#2c2b33')], cromo: ['Cromo', rod('#ffffff', '#9aa2b2', '#3b414e')], oro: ['Oro cepillado', rod('#f7e2a4', '#b58a2f', '#6b4d12')], cobre: ['Cobre rosado', rod('#f6c2ae', '#b0624c', '#6a3122')], pavon: ['Pavonado', rod('#596070', '#1c1f29', '#0a0b10')], nogal: ['Nogal', rod('#9a6a43', '#57331b', '#2f1a0b')], marfil: ['Marfil', rod('#fffaf0', '#d8ccb0', '#9a8d70')], vidrio: ['Cristal', rod('#e8fbffcc', '#7fd0dd99', '#3d8a9a')] };

const corner = d => art(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" fill="none" stroke="#7a6a52" stroke-width="1.4" stroke-linecap="round">${d}</svg>`);
const flip = (svg, t) => art(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" fill="none" stroke="#7a6a52" stroke-width="1.4" stroke-linecap="round"><g transform="${t}">${svg}</g></svg>`);
const VINE = '<path d="M6 92C8 58 14 30 34 18S70 6 92 6M14 62q12-2 14-14q-13 1-14 14M22 38q14 2 20-9q-14-4-20 9M46 13q6 12 19 9q-5-13-19-9M9 80q11 3 16-7q-12-5-16 7"/>';
const DECO = '<path d="M6 92V6H92M13 92V13H92M6 34L34 6M13 27L27 13"/><circle cx="24" cy="24" r="4"/>';
const STARS = '<path d="M20 8l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM52 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM14 50l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM40 40l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>';
export const FRAMES = { ninguna: 'Sin hoja', lisa: 'Lisa', barba: 'Borde de barba', filete: 'Doble filete', enredadera: 'Enredadera', teatro: 'Deco', estrellas: 'Estrellas' };
const CORNERS = { enredadera: VINE, teatro: DECO, estrellas: STARS };

export function applyLook(s) {
  const st = document.documentElement.style;
  st.setProperty('--car', s.carriage === 'propio' ? `linear-gradient(180deg,#ffffff66,${s.carriageColor} 45%,#00000055),linear-gradient(${s.carriageColor},${s.carriageColor})` : BODY[s.carriage] || BODY.acero);
  st.setProperty('--rod', (RODS[s.rod] || RODS.acero)[1]);
  const c = CORNERS[s.frame];
  st.setProperty('--corners', c ? [corner(c), flip(c, 'translate(96 0) scale(-1 1)'), flip(c, 'translate(0 96) scale(1 -1)'), flip(c, 'rotate(180 48 48)')].join(',') : 'none');
  document.body.dataset.frame = s.frame;
}

const CARRIAGE = '<span class="car"><i></i><i></i><i></i></span>';
export function createStudio(root, api) {
  const s = api.settings;
  let tab = 'carro', raf = 0;
  const thumb = (key, val, label, look) => `<button data-k="${key}" data-val="${val}" class="${s[key] === val ? 'on' : ''}" aria-pressed="${s[key] === val}">${look}<span>${label}</span></button>`;
  const range = (key, label, min, max, a, b) => `<label class="range"><span>${label}</span><input type="range" data-k="${key}" min="${min}" max="${max}" value="${s[key]}"><small><span>${a}</span><span>${b}</span></small></label>`;
  const select = (key, label, map) => `<label class="field">${label}<select data-k="${key}">${Object.entries(map).map(([k, v]) => `<option value="${k}" ${s[key] === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
  const BODIES = {
    carro: () => Object.entries(CARRIAGES).map(([name, list]) => `<h3>${name}</h3><div class="picks">${Object.entries(list).map(([k, [label, css]]) => thumb('carriage', k, label, `<i class="car" style='background:${css.replace(/'/g, '&#39;')}'></i>`)).join('')}</div>`).join('') +
      `<h3>Tu color</h3><div class="tints">${TINTS.map(c => `<button data-tint="${c}" style="background:${c}" class="${s.carriage === 'propio' && s.carriageColor === c ? 'on' : ''}" aria-label="Color ${c}"></button>`).join('')}</div>`,
    varilla: () => `<div class="picks rods">${Object.entries(RODS).map(([k, [label, css]]) => thumb('rod', k, label, `<i class="bar" style="background:${css}"></i>`)).join('')}</div>`,
    hoja: () => `<div class="picks sheets">${Object.entries(FRAMES).map(([k, label]) => thumb('frame', k, label, `<i class="leafthumb ${k}" ${CORNERS[k] ? `style='background-image:${corner(CORNERS[k]).replace(/'/g, '&#39;')}'` : ''}></i>`)).join('')}</div>`,
    luz: () => range('warm', 'Calidez de la luz', 0, 100, 'Fría', 'Cálida') + range('glow', 'Brillo de la lámpara', 15, 100, 'Tenue', 'Intenso') +
      select('mood', 'Penumbra', { tinta: 'Tinta electrónica', atardecer: 'Atardecer', noche: 'Noche cerrada', papel: 'Pleno día' }) + select('ambient', 'Ambiente del escritorio', AMBIENTS) + range('volume', 'Volumen del ambiente', 0, 100, 'Bajo', 'Alto') +
      `<button class="opt" data-toggle="sound" aria-pressed="${s.sound}">Sonido de teclas: ${s.sound ? 'sí' : 'no'}</button><button class="opt" data-toggle="dim" aria-pressed="${s.dim}">Atenuar los otros párrafos: ${s.dim ? 'sí' : 'no'}</button>`,
  };
  function render() {
    const keep = root.querySelector('.studiobody')?.scrollTop || 0;
    root.innerHTML = `<div class="studiohead"><h2>Estudio</h2>${api.mode() === 'focus' ? '' : '<button data-go>Escribir aquí</button>'}<button data-close class="primary">Listo</button></div>
      <div class="preview"><canvas width="240" height="130"></canvas><div class="sheet"><p>La primera vez que lo vi<br>no me creyó nadie.</p></div><div class="rod">${CARRIAGE}</div></div>
      <nav role="tablist">${[['carro', 'Carro'], ['varilla', 'Varilla'], ['hoja', 'Hoja'], ['luz', 'Luz y sonido']].map(([k, v]) => `<button data-t="${k}" role="tab" aria-selected="${tab === k}">${v}</button>`).join('')}</nav>
      <div class="studiobody">${BODIES[tab]()}</div>`;
    root.querySelector('.studiobody').scrollTop = keep;
  }
  function paint(now) {
    const c = root.querySelector('canvas');
    if (root.hidden || !c) return;
    drawLamp(c.getContext('2d'), c.width, c.height, c.width * .62, c.height * .74, c.height * .72, { warm: s.warm, glow: s.glow, breath: 1 + Math.sin(now / 900) * .025, dark: s.mood === 'noche' });
    raf = requestAnimationFrame(paint);
  }
  const set = (k, v, redraw = true) => { s[k] = v; api.changed(); if (redraw) render(); };
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('close' in d) api.close();
    else if ('go' in d) api.go();
    else if (d.t) { tab = d.t; render(); root.querySelector('.studiobody').scrollTop = 0; }
    else if (d.tint) { s.carriageColor = d.tint; set('carriage', 'propio'); }
    else if (d.toggle) set(d.toggle, !s[d.toggle]);
    else if (d.k) set(d.k, d.val);
  });
  root.addEventListener('input', e => { if (e.target.type === 'range') set(e.target.dataset.k, +e.target.value, false); });
  root.addEventListener('change', e => { if (e.target.tagName === 'SELECT') set(e.target.dataset.k, e.target.value, false); });
  return {
    open(t) { if (t) tab = t; root.hidden = false; render(); cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); },
    close() { root.hidden = true; cancelAnimationFrame(raf); },
  };
}
