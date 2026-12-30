// Tapas: colores, acabados, letras metalizadas y marcos
export const COLORS = { '#5b1f27': 'Vino', '#1f4636': 'Verde inglés', '#1d2b50': 'Azul noche', '#1c1a1c': 'Negro', '#7a4a24': 'Cuero', '#4a2a56': 'Violeta', '#1f5b66': 'Petróleo', '#8c2f1c': 'Ladrillo', '#c9b892': 'Lino', '#6d7488': 'Pizarra' };
export const FINISHES = { mate: 'Mate', brillante: 'Brillante', cuero: 'Cuero', tela: 'Tela' };
export const INKS = {
  oro: ['Dorado', ['#8a6420', '#f3dc92', '#b98d34', '#fbeeb8', '#9a7428']],
  plata: ['Plateado', ['#7d828a', '#f4f6f8', '#a9afb8', '#ffffff', '#8b9098']],
  bronce: ['Bronce', ['#6b3f1f', '#d99a66', '#96592f', '#e8b487', '#6b3f1f']],
  blanco: ['Blanco', ['#f7f3ea', '#f7f3ea']],
  negro: ['Negro', ['#17141a', '#17141a']],
};
export const EDGES = { '': 'Sin pintar', '#c9a24b': 'Dorados', '#b9bec6': 'Plateados', '#8c1f28': 'Rojos', '#1d2b50': 'Azules', '#1c1a1c': 'Negros' };
export const BINDINGS = { cuerina: 'Cuerina', antiguo: 'Antiguo', blanda: 'Tapa blanda' };
export const FRAMES = { doble: 'Doble filete', simple: 'Filete simple', adorno: 'Con adornos', ninguno: 'Sin marco' };
export const COVER_FONTS = ['EB Garamond', 'Cormorant Garamond', 'Playfair Display', 'Libre Bodoni', 'Old Standard TT', 'Oswald', 'Libre Franklin', 'Special Elite', 'Dancing Script', 'Homemade Apple'];
const OLD = { vino: '#5b1f27', verde: '#1f4636', azul: '#1d2b50', negro: '#1c1a1c', cuero: '#7a4a24' };

export function normalize(cover) {
  const c = typeof cover === 'string' ? { color: OLD[cover] } : { ...cover };
  return { color: c.color || '#5b1f27', finish: c.finish || 'mate', ink: c.ink || 'oro', frame: c.frame || 'doble', font: c.font || 'EB Garamond', subtitle: c.subtitle || '', image: c.image || '', edges: c.edges || '', binding: BINDINGS[c.binding] ? c.binding : 'cuerina' };
}
export const foil = ink => `linear-gradient(105deg,${INKS[ink][1].join(',')})`;
const safeImage = s => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';

// Pinta un elemento (tapa o lomo) con el diseño del proyecto
export function dress(el, cover) {
  const c = normalize(cover);
  el.dataset.finish = c.finish; el.dataset.frame = c.frame; el.dataset.binding = c.binding;
  // en tapa blanda el título va impreso sobre el color: si es claro, en tinta oscura
  const n = parseInt(c.color.slice(1), 16), light = (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 140;
  el.style.setProperty('--bink', c.ink === 'negro' || (light && c.ink !== 'blanco') ? '#211911' : INKS[c.ink]?.[1][c.ink === 'blanco' ? 0 : 3] || '#f7efdc');
  el.style.setProperty('--board', /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#5b1f27');
  el.style.setProperty('--foil', foil(INKS[c.ink] ? c.ink : 'oro'));
  el.style.setProperty('--edge', INKS[c.ink]?.[1][2] || '#b98d34');
  el.style.setProperty('--cfont', `"${c.font.replace(/"/g, '')}"`);
  const img = safeImage(c.image);
  el.style.setProperty('--art', img ? `url(${img})` : 'none');
  el.classList.toggle('art', !!img);
}

// La misma tapa dibujada como imagen, para imprimirla y para el EPUB
export async function coverImage(p, w = 1200, h = 1800) {
  const c = normalize(p.cover), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  await document.fonts.load(`80px "${c.font}"`).catch(() => {});
  g.fillStyle = c.color; g.fillRect(0, 0, w, h);
  if (safeImage(c.image)) {
    const img = new Image(); img.src = c.image; await img.decode();
    const k = Math.max(w / img.width, h / img.height);
    g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, h);
  }
  const gr = g.createLinearGradient(0, 0, w, h * 0.3), stops = INKS[c.ink][1];
  stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
  g.strokeStyle = g.fillStyle = gr;
  const box = (m, lw) => { g.lineWidth = lw; g.strokeRect(m, m, w - m * 2, h - m * 2); };
  if (c.frame !== 'ninguno') box(w * 0.07, w * 0.007);
  if (c.frame === 'doble' || c.frame === 'adorno') box(w * 0.095, w * 0.003);
  g.textAlign = 'center';
  if (c.frame === 'adorno') { g.font = `${w * 0.08}px serif`; g.fillText('❦', w / 2, h * 0.17); g.fillText('❦', w / 2, h * 0.86); }
  const text = (s, size, y) => {
    g.font = `${size}px "${c.font}"`;
    const lines = [''];
    for (const word of s.split(/\s+/)) { const t = (lines.at(-1) + ' ' + word).trim(); if (g.measureText(t).width > w * 0.72 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = t; }
    lines.forEach((l, i) => g.fillText(l, w / 2, y + i * size * 1.15, w * 0.76));
    return y + lines.length * size * 1.15;
  };
  const after = text(p.title || 'Sin título', w * 0.11, h * 0.34);
  if (c.subtitle) text(c.subtitle, w * 0.048, after + h * 0.02);
  if (p.author) text(p.author, w * 0.055, h * 0.79);
  return cv.toDataURL('image/jpeg', 0.9);
}

// Reduce la foto elegida para que el proyecto siga siendo liviano
export async function shrink(file) {
  const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
  const k = Math.min(1, 900 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
  cv.width = img.width * k; cv.height = img.height * k;
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(img.src);
  return cv.toDataURL('image/jpeg', 0.82);
}
