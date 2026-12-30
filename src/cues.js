// Marcas de actuación ([PAUSA], [LUZ: …], [OBJETO: baraja]) y cuánto dura un texto dicho en voz alta
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const CUES = { PAUSA: 'Pausa', 'MÚSICA': 'Música', LUZ: 'Luz', OBJETO: 'Objeto', RISA: 'Risa', APLAUSO: 'Aplauso' };
// segundos que ocupa cada marca cuando no dice cuánto
const HOLD = { PAUSA: 2, RISA: 4, APLAUSO: 6 };
const RE = /\[\s*(PAUSA|M[ÚU]SICA|LUZ|OBJETO|RISA|APLAUSO)(?![\p{L}\p{N}])([^\]\n]*)\]/giu;
const kindOf = s => s.toLocaleUpperCase('es').replace('MUSICA', 'MÚSICA');
const slug = k => k.toLowerCase().replace('ú', 'u');

export const findCues = text => [...text.matchAll(RE)].map(m => ({ at: m.index, length: m[0].length, kind: kindOf(m[1]), arg: m[2].replace(/^\s*[:\-–—]?\s*/, '').trim() }));
// deja el mismo largo para no mover las posiciones del texto
export const blankCues = text => text.replace(RE, m => ' '.repeat(m.length));
// sobre texto ya escapado
export const chips = html => html.replace(RE, (m, k) => `<span class="cue cue-${slug(kindOf(k))}">${m.slice(1, -1)}</span>`);

function held({ kind, arg }) {
  const t = arg.match(/(\d+(?:[.,]\d+)?)\s*(segundos?|seg|s|minutos?|min|m)(?![\p{L}])/iu);
  if (t) return parseFloat(t[1].replace(',', '.')) * (/^m/i.test(t[2]) ? 60 : 1);
  if (kind in HOLD) return /^\d+$/.test(arg) ? +arg : HOLD[kind];
  return 0;
}

const textOf = n => n.text ?? (n.type === 'hardBreak' ? ' ' : (n.content || []).map(textOf).join(''));
function blocks(node, fn) {
  if (node.type === 'paragraph' || node.type === 'heading') return fn(node);
  for (const n of node.content || []) blocks(n, fn);
}
const count = s => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;

// En un guion solo se habla el diálogo; en lo demás, todo menos los títulos. Las pausas suman siempre
export function measure(doc, script) {
  let words = 0, pause = 0;
  const props = [];
  blocks(doc, n => {
    const text = textOf(n);
    for (const c of findCues(text)) {
      pause += held(c);
      if (c.kind === 'OBJETO') props.push(...c.arg.split(/[,;]/).map(x => x.trim()).filter(Boolean));
    }
    const spoken = script ? n.attrs?.el === 'dialogue' : n.type === 'paragraph';
    if (spoken) words += count(blankCues(text));
  });
  return { words, pause, props };
}
export const seconds = (doc, script, wpm) => { const m = measure(doc, script); return Math.round(m.words / wpm * 60 + m.pause); };
export const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };

const key = new PluginKey('cues');
function paint(doc) {
  const out = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textBetween(0, node.content.size, '', ' ');
    for (const c of findCues(text)) out.push(Decoration.inline(pos + 1 + c.at, pos + 1 + c.at + c.length, { class: `cue cue-${slug(c.kind)}` }));
    return false;
  });
  return DecorationSet.create(doc, out);
}
export const Cues = Extension.create({
  name: 'cues',
  addProseMirrorPlugins: () => [new Plugin({
    key,
    state: { init: (_, s) => paint(s.doc), apply: (tr, set) => tr.docChanged ? paint(tr.doc) : set },
    props: { decorations: s => key.getState(s) },
  })],
});

// Se lee en voz alta y se cronometra para saber el ritmo de cada persona
export const SAMPLE = 'Buenas noches. Antes de empezar quiero pedirles una sola cosa: que no me crean nada de lo que van a ver. Tengo una baraja común, una moneda prestada y muy poca vergüenza. Elija una carta, mírela bien y devuélvala donde quiera. No me la diga. Si la adivino, aplauden. Si no la adivino, aplauden igual, porque el viaje hasta aquí fue largo y la función recién empieza. ¿Preparados? Entonces respiren hondo, que ahora viene lo imposible.';
export const sampleWords = count(SAMPLE);
