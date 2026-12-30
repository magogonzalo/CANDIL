// Apariencia: temas, sonido, fondo de concentración, tamaño, movimiento, atajos y bloqueo
import { AMBIENTS } from './ambient.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// nombre, mesa, hoja, barras, tinta, acento
const T = s => { const [name, desk, paper, chrome, ink, accent] = s.split(' '); return { name: name.replaceAll('_', ' '), desk: '#' + desk, paper: '#' + paper, chrome: '#' + chrome, ink: '#' + ink, accent: '#' + accent }; };
export const THEMES = [
  null,
  T('Biblioteca e6dcc8 fbf6ea efe7d6 2a2118 6e2a1f'), T('Pergamino d8c7a0 f3e6c4 e7d7b0 3b2a14 8a3b1c'), T('Lino ddd8ce faf8f3 eeebe4 2d2b27 4d5d53'),
  T('Marfil eae4d6 fffcf2 f4efe2 27241d 9a6b1f'), T('Periódico d5d3cc f1efe8 e4e2da 1b1b1b 222222'), T('Sepia cbb993 ecdcbc e6d8ba 3b2c1c 7a3e14'),
  T('Rosa_antiguo e7d3d0 fdf4f2 f3e4e1 3a2226 9c3d54'), T('Lavanda dad6e8 f9f7ff ebe8f5 27233a 5b4a9e'), T('Menta cfe3da f4fbf8 e1f0ea 17302a 1f7a63'),
  T('Salvia d3dac8 f7f9f1 e6ebdc 262d1e 56702f'), T('Océano c9d9e4 f5fafd dde9f1 122733 1b5e86'), T('Cielo cfe0f2 ffffff e6f0fa 14233b 2c63c4'),
  T('Melocotón f0d5c4 fff6f0 f8e6da 3b2218 b4552c'), T('Limón e9e4b8 fffdea f4f0cf 2e2c0e 7d7410'), T('Arena dccdb5 faf1e0 ecdfc8 32291b 94602c'),
  T('Terracota d9b29c fbeee6 ecd5c6 36190e a34524'), T('Burdeos 4a1c24 f8efe6 ecdcd2 2b1215 7c1f30'), T('Verde_inglés 1f3b30 f4f0e2 e3e0cd 15251d 1f5a43'),
  T('Marino 14243f f6f3ea e5e2d8 10192b 243f73'), T('Teatro 3a0d12 fbf3e2 ecdfc4 260b0d a3161f'), T('Circo 7a1f2b fff7e4 f6e6bc 2a1710 c0392b'),
  T('Blanco d9d9dd ffffff f2f2f4 111114 3a3a44'), T('Alto_contraste 000000 ffffff ffffff 000000 0000b0'),
  T('Noche 14141a 23232c 1b1b23 e6e3dc b4596a'), T('Tinta_azul 0d1220 182033 121929 dfe6f5 5b8def'), T('Carbón 111111 1d1d1d 161616 dddddd 9a9a9a'),
  T('Negro_puro 000000 000000 0a0a0a cfcfcf 8a8a8a'), T('Bosque_nocturno 0e1712 19251d 131d17 dce8dc 5fa879'), T('Vino_nocturno 1a0d12 2a161d 211117 f0dde1 d0607a'),
  T('Café_nocturno 17100b 271c14 20160f eadcc8 c8874a'), T('Ciruela 160f1f 241a33 1d1529 e7ddf5 a47be0'), T('Abismo 04161b 0d262d 081d23 d3edf0 3fb5c2'),
  T('Vela 120c06 241a0e 1b1309 f2d9a6 e09a3a'), T('Terminal 030a05 07130a 050e07 8dffa0 3ccf5f'), T('Ámbar_viejo 0d0800 170f02 120b01 ffbf47 d98c00'),
  T('Aurora 0b1524 14263a 0f1e30 dcf5ee 46c9a0'), T('Chistera 0c0b10 1c1a22 141319 ece7da c42b3a'),
];
const lum = h => { const n = parseInt(h.slice(1), 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; };
const VARS = ['--desk', '--paper', '--chrome', '--ink', '--line', '--soft', '--carriage', '--amber'];
export function applyTheme(s) {
  const root = document.documentElement, t = THEMES.find(x => x && x.name === s.theme);
  for (const v of VARS) root.style.removeProperty(v);
  root.dataset.brand = t ? '' : '1';
  if (!t) return;
  const dark = lum(t.paper) < .5;
  root.dataset.dark = dark ? '1' : '';
  const values = [t.desk, t.paper, t.chrome, t.ink, `color-mix(in srgb,${t.ink} 22%,${t.chrome})`, `color-mix(in srgb,${t.ink} 62%,${t.chrome})`, t.accent, t.accent];
  VARS.forEach((v, i) => root.style.setProperty(v, values[i]));
}

const KEYS = [['Ctrl + S', 'Guardar'], ['Ctrl + F', 'Buscar'], ['Ctrl + P', 'Imprimir'], ['Ctrl + E', 'Exportar'], ['Ctrl + K', 'Menú'], ['Ctrl + Mayús + F', 'Concentración'], ['Alt + 1…4', 'Word, Concentración, Manuscrito y Libro'], ['Ctrl + B / I / U', 'Negrita, itálica y subrayado'], ['Ctrl + Z', 'Deshacer'], ['Esc', 'Atrás']];

export function createLook(root, api, head, render) {
  const s = api.settings;
  let loaded = false, info = {};
  const put = (k, blob) => api.idb('readwrite', st => (blob ? st.put(blob, k) : st.delete(k)));
  async function load() {
    for (const k of ['focusbg', 'music']) info[k] = await api.idb('readonly', st => st.get(k));
    loaded = true; render();
  }
  const view = () => {
    if (!loaded) load();
    const lock = s.lock, phone = window.CandilAndroid?.hasDeviceLock?.();
    return head('Apariencia') + `<div class="showbody">
      <h3>Tema</h3><div class="themes">${THEMES.map(t => `<button data-lk="theme" data-id="${t ? esc(t.name) : ''}" class="${(s.theme || '') === (t?.name || '') ? 'on' : ''}" style="${t ? `background:${t.paper};color:${t.ink};border-color:${t.accent}` : ''}">${t ? `<i style="background:${t.desk}"></i><i style="background:${t.accent}"></i>${esc(t.name)}` : 'Clásico'}</button>`).join('')}</div>
      <h3>Sonido ambiente y música</h3><label class="field">Sonando<select data-lf="ambient">${Object.entries(AMBIENTS).map(([k, v]) => `<option value="${k}" ${s.ambient === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="range"><span>Volumen</span><input type="range" min="0" max="100" data-lf="volume" value="${s.volume}"></label>
      <div class="row"><label class="filebtn">${info.music ? 'Cambiar tu música' : 'Elegir tu música'}<input type="file" accept="audio/*" data-lf="music" hidden></label>${info.music ? '<button data-lk="nomusic">Quitar</button>' : ''}</div>
      <p class="hint">Los sonidos y melodías los genera la app, sin conexión.</p>
      <h3>Fondo de Concentración</h3><div class="row"><label class="filebtn">${info.focusbg ? 'Cambiar foto o vídeo' : 'Elegir foto o vídeo'}<input type="file" accept="image/*,video/*" data-lf="bg" hidden></label>${info.focusbg ? '<button data-lk="nobg">Quitar</button>' : ''}</div>
      ${info.focusbg ? `<label class="range"><span>Velo sobre el fondo (para leer bien)</span><input type="range" min="0" max="90" data-lf="veil" value="${s.veil ?? 55}"></label>` : ''}
      <h3>Comodidad</h3>${window.CandilAndroid ? `<label class="range"><span>Tamaño de letra de la app: ${s.zoom || 100} %</span><input type="range" min="80" max="150" step="5" data-lf="zoom" value="${s.zoom || 100}"></label>` : '<p class="hint">Para agrandar la letra de la app usa Ctrl y + (en Mac, ⌘ y +).</p>'}
      <label class="check"><input type="checkbox" data-lf="calm" ${s.calm ? 'checked' : ''}> Reducir movimiento</label>
      <h3>Bloqueo</h3>${lock ? `${window.CandilAndroid ? `<label class="check"><input type="checkbox" data-lf="device" ${lock.device ? 'checked' : ''} ${phone ? '' : 'disabled'}> Abrir también con el desbloqueo del teléfono (huella, según el modelo)</label>` : ''}<div class="row"><button data-lk="locknow">Bloquear ahora</button><button data-lk="unlockoff">Quitar el bloqueo</button></div>`
        : '<p class="hint">Pide un PIN al abrir la app. Si lo olvidas no se puede recuperar. No cifra los textos: para eso está la copia cifrada.</p><div class="row"><button data-lk="setpin" class="primary">Poner un PIN</button></div>'}
      <details><summary>Atajos con teclado</summary>${KEYS.map(([k, n]) => `<div class="bookrow"><span>${n}</span><em>${k}</em></div>`).join('')}</details></div>`;
  };
  function click(b) {
    const a = b.dataset.lk;
    if (a === 'theme') { s.theme = b.dataset.id; if (!s.theme) s.dark = false; api.relook(); return render(); }
    if (a === 'nomusic') return put('music').then(() => { delete info.music; if (s.ambient === 'propia') s.ambient = 'silencio'; api.music(); api.relook(); render(); });
    if (a === 'nobg') return put('focusbg').then(() => { delete info.focusbg; api.background(); render(); });
    if (a === 'setpin') return api.lock.set(() => render());
    if (a === 'locknow') return api.lock.show();
    if (a === 'unlockoff') return api.lock.off(() => render());
  }
  function input(t) {
    const k = t.dataset.lf;
    if (!k) return false;
    if (k === 'bg' || k === 'music') {
      const f = t.files[0];
      if (!f) return true;
      if (f.size > 60e6) { api.toast('Ese archivo pesa demasiado (máximo 60 MB)'); return true; }
      const key = k === 'bg' ? 'focusbg' : 'music';
      put(key, f).then(() => { info[key] = f; if (k === 'music') { s.ambient = 'propia'; api.music(); } api.relook(); api.background(); render(); api.toast('Guardado'); }).catch(() => api.toast('No hay sitio para guardarlo'));
      return true;
    }
    if (k === 'device') s.lock.device = t.checked;
    else if (k === 'calm') s.calm = t.checked;
    else if (k === 'volume' || k === 'veil' || k === 'zoom') { s[k] = +t.value; if (k === 'zoom') t.previousElementSibling.textContent = `Tamaño de letra de la app: ${s.zoom} %`; }
    else s[k] = t.value;
    api.relook(); return true;
  }
  return { view, click, input };
}
