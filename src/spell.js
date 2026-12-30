// Subrayado de faltas, avisos de estilo y revisión gramatical opcional
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const key = new PluginKey('spell');
const cache = {}, pending = new Map();
let worker, seq = 0, loaded = {};

function ask(msg, lang) {
  if (!worker) {
    worker = new Worker(URL.createObjectURL(new Blob([window.SPELL.worker], { type: 'text/javascript' })));
    worker.onmessage = ({ data }) => { const p = pending.get(data.id); pending.delete(data.id); data.error ? p.rej(new Error(data.error)) : p.res(data); };
  }
  const id = ++seq;
  const data = loaded[lang] ? null : { wasm: window.SPELL.wasm, ...window.SPELL[lang] };
  loaded[lang] = true;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); worker.postMessage({ ...msg, id, lang, data }); });
}
export const suggestions = (word, lang) => ask({ type: 'suggest', word }, lang).then(r => r.list);

// Texto de cada párrafo con la posición real de cada carácter
function blocks(doc) {
  const out = [];
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    out.push({ text: n.textBetween(0, n.content.size, undefined, '\n'), start: pos + 1, el: n.attrs.el });
    return false;
  });
  return out;
}
const WORD = /\p{L}+(?:['’]\p{L}+)*/gu;
const STYLE = [
  [/(?<![\p{L}])(\p{L}{2,}) \1(?![\p{L}])/giu, 'Palabra repetida', m => m[1]],
  [/(?<=\S) {2,}(?=\S)/g, 'Espacios de más', () => ' '],
  [/ +(?=[,;:.!?])/g, 'Sobra un espacio antes del signo', () => ''],
  [/(?<=\p{Ll}[,;:])(?=\p{L})/gu, 'Falta un espacio después del signo', () => ' '],
  [/(?<=(?<!\.)[.!?] )\p{Ll}/gu, 'Después de punto va mayúscula', m => m[0].toUpperCase()],
];

export async function findIssues(doc, opt) {
  const list = blocks(doc), issues = [], words = new Set();
  const known = (cache[opt.lang + opt.voseo] ||= new Map());
  for (const b of list) for (const m of b.text.matchAll(WORD)) if (m[0].length > 1 && !known.has(m[0])) words.add(m[0]);
  if (words.size) {
    const { bad } = await ask({ type: 'check', words: [...words], voseo: opt.voseo }, opt.lang);
    for (const w of words) known.set(w, false);
    for (const w of bad) known.set(w, true);
  }
  const mine = new Set(opt.dictionary.map(w => w.toLowerCase()));
  for (const b of list) {
    const upper = b.el === 'scene' || b.el === 'character' || b.el === 'transition';
    for (const m of b.text.matchAll(WORD)) if (known.get(m[0]) && !mine.has(m[0].toLowerCase()) && !upper)
      issues.push({ from: b.start + m.index, to: b.start + m.index + m[0].length, word: m[0], kind: 'spell', msg: 'No está en el diccionario' });
    for (const [re, msg, fix] of STYLE) for (const m of b.text.matchAll(re))
      issues.push({ from: b.start + m.index, to: b.start + m.index + m[0].length, word: m[0], kind: 'style', msg, fix: [fix(m)] });
    // signos de apertura en español
    if (opt.lang === 'es') for (const [close, open] of [['?', '¿'], ['!', '¡']]) {
      const count = c => b.text.split(c).length - 1;
      if (count(close) > count(open)) { const i = b.text.indexOf(close); issues.push({ from: b.start + i, to: b.start + i + 1, word: close, kind: 'style', msg: `Falta el signo de apertura ${open}` }); }
    }
  }
  return issues.sort((a, b) => a.from - b.from);
}

// Gramática con el servicio público de LanguageTool: envía el texto a internet, solo si el usuario lo pide
export async function grammar(doc, lang) {
  const list = blocks(doc).filter(b => b.text.trim()), out = [];
  for (let i = 0; i < list.length;) {
    const group = []; let text = '';
    while (i < list.length && (!group.length || text.length + list[i].text.length < 15000)) { group.push({ ...list[i], at: text.length }); text += list[i].text + '\n\n'; i++; }
    const r = await fetch('https://api.languagetool.org/v2/check', { method: 'POST', body: new URLSearchParams({ text, language: lang === 'es' ? 'es' : 'en-US' }) });
    if (!r.ok) throw new Error('El servicio respondió ' + r.status);
    for (const m of (await r.json()).matches) {
      const b = [...group].reverse().find(g => g.at <= m.offset);
      const from = b.start + m.offset - b.at;
      out.push({ from, to: from + m.length, word: text.slice(m.offset, m.offset + m.length), kind: 'grammar', msg: m.message, fix: m.replacements.slice(0, 5).map(x => x.value) });
    }
  }
  return out;
}

export const paint = (view, issues) => view.dispatch(view.state.tr.setMeta(key, issues));
export const issuesOf = state => key.getState(state).find().map(d => ({ ...d.spec.issue, from: d.from, to: d.to }));
export const SpellMarks = Extension.create({
  name: 'spellMarks',
  addProseMirrorPlugins: () => [new Plugin({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        const issues = tr.getMeta(key);
        if (issues) return DecorationSet.create(tr.doc, issues.filter(i => i.to <= tr.doc.content.size).map(i => Decoration.inline(i.from, i.to, { class: 'iss ' + i.kind }, { issue: i })));
        return set.map(tr.mapping, tr.doc);
      },
    },
    props: { decorations(s) { return key.getState(s); } },
  })],
});
