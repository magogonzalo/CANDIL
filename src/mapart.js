// Dibujos de mapa ilustrados (Azgaar, licencia MIT), entintados según el estilo de cada mapa
import ART from './mapart.json';

const hex = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const lum = h => { const [r, g, b] = hex(h); return (.299 * r + .587 * g + .114 * b) / 255; };

// cada gris o color se sustituye por un tono entre la tinta y el papel; las sombras se rayan como en un grabado
function tint(art, st, burg, tree) {
  const colored = st.n === 'Color';
  const light = st.tint ? mix(st.land, '#ffffff', .25) : st.land, ink = st.ink;
  const w = Math.max(art.w, art.h) / (burg ? 70 : 62);
  let s = art.s.replace(/"white"/g, '"#ffffff"');
  if (!colored) {
    let hatched = false;
    s = s.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, c => {
      const l = lum(c);
      if (l > .82) return light;
      if (l > .45 && !burg) { hatched = true; return 'url(#r)'; }
      return mix(ink, light, Math.min(.92, l * 1.25));
    });
    if (hatched) {
      const step = Math.max(art.w, art.h) / 30;
      s = s.replace('>', `><defs><pattern id="r" patternUnits="userSpaceOnUse" width="${step}" height="${step}" patternTransform="rotate(58)"><rect width="${step}" height="${step}" fill="${mix(st.land, ink, .12)}"/><rect width="${step * .42}" height="${step}" fill="${ink}"/></pattern></defs>`);
    }
  }
  if (burg) s = s.replace('<svg', `<svg fill="${colored ? '#efe3c2' : light}" stroke="${ink}" stroke-width=".8"`);
  // árboles: contorno en todas sus formas, porque son pequeños y sin él se pierden
  else if (tree) s = s.replace(/<(polygon|path|rect)\b([^>]*?)(\/?)>/g, (_, tag, attrs, close) => `<${tag}${attrs.replace(/\sstroke(-width)?="[^"]*"/g, '')} stroke="${ink}" stroke-width="${(w * .55).toFixed(2)}"${close}>`);
  // contorno a tinta en la silueta: la primera figura de cada dibujo
  else s = s.replace(/<(polygon|path)\b([^>]*?)\sstroke="none"/, `<$1$2 stroke="${ink}" stroke-width="${w.toFixed(2)}"`);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}

const TREES = new Set(['pino', 'arbol', 'palmera', 'pantano']);
const cache = new Map();
let listener = () => {};
export const onArt = fn => { listener = fn; };
// devuelve el dibujo ya pasado a mapa de bits, o null mientras se prepara
export function art(kind, seed, st) {
  const burg = !!ART['burg:' + kind];
  const list = ART[burg ? 'burg:' + kind : (st.n === 'Color' ? 'colored:' : 'gray:') + kind];
  if (!list) return null;
  const i = Math.abs(seed | 0) % list.length, key = `${st.n}:${kind}:${i}`;
  let got = cache.get(key);
  if (!got) {
    got = { ready: false };
    cache.set(key, got);
    const a = list[i], img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 320; c.height = Math.max(1, Math.round(320 * a.h / a.w));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      Object.assign(got, { ready: true, canvas: c, ratio: a.h / a.w });
      listener();
    };
    img.onerror = () => console.warn('dibujo de mapa', key);
    img.src = tint(a, st, burg, TREES.has(kind));
  }
  return got.ready ? got : null;
}
