// Nota al pie: una marca numerada dentro del texto; al tocarla se edita
import { Node } from '@tiptap/core';
export const Footnote = open => Node.create({
  name: 'footnote', group: 'inline', inline: true, atom: true,
  addAttributes: () => ({ text: { default: '', parseHTML: e => e.getAttribute('data-note'), renderHTML: a => ({ 'data-note': a.text }) } }),
  parseHTML: () => [{ tag: 'sup[data-note]' }],
  renderHTML: ({ HTMLAttributes }) => ['sup', { ...HTMLAttributes, class: 'fn' }],
  addNodeView: () => ({ node, getPos }) => {
    const dom = document.createElement('sup');
    dom.className = 'fn'; dom.dataset.note = node.attrs.text; dom.title = node.attrs.text; dom.contentEditable = 'false';
    dom.addEventListener('click', e => { e.preventDefault(); open(getPos(), dom.dataset.note); });
    return { dom };
  },
});
