// Revisión: arreglos en grupo, continuidad, renombrar, muletillas, rimas, índice, permisos y tirada
import { designOf } from './design.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const uid = () => Math.random().toString(36).slice(2, 10);
const walk = (n, f) => { f(n); n.content?.forEach(c => walk(c, f)); };
const whole = name => new RegExp(`(?<![\\p{L}\\p{N}])(${escRe(name)}|${escRe(name.toLocaleUpperCase('es'))})(?![\\p{L}\\p{N}])`, 'gu');
const around = (line, i, len) => `${esc(line.slice(Math.max(0, i - 30), i))}<mark>${esc(line.slice(i, i + len))}</mark>${esc(line.slice(i + len, i + len + 30))}`;

export const FIXES = {
  'Espacios dobles': [/(\S) {2,}(?=\S)/gu, '$1 ', true],
  'Espacio antes de un signo': [/(\p{L}) +([,;:!?]|\.(?!\.))/gu, '$1$2', true],
  'Signos repetidos': [/([,;:])\1+/gu, '$1', true],
  'Falta el espacio después del signo': [/(\p{Ll}[,;:!?])(?=\p{L})|(\p{Ll}\.)(?=\p{Lu})/gu, '$1$2 ', true],
  'Palabra repetida': [/(?<!\p{L})(\p{L}{2,}) \1(?!\p{L})/giu, '$1', false],
  'Comillas rectas': [/"([^"\n]+)"/gu, '«$1»', true],
};
export function applyFixes(project, kinds) {
  let n = 0;
  for (const c of project.chapters) walk(c.doc, x => {
    if (x.type !== 'text') return;
    for (const k of kinds) { const [re, to] = FIXES[k]; x.text = x.text.replace(re, (...m) => { n++; return to.replace(/\$(\d)/g, (_, i) => m[+i] || ''); }); }
  });
  return n;
}
export const fingerprint = p => {
  const s = JSON.stringify([p.title, p.author, p.design, p.chapters.map(c => [c.title, c.doc, c.banner])]);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
};

/* ── Fechas que no existen ── */
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function badDates(line) {
  const out = [];
  const check = (d, m, y, q) => { const max = [31, y && !(y % 4 === 0 && (y % 100 || y % 400 === 0)) ? 28 : 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; if (!max || d < 1 || d > max) out.push(q); };
  for (const m of line.matchAll(new RegExp(`\\b(\\d{1,2}) de (${MONTHS.join('|')})(?: de (\\d{4}))?`, 'gi'))) check(+m[1], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[3] || 0, m[0]);
  for (const m of line.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) check(+m[1], +m[2], +m[3], m[0]);
  return out;
}

/* ── Nombres que aparecen y no tienen ficha ── */
export function unknownNames(project, lines) {
  const seen = new Map(), lower = new Set(), known = (project.cards || []).flatMap(k => String(k.name || '').split(/\s+/)).map(w => w.toLocaleLowerCase('es'));
  for (const c of project.chapters) for (const line of lines(c.doc)) for (const m of line.matchAll(/\p{L}{3,}/gu)) {
    const w = m[0];
    if (w[0] === w[0].toLocaleLowerCase('es')) { lower.add(w); continue; }
    // al empezar una frase la mayúscula no dice nada
    if (!/[\p{L}\p{N},;:] +$/u.test(line.slice(0, m.index)) || w === w.toLocaleUpperCase('es')) continue;
    const v = seen.get(w) || { n: 0, c: c.id }; v.n++; seen.set(w, v);
  }
  return [...seen].filter(([w, v]) => v.n >= 2 && !lower.has(w.toLocaleLowerCase('es')) && !known.includes(w.toLocaleLowerCase('es'))).sort((a, b) => b[1].n - a[1].n).slice(0, 40);
}

/* ── Muletillas, adverbios y voz pasiva ── */
export const FILLERS = 'o sea, en plan, la verdad, realmente, básicamente, literalmente, obviamente, simplemente, entonces, de repente, un poco, como que, digamos, bueno, muy';
export function habits(project, lines, fillers) {
  const list = fillers.split(',').map(s => s.trim()).filter(Boolean);
  const groups = { 'Muletillas': [], 'Adverbios en -mente': [], 'Voz pasiva': [], 'Frases seguidas que empiezan igual': [] };
  for (const c of project.chapters) for (const line of lines(c.doc)) {
    const add = (g, i, len) => groups[g].push({ c: c.id, q: line.slice(i, i + len), html: around(line, i, len) });
    for (const f of list) for (const m of line.matchAll(new RegExp(`(?<!\\p{L})${escRe(f)}(?!\\p{L})`, 'giu'))) add('Muletillas', m.index, m[0].length);
    for (const m of line.matchAll(/(?<!\p{L})\p{L}{3,}mente(?!\p{L})/giu)) add('Adverbios en -mente', m.index, m[0].length);
    for (const m of line.matchAll(/(?<!\p{L})(es|son|fue|fueron|era|eran|será|serán|sido|siendo|sea|sean) (\p{L}+(ad|id)|abiert|cubiert|hech|vist|escrit|puest|dich|muert|rot|vuelt|resuelt|impres)[oa]s?(?!\p{L})/giu)) add('Voz pasiva', m.index, m[0].length);
    let last = '';
    for (const m of line.matchAll(/[^.!?…]+[.!?…]*/g)) {
      const first = (m[0].match(/\p{L}+/u)?.[0] || '').toLocaleLowerCase('es');
      if (first && first === last) add('Frases seguidas que empiezan igual', m.index, m[0].length);
      last = first;
    }
  }
  return groups;
}

/* ── Rimas: se comparan los sonidos desde la vocal tónica ── */
const bare = s => s.normalize('NFD').replace(/\u0301|\u0308/g, '').normalize('NFC');
export function tail(word) {
  const w = word.toLocaleLowerCase('es'), groups = [...w.replace(/qu(?=[ei])/g, 'qq').replace(/gu(?=[ei])/g, 'gg').matchAll(/[aeiouáéíóúü]+/g)];
  if (!groups.length) return null;
  const marked = w.search(/[áéíóú]/);
  let at = marked;
  if (at < 0) {
    const g = groups.length === 1 || !/[aeiouns]$/.test(w) ? groups.at(-1) : groups.at(-2);
    const strong = g[0].search(/[aeo]/);
    at = g.index + (strong >= 0 ? strong : g[0].length - 1);
  }
  const rhyme = bare(w.slice(at)).replace(/v/g, 'b').replace(/ll/g, 'y');
  return { full: rhyme, vowels: rhyme.replace(/[^aeiou]/g, '') };
}
let words = null;
const dictionary = () => words ||= new TextDecoder().decode(Uint8Array.from(atob(window.SPELL.es.dic), c => c.charCodeAt(0))).split('\n').map(l => l.split('/')[0].trim()).filter(w => /^[a-záéíóúüñ]{2,}$/.test(w));
export function rhymes(word) {
  const t = tail(word.trim()), full = [], soft = [];
  if (!t) return { full, soft };
  for (const w of dictionary()) {
    if (w === word.toLocaleLowerCase('es')) continue;
    const x = tail(w);
    if (!x) continue;
    if (x.full === t.full) full.push(w); else if (x.vowels === t.vowels && soft.length < 4000) soft.push(w);
  }
  const short = list => [...new Set(list)].sort((a, b) => a.length - b.length || a.localeCompare(b, 'es')).slice(0, 80);
  return { full: short(full), soft: short(soft) };
}

const STATES = ['Pendiente', 'Pedido', 'Concedido', 'No hace falta'];
export function findQuotes(project, lines) {
  const out = [];
  for (const c of project.chapters) walk(c.doc, n => {
    if (n.type === 'blockquote' || (n.type === 'box' && n.attrs?.kind === 'epigrafe')) { const text = lines({ content: n.content }).join(' ').trim(); if (text) out.push({ text, c: c.id }); }
  });
  return out;
}

/* ── Pantallas ── */
export function createReview(api) {
  let pick = {}, from = '', to = '', word = '', found = null, busy = false;
  const head = t => `<div class="showhead"><h2>${t}</h2><button data-close>Cerrar</button></div><div class="showbody">`;
  const hit = (c, q, html) => `<button class="hit" data-go="${c}" data-q="${esc(q)}">${html}</button>`;
  const fold = (title, list, open) => `<details ${open ? 'open' : ''}><summary>${title} <em>${list.length}</em></summary>${list.slice(0, 60).join('')}</details>`;
  const undoBar = p => p.undo ? `<button data-rv="undo">Deshacer «${esc(p.undo.label)}»</button>` : '';
  const snapshot = (p, label) => { p.undo = { label, docs: p.chapters.map(c => [c.id, structuredClone(c.doc)]), cards: structuredClone(p.cards || []), events: structuredClone(p.events || []) }; };

  const matches = () => {
    const p = api.project(), name = from.trim(), out = [];
    if (name.length < 2) return out;
    for (const c of p.chapters) for (const line of api.lines(c.doc)) for (const m of line.matchAll(whole(name))) out.push(hit(c.id, m[0], around(line, m.index, m[0].length)));
    return out;
  };
  const renameList = () => {
    const p = api.project(), list = matches(), name = from.trim();
    const other = name.length < 2 ? 0 : [...(p.cards || []).flatMap(k => [k.name, k.text]), ...(p.events || []).map(e => e.what)].join('\n').match(whole(name))?.length || 0;
    return name.length < 2 ? '<p class="hint">Escribe el nombre tal como aparece.</p>' : `<p class="lead">${list.length} en el texto · ${other} en fichas y línea de tiempo</p>${list.slice(0, 80).join('')}`;
  };

  const views = {
    continuity() {
      const p = api.project(), ids = new Set(p.chapters.map(c => c.id));
      const names = unknownNames(p, api.lines).map(([w, v]) => `<div class="row">${hit(v.c, w, `<b>${esc(w)}</b> · ${v.n} veces`)}<button data-rv="card" data-name="${esc(w)}">Crear ficha</button></div>`);
      const all = p.chapters.map(c => api.lines(c.doc).join('\n')).join('\n').toLocaleLowerCase('es');
      const unused = (p.cards || []).filter(k => k.name && !['Idea', 'Rutina'].includes(k.kind) && !String(k.name).toLocaleLowerCase('es').split(/\s+/).some(w => w.length > 2 && all.includes(w))).map(k => `<div class="note">«${esc(k.name)}» (${esc(k.kind)}) tiene ficha y no aparece en el texto</div>`);
      const broken = [...(p.events || []).filter(e => e.chapter && !ids.has(e.chapter)).map(e => `<div class="note">Suceso «${esc(e.what || e.when)}» enlazado a un capítulo que ya no está</div>`)];
      let dates = [];
      for (const c of p.chapters) for (const line of api.lines(c.doc)) for (const q of badDates(line)) dates.push(hit(c.id, q, esc(q)));
      for (const e of p.events || []) for (const q of badDates(e.when || '')) dates.push(`<div class="note">Línea de tiempo: «${esc(q)}» no existe</div>`);
      return head('Continuidad') + fold('Nombres sin ficha', names, names.length) + fold('Fichas que no aparecen', unused) + fold('Enlaces rotos', broken, broken.length) + fold('Fechas imposibles', dates, dates.length) + '<p class="hint">Los nombres se detectan por la mayúscula: puede colarse alguna palabra que no lo sea.</p></div>';
    },
    rename() {
      const p = api.project(), cards = (p.cards || []).filter(k => k.name);
      return head('Cambiar un nombre') + `${cards.length ? `<div class="row styles">${cards.map(k => `<button data-rv="pick" data-name="${esc(k.name)}">${esc(k.name)}</button>`).join('')}</div>` : ''}
        <label class="field">Nombre actual<input data-rin="from" value="${esc(from)}"></label><label class="field">Nombre nuevo<input data-rin="to" value="${esc(to)}"></label>
        <div class="row"><button class="primary" data-rv="rename">Cambiar en todo el libro</button>${undoBar(p)}</div><div id="rlist">${renameList()}</div></div>`;
    },
    writing() {
      const p = api.project();
      const g = habits(p, api.lines, p.fillers ?? FILLERS);
      return head('Muletillas y estilo') + Object.entries(g).map(([k, list]) => fold(k, list.map(x => hit(x.c, x.q, x.html)))).join('') +
        `<label class="field">Tus muletillas, separadas por comas<textarea rows="3" data-rin="fillers">${esc(p.fillers ?? FILLERS)}</textarea></label><button data-rv="again">Volver a contar</button>
        <p class="hint">Son avisos, no errores. Tú decides si cada uno se queda.</p></div>`;
    },
    rhymes() {
      const list = (t, l) => l.length ? `<h3>${t}</h3><p class="rhymes">${l.map(esc).join(' · ')}</p>` : '';
      return head('Rimas') + `<label class="field">Palabra<input data-rin="word" value="${esc(word)}" placeholder="candil"></label><button class="primary" data-rv="rhyme">Buscar rimas</button>
        ${found ? list('Consonantes', found.full) + list('Asonantes', found.soft) || '<p>No encontré rimas.</p>' : ''}<p class="hint">Salen las formas de diccionario; no incluye plurales ni verbos conjugados.</p></div>`;
    },
    index() {
      const p = api.project(), quotes = p.quotes ||= [];
      const terms = p.indexTerms ?? (p.cards || []).filter(k => k.name && ['Personaje', 'Lugar', 'Objeto'].includes(k.kind)).map(k => k.name).join('\n');
      const loose = findQuotes(p, api.lines).filter(q => !quotes.some(x => x.text === q.text));
      return head('Índice y permisos') + `<h3>Índice alfabético</h3><label class="field">Términos, uno por línea<textarea rows="6" data-rin="terms">${esc(terms)}</textarea></label>
        <button class="primary" data-rv="index">${busy ? 'Calculando…' : 'Crear el índice al final del libro'}</button><p class="hint">Los números de página salen de la maquetación actual. Si cambias el estilo o el texto, créalo otra vez.</p>
        <h3>Permisos de citas</h3>${loose.length ? `<p>Citas y epígrafes de tu texto que aún no están en la lista:</p>${loose.slice(0, 20).map(q => `<div class="row">${hit(q.c, q.text.slice(0, 40), esc(q.text.slice(0, 80)))}<button data-rv="addquote" data-name="${esc(q.text)}">Añadir</button></div>`).join('')}` : ''}
        ${quotes.map(q => `<div class="event" data-quote="${q.id}"><textarea rows="2" data-q="text" placeholder="Qué citas">${esc(q.text)}</textarea><input data-q="source" placeholder="Autor, obra y a quién pedir permiso" value="${esc(q.source)}"><div class="row"><select data-q="state">${STATES.map(s => `<option ${s === q.state ? 'selected' : ''}>${s}</option>`).join('')}</select><button data-rv="delquote">Borrar</button></div></div>`).join('')}
        <button data-rv="newquote">Añadir una cita a mano</button></div>`;
    },
  };

  async function click(b, render) {
    const p = api.project(), a = b.dataset.rv, name = b.dataset.name;
    if (a === 'card') { (p.cards ||= []).unshift({ id: uid(), kind: 'Personaje', name, text: '' }); api.save(); api.toast(`Ficha de «${name}» creada en Mundo`); }
    else if (a === 'pick') from = name;
    else if (a === 'rename') {
      const old = from.trim(), next = to.trim();
      if (old.length < 2 || !next) return api.toast('Escribe el nombre actual y el nuevo');
      return api.confirm(`¿Cambiar «${old}» por «${next}» en todo el libro? Podrás deshacerlo.`, 'Cambiar', () => {
        snapshot(p, `${old} → ${next}`);
        let n = 0;
        const swap = s => typeof s === 'string' ? s.replace(whole(old), m => (n++, m === old ? next : next.toLocaleUpperCase('es'))) : s;
        p.chapters.forEach(c => { walk(c.doc, x => { if (x.type === 'text') x.text = swap(x.text); }); c.title = swap(c.title); c.synopsis = swap(c.synopsis); c.notes = swap(c.notes); });
        (p.cards || []).forEach(k => { k.name = swap(k.name); k.text = swap(k.text); });
        (p.events || []).forEach(e => { e.what = swap(e.what); });
        from = next; to = '';
        api.changed(); api.toast(`${n} cambios`); render();
      });
    } else if (a === 'undo') {
      const u = p.undo;
      for (const [id, doc] of u.docs) { const c = p.chapters.find(x => x.id === id); if (c) c.doc = doc; }
      p.cards = u.cards; p.events = u.events; delete p.undo; api.changed(); api.toast('Deshecho');
    } else if (a === 'fix') {
      const kinds = Object.keys(FIXES).filter(k => pick[k] ?? FIXES[k][2]);
      snapshot(p, 'arreglos');
      const n = applyFixes(p, kinds);
      if (!n) delete p.undo;
      api.changed(); api.toast(n ? `${n} arreglos hechos. Puedes deshacerlos.` : 'No había nada que arreglar');
    } else if (a === 'rhyme') { if (word.trim()) found = rhymes(word); }
    else if (a === 'addquote' || a === 'newquote') { (p.quotes ||= []).unshift({ id: uid(), text: name || '', source: '', state: STATES[0] }); api.save(); }
    else if (a === 'delquote') { const id = b.closest('[data-quote]').dataset.quote; p.quotes = p.quotes.filter(q => q.id !== id); api.save(); }
    else if (a === 'index') {
      const terms = (p.indexTerms ?? b.closest('.showbody').querySelector('[data-rin=terms]').value).split('\n').map(s => s.trim()).filter(Boolean);
      if (!terms.length) return api.toast('Escribe al menos un término');
      busy = true; render();
      try { await api.makeIndex(terms); } finally { busy = false; }
    }
    render();
  }
  function input(t, root) {
    const p = api.project(), k = t.dataset.rin;
    if (k === 'from') { from = t.value; root.querySelector('#rlist').innerHTML = renameList(); }
    else if (k === 'to') to = t.value;
    else if (k === 'word') word = t.value;
    else if (k === 'fillers') { p.fillers = t.value; api.save(); }
    else if (k === 'terms') { p.indexTerms = t.value; api.save(); }
    else if (t.dataset.fixkind) pick[t.dataset.fixkind] = t.checked;
    else if (t.dataset.run) { api.settings[t.dataset.run === 'copies' ? 'copies' : 'cost'] = t.dataset.run === 'copies' ? +t.value : { ...api.settings.cost, [t.dataset.run]: +t.value }; api.save(); root.querySelector('#runout').innerHTML = runText(root.pages); }
    else if (t.dataset.q) { p.quotes.find(q => q.id === t.closest('[data-quote]').dataset.quote)[t.dataset.q] = t.value; api.save(); }
    else return false;
    return true;
  }
  function runText(pages) {
    const s = api.settings, cost = s.cost || { fixed: 1, page: .012 }, n = s.copies || 100;
    const [w, h] = [.148, .21], grams = pages / 2 * w * h * 80 + 2 * w * h * 300 + 8;
    const num = (v, d = 0) => v.toLocaleString('es', { minimumFractionDigits: d, maximumFractionDigits: d });
    return `<dl><div><dt>Coste total</dt><dd>${num(n * (cost.fixed + pages * cost.page), 2)} €</dd></div><div><dt>Peso aproximado</dt><dd>${num(n * grams / 1000, 1)} kg</dd></div><div><dt>Pila de libros</dt><dd>${num(n * (pages * .0635 + .7) / 10)} cm</dd></div></dl>`;
  }
  /* Lo que la pantalla de salud añade a la revisión básica */
  function extra(pages) {
    const p = api.project(), d = designOf(p), textMm = 148 - 36, access = [], print = [], old = [];
    for (const c of p.chapters) {
      if (!String(c.title || '').trim()) access.push(hit(c.id, '', 'Hay una parte sin título'));
      walk(c.doc, n => {
        if (n.type === 'image') {
          if (!n.attrs.alt) access.push(hit(c.id, '', `Imagen sin descripción en «${esc(c.title)}»`));
          const mm = textMm * ({ s: .35, m: .65 }[n.attrs.size] || 1), dpi = n.attrs.w ? Math.round(n.attrs.w / (mm / 25.4)) : 0;
          if (dpi && dpi < 200) print.push(hit(c.id, '', `Imagen de ${dpi} puntos por pulgada en «${esc(c.title)}»: puede salir borrosa (lo ideal es 300)`));
        }
        if (n.type === 'table' && n.content?.[0]?.content?.[0]?.type !== 'tableHeader') access.push(hit(c.id, '', `Tabla sin fila de encabezado en «${esc(c.title)}»`));
        for (const m of n.marks || []) {
          if (m.type === 'textStyle' && parseFloat(m.attrs.fontSize) < 8) print.push(hit(c.id, n.text.slice(0, 30), 'Letra de menos de 8 puntos'));
          if (m.type === 'textStyle' && /^#(?!0{6}|f{6})/i.test(m.attrs.color || '')) print.push(hit(c.id, n.text.slice(0, 30), 'Texto en color: en blanco y negro se verá gris'));
        }
        if (n.type === 'footnote' && !n.attrs?.text?.trim()) print.push(hit(c.id, '', `Nota al pie vacía en «${esc(c.title)}»`));
      });
    }
    if (d.size && d.size < 9) print.push('<div class="note">El estilo usa una letra muy pequeña</div>');
    const now = fingerprint(p);
    for (const [fmt, x] of Object.entries(p.exports || {})) old.push(`<div class="note">${fmt.toUpperCase()} del ${new Date(x.t).toLocaleDateString('es')}: ${x.h === now ? 'está al día' : '<b>quedó viejo</b>, el libro cambió desde entonces'}</div>`);
    const pending = (p.quotes || []).filter(q => q.state === 'Pendiente' || q.state === 'Pedido').length;
    const groups = Object.entries(FIXES).map(([k, f]) => `<label class="check"><input type="checkbox" data-fixkind="${k}" ${pick[k] ?? f[2] ? 'checked' : ''}> ${k}</label>`).join('');
    const s = api.settings, cost = s.cost || { fixed: 1, page: .012 };
    return `<h3>Arreglar en grupo</h3><div class="cols">${groups}</div><div class="row"><button class="primary" data-rv="fix">Arreglar lo marcado</button>${undoBar(p)}</div>
      <h3>Accesibilidad</h3>${access.length ? fold('Para mejorar', access) : '<p>Imágenes, tablas y títulos en orden.</p>'}
      <h3>Riesgos al imprimir</h3>${print.length ? fold('Para mirar', print) : '<p>No veo riesgos.</p>'}${pending ? `<div class="note">${pending} permisos de citas sin resolver</div>` : ''}
      ${old.length ? `<h3>Tus exportaciones</h3>${old.join('')}` : ''}
      <h3>Simular una tirada</h3><div class="cols"><label class="field">Ejemplares<input type="number" min="1" data-run="copies" value="${s.copies || 100}"></label><label class="field">Coste fijo por ejemplar (€)<input type="number" step="0.1" data-run="fixed" value="${cost.fixed}"></label><label class="field">Coste por página (€)<input type="number" step="0.001" data-run="page" value="${cost.page}"></label></div><div id="runout">${runText(pages)}</div>`;
  }
  return { views, click, input, extra };
}
