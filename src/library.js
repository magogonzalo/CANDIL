// La biblioteca: libros en un estante, cuadernos en otro y pilas de folios
import { dress, normalize } from './cover.js';

export const KINDS = {
  libro: { name: 'Libro', title: 'Libro sin título' },
  guion: { name: 'Guion', title: 'Guion sin título' },
  cuaderno: { name: 'Cuaderno', title: 'Cuaderno sin título' },
  folios: { name: 'Folios', title: 'Folios sin título' },
};
const BLANKS = {
  books: ['#7a4a24', '#1f4636', '#1d2b50', '#8c2f1c', '#4a2a56', '#c9b892'],
  notes: ['#c9b892', '#6d7488', '#1f5b66', '#1c1a1c'],
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Encoge cada título hasta que quepa entero en su hueco: nunca sale del lomo ni de la tapa
export function fit(root) {
  for (const box of root.querySelectorAll('.plate')) {
    const t = box.firstElementChild;
    if (!t || !box.clientHeight) continue;
    t.style.fontSize = ''; t.classList.remove('two', 'cut');
    let size = parseFloat(getComputedStyle(t).fontSize);
    const s = getComputedStyle(box), H = box.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom), W = box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const over = () => t.scrollHeight > H || t.offsetHeight > H || t.scrollWidth > W || t.offsetWidth > W;
    while (over() && size > 11) t.style.fontSize = `${--size}px`;
    if (over()) { t.classList.add('two'); while (over() && size > 9) t.style.fontSize = `${--size}px`; }
    if (over()) t.classList.add('cut');
  }
}

// Lo mismo en la tapa grande: primero encoge el título; solo parte una palabra si no hay otra
export function fitFace(face) {
  const box = face.querySelector('.frame'), h = face.querySelector('h2');
  if (!box || !box.clientHeight) return;
  h.style.fontSize = ''; h.style.overflowWrap = 'normal';
  let size = parseFloat(getComputedStyle(h).fontSize);
  const over = () => box.scrollHeight > box.clientHeight + 1 || h.scrollWidth > h.clientWidth + 1;
  while (over() && size > 9) h.style.fontSize = `${--size}px`;
  if (over()) { h.style.overflowWrap = 'anywhere'; while (over() && size > 8) h.style.fontSize = `${--size}px`; }
}

export const spineHTML = (title, extra = '') => `<span class="plate"><span class="t">${esc(title)}</span></span><i class="mark" aria-hidden="true">${extra}</i>`;

export function render(root, projects, words) {
  const seed = id => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const size = (binding, n, s) => binding === 'blanda' ? [Math.min(50, 32 + n / 3000), 166 + s % 30] : [Math.min(70, 44 + n / 2000), 184 + s % 34];
  const spine = (p, kind) => {
    const c = normalize(p.cover), [w, h] = kind === 'note' ? [36, 168 + seed(p.id) % 24] : size(c.binding, words(p), seed(p.id));
    return `<button class="spine ${kind}" data-lib="${p.id}" style="--w:${Math.round(w)}px;--h:${h}px" title="${esc(p.title)}" aria-label="${KINDS[p.type].name}: ${esc(p.title)}">${spineHTML(p.title || 'Sin título', p.type === 'guion' ? '▶' : '')}</button>`;
  };
  const blank = (type, color, i, kind, label, binding = 'cuerina') => `<button class="spine blank ${kind}" data-blank="${type}" data-color="${color}" data-binding="${binding}" style="--w:${kind === 'note' ? 36 : binding === 'blanda' ? 36 : 42 + i * 5 % 12}px;--h:${168 + i * 13 % 40}px;--board:${color};--bink:${color === '#c9b892' ? '#211911' : '#f7efdc'}" aria-label="${label}" title="${label}">${spineHTML(label, '+')}</button>`;
  const stack = p => `<button class="stack" data-lib="${p.id}" style="--n:${Math.min(9, 3 + Math.ceil(words(p) / 250))}" aria-label="Folios: ${esc(p.title)}"><span class="sheet"><span>${esc(p.title)}</span></span></button>`;
  const by = (...t) => projects.filter(p => t.includes(p.type));
  const order = (a, b) => (a.series?.name || '\uffff').localeCompare(b.series?.name || '\uffff', 'es') || (+a.series?.n || 0) - (+b.series?.n || 0);
  const kinds = ['cuerina', 'antiguo', 'blanda'];
  root.querySelector('#shelf-books').innerHTML = by('libro', 'guion').sort(order).map(p => spine(p, 'book')).join('') +
    BLANKS.books.map((c, i) => blank('libro', c, i, 'book', 'Libro en blanco', kinds[i % 3])).join('') + blank('guion', '#1c1a1c', 2, 'book', 'Guion en blanco');
  root.querySelector('#shelf-notes').innerHTML = by('cuaderno').map(p => spine(p, 'note')).join('') + BLANKS.notes.map((c, i) => blank('cuaderno', c, i, 'note', 'Cuaderno nuevo')).join('');
  root.querySelector('#shelf-sheets').innerHTML = by('folios').map(stack).join('') +
    '<button class="stack blank" data-blank="folios" data-color="#c9b892" style="--n:8" aria-label="Folios en blanco"><span class="sheet"><span>Folios en blanco</span></span></button>';
  for (const el of root.querySelectorAll('.spine[data-lib]')) dress(el, projects.find(p => p.id === el.dataset.lib).cover);
  requestAnimationFrame(() => fit(root));
  document.fonts.ready.then(() => fit(root));
}
