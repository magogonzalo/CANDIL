// Formato de fuente y de párrafo: lo que ofrece el panel desplegable
import { Extension } from '@tiptap/core';
import { Color, BackgroundColor, FontSize } from '@tiptap/extension-text-style';

const attr = (name, css, value = v => v) => ({
  default: null, keepOnSplit: true,
  parseHTML: e => e.getAttribute('data-' + name),
  renderHTML: a => a[name] ? { ['data-' + name]: a[name], ...(css ? { style: `${css}:${value(a[name])}` } : {}) } : {},
});

const Extra = Extension.create({
  name: 'extraFormat',
  addGlobalAttributes: () => [
    // mayúsculas, versalitas, superíndice y subíndice
    { types: ['textStyle'], attributes: { caps: attr('caps'), vert: attr('vert') } },
    { types: ['underline'], attributes: { line: attr('line', 'text-decoration-style'), ink: attr('ink', 'text-decoration-color') } },
    { types: ['paragraph', 'heading'], attributes: {
      lh: attr('lh', 'line-height'), after: attr('after', 'margin-bottom', v => v + 'pt'), ind: attr('ind', 'margin-left', v => v * 2 + 'em'), first: attr('first'),
    } },
    { types: ['blockquote'], attributes: { strong: attr('strong') } },
    { types: ['bulletList'], attributes: { dot: attr('dot', 'list-style-type') } },
  ],
});

export const Format = [Color, BackgroundColor, FontSize, Extra];
