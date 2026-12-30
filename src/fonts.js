// Catálogo de fuentes libres (licencia OFL o Apache), incluidas dentro de la app
export const GROUPS = {
  'Libros': ['EB Garamond', 'Cormorant Garamond', 'Libre Caslon Text', 'Libre Baskerville', 'Crimson Pro', 'Crimson Text', 'Sorts Mill Goudy', 'Cardo', 'Libre Bodoni', 'Alegreya', 'Vollkorn', 'Spectral', 'Literata', 'Lora', 'Merriweather', 'Source Serif 4', 'Gentium Book Plus'],
  'Periódicos': ['PT Serif', 'Tinos', 'Newsreader', 'Old Standard TT', 'Playfair Display', 'Domine', 'Noticia Text', 'Libre Franklin', 'Oswald'],
  'Máquina de escribir': ['Courier Prime', 'Special Elite'],
  'Manuscrita': ['Dancing Script', 'La Belle Aurore', 'Dawning of a New Day', 'Homemade Apple', 'Caveat'],
  'Lectura en pantalla': ['Inter', 'Instrument Sans', 'Atkinson Hyperlegible'],
};
export const FONTS = Object.values(GROUPS).flat();
export const HANDS = GROUPS['Manuscrita'];
export const slug = f => f.toLowerCase().replace(/ /g, '-');
// Variante disponible más parecida cuando una fuente no trae negrita o itálica
export function variant(f, w, s) {
  const k = slug(f);
  return [`${k}-${w}-${s}.woff`, `${k}-${w}-normal.woff`, `${k}-400-${s}.woff`, `${k}-400-normal.woff`].find(n => window.FONTDATA[n]);
}
export const fontOptions = () => Object.entries(GROUPS).map(([g, l]) => `<optgroup label="${g}">${l.map(f => `<option value="${f}" style="font-family:'${f}'">${f}</option>`).join('')}</optgroup>`).join('');

export const PAGES = {
  A4: ['A4', 210, 297], CARTA: ['Carta', 215.9, 279.4], LEGAL: ['Legal (oficio)', 215.9, 355.6], A5: ['A5', 148, 210], B5: ['B5', 176, 250],
  '6x9': ['6 × 9 pulg. (novela)', 152.4, 228.6], '55x85': ['5,5 × 8,5 pulg.', 139.7, 215.9], '5x8': ['5 × 8 pulg.', 127, 203.2], BOLSILLO: ['Bolsillo 11 × 17,8', 110, 178],
};
export const pageOptions = () => Object.entries(PAGES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
