// Maquetación del libro: cómo empieza cada capítulo. Se aplica a PDF, impresión, EPUB y Word
import { FONTS } from './fonts.js';
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="16" viewBox="0 0 120 16">${body}</svg>`;
// adornos dibujados a propósito (no dependen de que la letra los traiga)
export const ORNAMENTS = {
  nada: { name: 'Sin adorno', svg: '', text: '* * *' },
  linea: { name: 'Filete con rombo', svg: svg('<path d="M10 8H50M70 8H110" stroke="#333" stroke-width="1" fill="none"/><path d="M60 3l5 5-5 5-5-5z" fill="#333"/>'), text: '— ◆ —' },
  rombos: { name: 'Tres rombos', svg: svg('<path d="M40 4l4 4-4 4-4-4zM60 4l4 4-4 4-4-4zM80 4l4 4-4 4-4-4z" fill="#333"/>'), text: '◆ ◆ ◆' },
  rizo: { name: 'Rizo', svg: svg('<path d="M18 10C30 2 46 2 56 9c3 2 6 0 4-2-2-1-3 1 0 3 10-8 30-8 42 0" stroke="#333" stroke-width="1.4" fill="none" stroke-linecap="round"/>'), text: '~ • ~' },
  estrella: { name: 'Estrella', svg: svg('<path d="M60 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#333"/>'), text: '✦' },
  puntos: { name: 'Puntos', svg: svg('<g fill="#333"><circle cx="44" cy="8" r="2"/><circle cx="60" cy="8" r="3"/><circle cx="76" cy="8" r="2"/></g>'), text: '• • •' },
  ondas: { name: 'Ondas', svg: svg('<path d="M30 8q7-7 15 0t15 0 15 0 15 0" stroke="#333" stroke-width="1.3" fill="none"/>'), text: '~~~' },
  hojas: { name: 'Hojas', svg: svg('<path d="M58 8C50 0 40 2 34 8c6 6 16 8 24 0zM62 8c8-8 18-6 24 0-6 6-16 8-24 0z" fill="#333"/>'), text: '❧' },
  gotas: { name: 'Gotas', svg: svg('<g fill="#333"><path d="M60 2c3 5 4 7 4 8a4 4 0 01-8 0c0-1 1-3 4-8z"/><path d="M42 5c2 3 2 4 2 5a2 2 0 01-4 0c0-1 0-2 2-5zM78 5c2 3 2 4 2 5a2 2 0 01-4 0c0-1 0-2 2-5z"/></g>'), text: '▾ ▾ ▾' },
  barra: { name: 'Barra corta', svg: svg('<path d="M48 6h24v4H48z" fill="#333"/>'), text: '▬' },
};
const S = (name, title, ornament, start, font = '', size = 0, spacing = 0) => ({ name, title, ornament, start, font, size, spacing });
export const PRESETS = {
  sencillo: S('Sencillo', 'centrado', 'nada', 'nada'),
  clasico: S('Clásico', 'bajo', 'linea', 'inicial', 'EB Garamond', 11.5, 1.3),
  romantico: S('Romántico', 'bajo', 'rizo', 'inicial', 'Cormorant Garamond', 13, 1.25),
  moderno: S('Moderno', 'izquierda', 'rombos', 'versales', 'Source Serif 4', 11, 1.35),
  novela: S('Novela', 'numero', 'nada', 'versales', 'Libre Caslon Text', 11, 1.3),
  thriller: S('Thriller', 'izquierda', 'barra', 'versales', 'Libre Franklin', 10.5, 1.35),
  policial: S('Policial', 'derecha', 'barra', 'nada', 'Old Standard TT', 11, 1.3),
  fantasia: S('Fantasía', 'numero', 'hojas', 'inicial', 'Sorts Mill Goudy', 12, 1.3),
  terror: S('Terror', 'bajo', 'gotas', 'inicial', 'Libre Bodoni', 11, 1.35),
  ficcion: S('Ciencia ficción', 'derecha', 'puntos', 'versales', 'Spectral', 11, 1.35),
  poesia: S('Poesía', 'centrado', 'estrella', 'nada', 'Cardo', 12, 1.5),
  infantil: S('Infantil', 'bajo', 'estrella', 'inicial', 'Literata', 15, 1.55),
  juvenil: S('Juvenil', 'numero', 'ondas', 'versales', 'Lora', 11.5, 1.4),
  memorias: S('Memorias', 'bajo', 'linea', 'nada', 'Crimson Pro', 12, 1.35),
  ensayo: S('Ensayo', 'izquierda', 'nada', 'nada', 'Newsreader', 11, 1.4),
  historica: S('Histórica', 'numero', 'rizo', 'inicial', 'Crimson Text', 12, 1.3),
  humor: S('Humor', 'centrado', 'ondas', 'versales', 'Alegreya', 11.5, 1.35),
};
export const TITLES = { centrado: 'Centrado arriba', bajo: 'Centrado, más abajo', izquierda: 'A la izquierda', derecha: 'A la derecha', numero: 'Con «Capítulo 1» encima' };
export const STARTS = { nada: 'Normal', inicial: 'Letra inicial grande', versales: 'Primeras palabras en mayúsculas' };
export const designOf = p => ({ ...PRESETS.sencillo, ...(p.type === 'guion' ? {} : p.design) });
export const cleanDesign = d => ({
  title: TITLES[d.title] ? d.title : 'centrado', ornament: ORNAMENTS[d.ornament] ? d.ornament : 'nada', start: STARTS[d.start] ? d.start : 'nada',
  font: FONTS.includes(d.font) ? d.font : '', size: Math.min(24, Math.max(0, +d.size || 0)), spacing: Math.min(2.5, Math.max(0, +d.spacing || 0)),
});
export const alignOf = d => d.title === 'izquierda' ? 'left' : d.title === 'derecha' ? 'right' : 'center';

// separa el arranque del primer párrafo: [lo que se destaca, el resto de los trozos de texto]
export function splitStart(content, start) {
  const i = (content || []).findIndex(t => t.type === 'text');
  if (start === 'nada' || i !== 0) return null;
  const t = content[0];
  const m = start === 'inicial' ? t.text.match(/^([«“"¿¡—(]*\p{L})/u) : t.text.match(/^(\S+(?:\s+\S+){0,2})/);
  if (!m) return null;
  return [{ ...t, text: m[1] }, [...(t.text.length > m[1].length ? [{ ...t, text: t.text.slice(m[1].length) }] : []), ...content.slice(1)]];
}
export const notesOf = doc => { const out = []; const walk = n => { if (n.type === 'footnote') out.push(n.attrs?.text || ''); n.content?.forEach(walk); }; walk(doc); return out; };
