// Imágenes, tablas, bloques especiales, comentarios, acordes y resaltado de búsqueda
import { Node, Mark, Extension, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';

export const BOXES = { carta: 'Carta', correo: 'Correo', diario: 'Diario', chat: 'Chat', poema: 'Poema', cancion: 'Canción', epigrafe: 'Epígrafe', noticia: 'Noticia', sueno: 'Sueño' };
export const SIZES = { s: .35, m: .65, f: 1 };

const Box = Node.create({
  name: 'box', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({ kind: { default: 'carta', parseHTML: e => e.dataset.box, renderHTML: a => ({ 'data-box': a.kind }) } }),
  parseHTML: () => [{ tag: 'div[data-box]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'box' }), 0],
});

const data = (name, fallback) => ({ default: fallback, parseHTML: e => e.getAttribute('data-' + name) || fallback, renderHTML: a => a[name] ? { ['data-' + name]: a[name] } : {} });
const Picture = Image.extend({ addAttributes() { return { ...this.parent?.(), size: data('size', 'f'), w: data('w', null), h: data('h', null) }; } });

const Comment = Mark.create({
  name: 'comment', inclusive: false,
  addAttributes: () => ({ id: data('id', ''), text: data('text', '') }),
  parseHTML: () => [{ tag: 'span[data-comment]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', { ...HTMLAttributes, 'data-comment': '' }, 0],
});

/* Acordes entre corchetes, en notación latina o anglosajona */
const NOTE = '(?:Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b]?';
export const CHORD = new RegExp(`\\[(${NOTE})((?:maj|min|m|sus|dim|aug|add)?\\d{0,2}(?:sus\\d)?)(?:/(${NOTE}))?\\]`, 'g');
const LATIN = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const ANGLO = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const shift = (note, by) => {
  const set = note.length > 1 && /^(Do|Re|Mi|Fa|So|La|Si)/.test(note) ? LATIN : ANGLO;
  const base = note.replace(/[#b]$/, ''), i = set.indexOf(base) + (note.endsWith('#') ? 1 : note.endsWith('b') ? -1 : 0);
  return set[(i + by + 24) % 12];
};
export const transposeChord = (chord, by) => chord.replace(CHORD, (_, root, kind, bass) => `[${shift(root, by)}${kind}${bass ? '/' + shift(bass, by) : ''}]`);

export function transpose(editor, by) {
  const box = findUp(editor.state, 'box');
  if (!box || box.node.attrs.kind !== 'cancion') return;
  const tr = editor.state.tr, edits = [];
  box.node.descendants((n, pos) => {
    if (n.isText) for (const m of n.text.matchAll(CHORD)) edits.push({ from: box.pos + 1 + pos + m.index, to: box.pos + 1 + pos + m.index + m[0].length, text: transposeChord(m[0], by), marks: n.marks });
  });
  for (const e of edits.reverse()) tr.replaceWith(e.from, e.to, editor.schema.text(e.text, e.marks));
  editor.view.dispatch(tr);
}

export function findUp(state, name) {
  const { $from, node } = state.selection;
  if (node?.type.name === name) return { node, pos: state.selection.from };
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === name) return { node: $from.node(d), pos: $from.before(d) };
  return null;
}

export const marksKey = new PluginKey('marcas');
const scan = (doc, query) => {
  const list = [], q = query.toLocaleLowerCase('es');
  doc.descendants((node, pos, parent) => {
    if (node.type.name === 'box' && node.attrs.kind === 'cancion') node.descendants((n, p) => {
      if (n.isText) for (const m of n.text.matchAll(CHORD)) list.push(Decoration.inline(pos + 1 + p + m.index, pos + 1 + p + m.index + m[0].length, { class: 'chord' }));
    });
    if (node.isText && q.length > 1) {
      const t = node.text.toLocaleLowerCase('es');
      for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) list.push(Decoration.inline(pos + i, pos + i + q.length, { class: 'found' }));
    }
  });
  return DecorationSet.create(doc, list);
};
const Highlights = Extension.create({
  name: 'resaltados',
  addProseMirrorPlugins: () => [new Plugin({
    key: marksKey,
    state: {
      init: (_, s) => ({ q: '', set: scan(s.doc, '') }),
      apply(tr, v) { const q = tr.getMeta(marksKey) ?? v.q; return q !== v.q || tr.docChanged ? { q, set: scan(tr.doc, q) } : v; },
    },
    props: { decorations(s) { return marksKey.getState(s).set; } },
  })],
});
export const highlight = (editor, q) => editor.view.dispatch(editor.state.tr.setMeta(marksKey, q));

const CardLink = Mark.create({
  name: 'cardlink', inclusive: false,
  addAttributes: () => ({ id: { default: '', parseHTML: el => el.dataset.link, renderHTML: a => ({ 'data-link': a.id }) } }),
  parseHTML: () => [{ tag: 'span[data-link]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'cardlink' }, 0],
});

export const Rich = [CardLink, Box, Picture.configure({ allowBase64: true }), TableKit.configure({ table: { resizable: false } }), Comment, Highlights];

// Reduce la foto para que el proyecto no pese de más
export function readImage(file, max = 1400) {
  return new Promise((res, rej) => {
    const img = new window.Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res({ src: c.toDataURL('image/jpeg', .82), w: c.width, h: c.height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}
