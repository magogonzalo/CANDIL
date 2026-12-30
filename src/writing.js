// Ayudas mientras se escribe: puntuación inteligente, comillas, pegado limpio, párrafo en foco y dividir capítulo
import { Extension, InputRule } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const QUOTES = { angulares: ['«', '»'], inglesas: ['“', '”'], rectas: ['"', '"'] };

// se sustituye solo el último carácter tecleado; «deshacer» recupera lo escrito
export function createWriting(settings) {
  const on = () => settings.smart;
  const rule = (find, give) => new InputRule({
    find,
    handler: ({ state, range, match }) => {
      if (!on()) return null;
      const text = give(match);
      if (text === null) return null;
      state.tr.insertText(text, range.from, range.to);
    },
  });
  const key = new PluginKey('current');
  return Extension.create({
    name: 'writing',
    addInputRules: () => [
      rule(/\.\.\.$/, () => '…'),
      rule(/(^|[^-])--$/, m => m[1] + '—'),
      rule(/(^|[\s([{¿¡—-])"$/, m => m[1] + QUOTES[settings.quotes][0]),
      rule(/([^\s([{¿¡—-])"$/, m => m[1] + QUOTES[settings.quotes][1]),
    ],
    addProseMirrorPlugins: () => [
      new Plugin({
        key,
        props: {
          // marca el párrafo donde está el cursor, para atenuar los demás
          decorations(state) {
            const { $head } = state.selection;
            if (!$head.depth) return null;
            return DecorationSet.create(state.doc, [Decoration.node($head.before($head.depth), $head.after($head.depth), { class: 'current' })]);
          },
          // al pegar desde una web se quedan las negritas y cursivas, no los colores ni las letras ajenas
          transformPastedHTML: html => settings.cleanPaste ? html.replace(/\s(style|class|color|face|bgcolor)\s*=\s*("[^"]*"|'[^']*')/gi, '') : html,
        },
      }),
    ],
  });
}
