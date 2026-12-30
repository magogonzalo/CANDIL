import { Plugin } from '@tiptap/pm/state';
import { createStore } from './store.js';
import { Editor, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle, FontFamily } from '@tiptap/extension-text-style';
import * as io from './io.js';
import { createModes } from './modes.js';
import { FONTS, HANDS, PAGES, fontOptions, pageOptions } from './fonts.js';
import * as spell from './spell.js';
import * as drive from './drive.js';
import * as covers from './cover.js';
import * as library from './library.js';
import * as printer from './print.js';
import { createBoard, split } from './board.js';
import { createStage } from './stage.js';
import { Reading, createReader, createDictation } from './voice.js';
import { createBackups } from './backup.js';
import { Format } from './format.js';
import { createSheet } from './sheet.js';
import { createInk } from './ink.js';
import { Cues, CUES, SAMPLE, sampleWords, seconds, clock } from './cues.js';
import { createShow, sheetDoc } from './show.js';
import { createTour } from './tour.js';
import { createStudio, applyLook } from './studio.js';
import { createAmbient } from './ambient.js';
import { createWriting } from './writing.js';
import { createDesk } from './desk.js';
import { createBook3d } from './book3d.js';
import { createInsights } from './insights.js';
import { createPro } from './pro.js';
import { Footnote } from './footnote.js';
import { Rich, BOXES, findUp, transpose, highlight, readImage } from './rich.js';
import { createHelp, opening } from './help.js';
import { createPress, indexPages } from './press.js';
import { fingerprint } from './review.js';
import * as ex from './exchange.js';
import { applyTheme } from './look.js';
import { createLock } from './lock.js';
import { diff } from './pro.js';
import { cleanDesign } from './design.js';
import { watchDevice, compact } from './device.js';
import { synonyms, sameCase } from './synonyms.js';

const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const words = s => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
const today = () => new Date().toLocaleDateString('sv');
// cada cambio produce un documento nuevo, así que la cuenta se recuerda por objeto
let counts = new WeakMap(), times = new WeakMap(), timesKey = '';
const docWords = d => { let n = counts.get(d); if (n === undefined) counts.set(d, n = words(io.blocksText(d).join(' '))); return n; };
const docSeconds = (d, script, wpm) => {
  const key = `${script}|${wpm}`;
  if (key !== timesKey) { times = new WeakMap(); timesKey = key; }
  let n = times.get(d); if (n === undefined) times.set(d, n = seconds(d, script, wpm)); return n;
};

/* ───── Guardado (IndexedDB) ───── */
let dbP;
const db = () => dbP ||= new Promise((res, rej) => {
  const r = indexedDB.open('candil', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const idb = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error || new Error('guardado abortado')); }); };

const store = createStore(db);

let state, editor, modes, saveTimer, lastCount = 0, loading = false;
const proj = () => state.projects.find(p => p.id === state.current);
const chap = () => proj().chapters.find(c => c.id === proj().chapter) || proj().chapters[0];
const isScript = () => proj().type === 'guion';

function persist(now) {
  clearTimeout(saveTimer);
  $('#saved').textContent = 'Guardando…';
  const run = () => store.write(state)
    .then(() => $('#saved').textContent = 'Guardado')
    .catch(() => $('#saved').textContent = 'No se pudo guardar: haz una copia del proyecto');
  if (now) run(); else saveTimer = setTimeout(run, 500);
}

const emptyDoc = script => ({ type: 'doc', content: [{ type: 'paragraph', ...(script ? { attrs: { el: 'scene' } } : {}) }] });
const PART = { guion: 'Secuencia', libro: 'Capítulo', cuaderno: 'Nota', folios: 'Folio' };
const newChapter = (script, n, type) => ({ id: uid(), title: `${PART[type || (script ? 'guion' : 'libro')]} ${n}`, synopsis: '', status: 'Borrador', doc: emptyDoc(script), versions: [] });
function newProject(type, title, color) {
  const script = type === 'guion', c = newChapter(script, 1, type);
  const base = { id: uid(), type, title, author: '', indent: type === 'libro', goal: 0, lang: 'es', cards: [], chapters: [c], chapter: c.id, cover: covers.normalize({ color, frame: type === 'libro' || type === 'guion' ? 'doble' : 'simple' }) };
  if (script) return { ...base, page: 'A4', font: 'Courier Prime', size: 12 };
  if (type === 'cuaderno') return { ...base, page: 'A5', font: 'Caveat', size: 16, ruling: 'rayado' };
  return { ...base, page: type === 'folios' ? 'A4' : 'A5', font: 'EB Garamond', size: 13 };
}

/* ───── Editor: formato de guion ───── */
const ELS = { scene: 'Escena', action: 'Acción', character: 'Personaje', parenthetical: 'Acotación', dialogue: 'Diálogo', transition: 'Transición' };
const NEXT = { scene: 'action', action: 'action', character: 'dialogue', parenthetical: 'dialogue', dialogue: 'character', transition: 'scene' };
const CYCLE = ['action', 'character', 'parenthetical', 'dialogue', 'transition', 'scene'];
const curPara = () => { const { $head } = editor.state.selection; return $head.parent.type.name === 'paragraph' ? $head.parent : null; };
const setEl = el => editor.chain().focus().updateAttributes('paragraph', { el }).run();

let noDelete = false;
const Forward = Extension.create({
  name: 'forward',
  addProseMirrorPlugins: () => [new Plugin({ filterTransaction: (tr, old) => !noDelete || !tr.docChanged || !!tr.getMeta('preventUpdate') || tr.doc.textContent.length >= old.doc.textContent.length })],
});
const Script = Extension.create({
  name: 'script', priority: 1000,
  addGlobalAttributes: () => [{ types: ['paragraph'], attributes: {
    el: { default: null, parseHTML: e => e.getAttribute('data-el'), renderHTML: a => a.el ? { 'data-el': a.el } : {} },
    // resumen y estado de la escena en el tablero: viven en su encabezado
    syn: { default: null, keepOnSplit: false, parseHTML: e => e.getAttribute('data-syn'), renderHTML: a => a.syn ? { 'data-syn': a.syn } : {} },
    labels: { default: null, keepOnSplit: false, parseHTML: e => e.getAttribute('data-labels'), renderHTML: a => a.labels ? { 'data-labels': a.labels } : {} },
    tag: { default: null, keepOnSplit: false, parseHTML: e => e.getAttribute('data-tag'), renderHTML: a => a.tag ? { 'data-tag': a.tag } : {} },
  } }],
  addKeyboardShortcuts() {
    const cycle = d => () => {
      if (!isScript()) return false;
      if (d > 0 && acceptSuggestion()) return true;
      const el = curPara()?.attrs.el || 'action';
      setEl(CYCLE[(CYCLE.indexOf(el) + d + CYCLE.length) % CYCLE.length]);
      return true;
    };
    return {
      Tab: cycle(1), 'Shift-Tab': cycle(-1),
      Enter: () => {
        const p = isScript() && curPara();
        if (!p) return false;
        const el = p.attrs.el || 'action';
        if (!p.content.size && el !== 'action') return setEl('action');
        const { $head } = editor.state.selection;
        const atEnd = $head.parentOffset === p.content.size;
        return editor.chain().splitBlock().updateAttributes('paragraph', { el: atEnd ? NEXT[el] : el }).run();
      },
    };
  },
});

let options = [];
let board, stage, reader, dictation, backups, sheet, showPanel, tour, studio, desk, book3d, insights, pro;
let help, press;
const ambient = createAmbient(() => idb('readonly', s => s.get('music')).catch(() => null));
let lock = null;
// hay cambios escritos desde el último toque al disquete
let dirty = false;
function setDirty(v) { dirty = v; document.querySelectorAll('.floppy').forEach(b => b.classList.toggle('dirty', v)); }
function hideSuggest() { options = []; issue = null; $('#suggest').hidden = true; }
function suggest() {
  if (mention()) return;
  const p = isScript() && curPara(), el = p && p.attrs.el;
  if (!p || (el !== 'character' && el !== 'scene') || !p.textContent || !editor.isFocused) return hideSuggest();
  const typed = p.textContent.toLocaleUpperCase('es');
  const all = new Set(el === 'scene' ? ['INT. ', 'EXT. '] : proj().cards.filter(c => c.kind === 'Personaje').map(c => c.name.toLocaleUpperCase('es')));
  const here = editor.state.selection.$head.before();
  const add = (n, pos) => { if (n.attrs?.el === el && pos !== here) { const t = io.plain(n.toJSON ? n.toJSON() : n).trim().toLocaleUpperCase('es'); if (t) all.add(t); } };
  editor.state.doc.forEach(add);
  proj().chapters.forEach(c => c.id !== chap().id && (c.doc.content || []).forEach(n => add(n, -1)));
  options = [...all].filter(o => o.startsWith(typed) && o !== typed).slice(0, 5);
  if (!options.length) return hideSuggest();
  issue = null;
  showOptions();
}
function showOptions() {
  const box = $('#suggest'), c = editor.view.coordsAtPos(editor.state.selection.head);
  box.innerHTML = options.map((o, i) => `<button data-i="${i}">${esc(o)}${i ? '' : '  ⇥'}</button>`).join('');
  box.style.left = Math.min(c.left, innerWidth - 230) + 'px';
  box.style.top = (['focus', 'manu'].includes(modes.mode) ? c.top - 8 - options.length * 36 : c.bottom + 4) + 'px';
  box.hidden = false;
}
// «@Mar» ofrece las fichas y deja el nombre enlazado
let at = null;
function mention() {
  at = null;
  const { $head, empty } = editor.state.selection;
  if (!empty || !editor.isFocused) return false;
  const m = $head.parent.textBetween(0, $head.parentOffset, null, ' ').match(/(?<![\p{L}\p{N}.])@([\p{L}\p{N} ]{0,24})$/u);
  if (!m) return false;
  const q = m[1].toLocaleLowerCase('es'), cards = (proj().cards || []).filter(c => c.name.trim() && c.name.toLocaleLowerCase('es').startsWith(q)).slice(0, 5);
  if (!cards.length) return false;
  at = { from: $head.pos - m[0].length, to: $head.pos, cards };
  options = cards.map(c => c.name); issue = null;
  showOptions();
  return true;
}
function acceptSuggestion(i = 0) {
  if (!options[i]) return false;
  if (at) {
    const c = at.cards[i];
    editor.chain().focus().insertContentAt({ from: at.from, to: at.to }, [{ type: 'text', text: c.name, marks: [{ type: 'cardlink', attrs: { id: c.id } }] }]).run();
    at = null; hideSuggest();
    return true;
  }
  const { $head } = editor.state.selection;
  editor.chain().focus().insertContentAt({ from: $head.start(), to: $head.end() }, { type: 'text', text: options[i] }).run();
  hideSuggest();
  return true;
}

// Atajos al escribir: -- da raya de diálogo; INT./EXT. marcan escena; ( abre acotación
function onText(view, from, to, text) {
  const { $from } = view.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  // sin numeración automática, «1. » se queda como texto
  if (!state.settings.autonum && text === ' ' && /^(\d+\.|[-*+])$/.test(before)) { view.dispatch(view.state.tr.insertText(' ', from, to)); return true; }
  if (text === '-' && before.endsWith('-')) { view.dispatch(view.state.tr.insertText('—', from - 1, to)); return true; }
  if (isScript() && $from.parent.type.name === 'paragraph') {
    const el = $from.parent.attrs.el;
    if (text === ' ' && /^(int|ext)\.$/i.test(before) && el !== 'scene') setTimeout(() => setEl('scene'));
    if (text === '(' && !before && el === 'dialogue') setTimeout(() => setEl('parenthetical'));
  }
  return false;
}

/* ───── Pantalla ───── */
function loadChapter() {
  reader?.stop(); dictation?.stop();
  loading = true;
  const p = proj(), c = chap();
  p.chapter = c.id;
  document.body.classList.toggle('script', isScript());
  document.body.dataset.ruling = p.type === 'cuaderno' ? p.ruling || 'rayado' : '';
  $('#paper').classList.toggle('indent', !isScript() && p.indent);
  document.documentElement.style.setProperty('--doc-font', `"${p.font}"`);
  document.documentElement.style.setProperty('--doc-size', p.size + 'pt');
  editor.commands.setContent(c.doc, { emitUpdate: false });
  // historial de deshacer limpio en cada capítulo
  const st = editor.state.constructor.create({ doc: editor.state.doc, plugins: editor.state.plugins });
  editor.view.updateState(st);
  editor.view.dom.lang = p.lang;
  lastCount = docWords(c.doc);
  applyColumns();
  loading = false;
  hideSuggest();
  renderAll();
  showResume(); renderCtx();
  $('#scroll').scrollTop = 0;
  if (modes) { modes.refresh(); scheduleSpell(100); }
}

function renderNav() {
  const p = proj();
  $('#chapters').innerHTML = p.chapters.map(c => {
    const sub = isScript() ? io.blocksText(c.doc).find(Boolean) : c.synopsis;
    return `<li tabindex="0" data-id="${c.id}" class="${c.id === p.chapter ? 'on' : ''}">${esc(c.title)}<small>${docWords(c.doc)} palabras · ${esc(c.status)}${sub ? ' · ' + esc(sub) : ''}</small></li>`;
  }).join('');
}

function renderStats() {
  const p = proj(), total = p.chapters.reduce((n, c) => n + docWords(c.doc), 0);
  const day = Math.max(0, state.log[today()] || 0), goal = state.settings.daily;
  const pages = isScript() ? Math.max(1, Math.round(total / 180)) : Math.max(1, Math.ceil(total / 280));
  const wpm = state.settings.wpm, script = isScript();
  const here = docSeconds(chap().doc, script, wpm), all = p.chapters.reduce((n, c) => n + docSeconds(c.doc, script, wpm), 0);
  $('#stats').innerHTML = `<button data-act="pace" title="Duración dicho en voz alta. Toca para ajustar tu ritmo">⏱ ${clock(here)}${p.chapters.length > 1 ? ` de ${clock(all)}` : ''} en voz alta</button><span>${docWords(chap().doc)}${+chap().goal ? ` de ${+chap().goal}` : ''} en esta parte</span><span>${total.toLocaleString('es')} en total</span>
    <span>≈ ${pages} pág.</span>
    <span>Hoy ${day}/${goal}<span class="bar"><b style="width:${Math.min(100, day / goal * 100)}%"></b></span></span>`;
  $('#fwords').textContent = `${docWords(chap().doc)} palabras · hoy ${day}`;
}

function renderTools() {
  const p = curPara(), a = editor.isActive.bind(editor);
  document.querySelectorAll('#tools [data-mark]').forEach(b => b.classList.toggle('on', a(b.dataset.mark)));
  document.querySelectorAll('#tools [data-align]').forEach(b => b.classList.toggle('on', a({ textAlign: b.dataset.align })));
  $('#cue').value = '';
  $('#block').hidden = isScript(); $('#element').hidden = !isScript(); $('#booktools').hidden = isScript();
  $('#block').value = a('heading', { level: 1 }) ? 'h1' : a('heading', { level: 2 }) ? 'h2' : a('blockquote') ? 'quote' : 'p';
  $('#element').value = p?.attrs.el || 'action';
  $('#font').value = editor.getAttributes('textStyle').fontFamily?.replace(/"/g, '') || proj().font;
  $('#page').value = proj().page;
  $('#font').disabled = isScript();
}

let figures;
function scheduleFigures() { clearTimeout(figures); figures = setTimeout(() => { renderStats(); renderNav(); }, 250); }
function renderAll() { counts = new WeakMap(); times = new WeakMap(); $('#ptitle').value = proj().title; renderNav(); renderStats(); renderTools(); renderSide(); }

/* ───── Panel lateral ───── */
let tab = null;
function openSide(t) { tab = t; $('main').classList.toggle('side-open', !!t); if (t && compact()) $('main').classList.add('nav-closed'); renderSide(); if (!t) highlight(editor, ''); }
function renderSide() {
  if (!tab) return;
  const p = proj(), c = chap();
  const tabs = [['notas', 'Notas'], ['fichas', 'Fichas'], ['buscar', 'Buscar'], ['corrector', 'Corrector'], ['versiones', 'Versiones'], ['ajustes', 'Ajustes']];
  let h = `<div class="tabs">${tabs.map(([k, v]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${v}</button>`).join('')}<button data-tab="">Cerrar</button></div>`;
  if (tab === 'notas') h += `
    <label class="field">Título de esta parte<input data-c="title" value="${esc(c.title)}"></label>
    <label class="field">Estado<select data-c="status">${['Idea', 'Borrador', 'Revisando', 'Terminado'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="field">Punto de vista<input data-c="pov" value="${esc(c.pov || '')}" placeholder="Quién narra esta parte"></label>
    <label class="field">Meta de palabras de esta parte<input data-c="goal" type="number" min="0" step="100" value="${esc(c.goal || '')}"></label>
    <label class="field">Sinopsis<textarea data-c="synopsis" rows="4">${esc(c.synopsis)}</textarea></label>
    <label class="field">Notas de edición<textarea data-c="notes" rows="9">${esc(c.notes)}</textarea></label>`;
  if (tab === 'fichas') h += `<div class="dfoot" style="margin:0 0 8px;justify-content:flex-start">${['Personaje', 'Lugar', 'Idea'].map(k => `<button data-add="${k}">+ ${k}</button>`).join('')}</div>` +
    (p.cards.map(k => `<div class="card" data-card="${k.id}"><input data-k="name" placeholder="Nombre del ${k.kind.toLowerCase()}" value="${esc(k.name)}"><textarea data-k="text" rows="3" placeholder="Rasgos, historia, detalles">${esc(k.text)}</textarea><button data-del="${k.id}">Borrar ficha</button></div>`).join('') || '<p>Crea fichas de personajes y lugares para tenerlas a mano mientras escribes.</p>');
  if (tab === 'buscar') h += `<label class="field">Buscar en todo el proyecto<input id="q"></label><label class="field">Reemplazar por<input id="rep"></label><button id="repall">Reemplazar todo</button><div id="hits"></div>`;
  if (tab === 'versiones') h += `<button data-snap class="primary">Guardar versión de esta parte</button>` +
    (c.versions.map((v, i) => `<div class="card"><b>${new Date(v.t).toLocaleString('es')}</b><p>${esc(io.blocksText(v.doc).join(' ').slice(0, 140))}</p><button data-restore="${i}">Restaurar</button></div>`).join('') || '<p>Guarda una versión antes de reescribir. Siempre podrás volver.</p>');
  if (tab === 'ajustes') h += `
    <label class="field">Autor<input data-p="author" value="${esc(p.author)}"></label>
    <label class="field">Letra del documento<select data-p="font" ${isScript() ? 'disabled' : ''}>${fontOptions().replace(`value="${p.font}"`, `value="${p.font}" selected`)}</select></label>
    <label class="field">Tamaño de página<select data-p="page">${pageOptions().replace(`value="${p.page}"`, `value="${p.page}" selected`)}</select></label>
    <button data-custom>Personalizar la tapa</button><button data-backups>Copias de seguridad</button>
    ${p.type === 'cuaderno' ? `<label class="field">Hoja del cuaderno<select data-p="ruling">${Object.entries(RULINGS).map(([k, v]) => `<option value="${k}" ${p.ruling === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
    <label class="field">Empezar en la biblioteca<select data-s="library"><option value="1" ${state.settings.library ? 'selected' : ''}>Sí</option><option value="" ${state.settings.library ? '' : 'selected'}>No</option></select></label>
    <label class="field">Tamaño (pt)<input type="number" min="9" max="24" data-p="size" value="${p.size}" ${isScript() ? 'disabled' : ''}></label>
    <label class="field">Sangría en la primera línea<select data-p="indent"><option value="1" ${p.indent ? 'selected' : ''}>Sí</option><option value="" ${p.indent ? '' : 'selected'}>No</option></select></label>
    <label class="field">Idioma del corrector<select data-p="lang"><option value="es" ${p.lang === 'es' ? 'selected' : ''}>Español</option><option value="en" ${p.lang === 'en' ? 'selected' : ''}>English</option></select></label>
    <label class="field">Meta diaria de palabras<input type="number" min="50" step="50" data-s="daily" value="${state.settings.daily}"></label>
    <h3>Google Drive</h3>
    <p class="hint">Tus proyectos se guardan en una carpeta «Candil» de tu Drive. La app solo ve los archivos que ella crea.</p>
    <button data-drive="connect" class="primary">${state.google?.on ? 'Sincronizar ahora' : 'Continuar con Google'}</button>
    ${state.google?.on ? '<button data-drive="off">Desconectar este equipo</button>' : ''}
    <details ${!window.CandilAndroid && !drive.clientId(state.settings) ? 'open' : ''}><summary>Activar el acceso (solo para quien publica la app)</summary>
    <p class="hint">Se hace una vez, en console.cloud.google.com: crea un proyecto, activa «Google Drive API» y publica la pantalla de consentimiento (usuarios externos).</p>
    ${window.CandilAndroid ? `<p class="hint">En «Clientes», crea uno de tipo «Android» con estos dos datos:<br>Paquete: <b class="sel">com.candil.escritura</b><br>SHA-1: <b class="sel">38:A9:5F:B4:E1:61:5F:4E:21:91:7E:18:B4:2F:2E:75:FE:48:FC:54</b></p>
    <details><summary>Alternativa: entrar con un código</summary>
    <label class="field">ID de cliente «TV y entrada limitada»<input data-s="gAndroid" value="${esc(state.settings.gAndroid)}" placeholder="…apps.googleusercontent.com"></label>
    <label class="field">Secreto de ese cliente<input data-s="gSecret" value="${esc(state.settings.gSecret)}"></label></details>`
    : `<p class="hint">En «Clientes», crea uno de tipo «Aplicación web». En orígenes de JavaScript añade http://127.0.0.1:47821 y, si publicas el HTML en una web, también esa dirección.</p>
    <label class="field">ID de ese cliente<input data-s="gWeb" value="${esc(state.settings.gWeb)}" placeholder="…apps.googleusercontent.com"></label>`}
    </details>`;
  if (tab === 'corrector') h += `
    <label class="field">Corrector<select data-s="spell"><option value="1" ${state.settings.spell ? 'selected' : ''}>Activado</option><option value="" ${state.settings.spell ? '' : 'selected'}>Desactivado</option></select></label>
    <label class="field">Aceptar voseo (tenés, mirá, ponele)<select data-s="voseo"><option value="1" ${state.settings.voseo ? 'selected' : ''}>Sí</option><option value="" ${state.settings.voseo ? '' : 'selected'}>No</option></select></label>
    <button data-grammar>Revisar gramática en línea</button>
    <p class="hint">Ese botón envía el texto de esta parte a LanguageTool por internet. La ortografía y los avisos de estilo funcionan sin conexión.</p>
    <div id="issues"></div>`;
  $('#side').innerHTML = h;
  if (tab !== 'buscar') highlight(editor, '');
  if (tab === 'corrector') renderIssues();
}

function search() {
  const q = $('#q').value.toLocaleLowerCase('es'), out = [];
  if (q.length > 1) for (const c of proj().chapters) io.blocksText(c.doc).forEach(line => {
    const i = line.toLocaleLowerCase('es').indexOf(q);
    if (i >= 0 && out.length < 60) out.push(`<div class="card hit" data-hit="${c.id}"><b>${esc(c.title)}</b><p>${esc(line.slice(Math.max(0, i - 30), i))}<mark>${esc(line.slice(i, i + q.length))}</mark>${esc(line.slice(i + q.length, i + q.length + 50))}</p></div>`);
  });
  highlight(editor, q);
  $('#hits').innerHTML = out.join('') || (q.length > 1 ? '<p>Sin resultados.</p>' : '');
}
function goTo(chapterId, q) {
  proj().chapter = chapterId; loadChapter();
  const low = q.toLocaleLowerCase('es'); let found = null;
  editor.state.doc.descendants((n, pos) => { if (!found && n.isText) { const i = n.text.toLocaleLowerCase('es').indexOf(low); if (i >= 0) found = { from: pos + i, to: pos + i + q.length }; } });
  if (found) editor.chain().focus().setTextSelection(found).scrollIntoView().run();
  if (compact()) openSide(null);
}
function replaceAll() {
  const q = $('#q').value, r = $('#rep').value;
  if (!q) return;
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  let n = 0;
  const walk = x => {
    if (x.text) x.text = x.text.replace(re, () => (n++, r));
    if (x.content) { x.content.forEach(walk); x.content = x.content.filter(y => y.type !== 'text' || y.text); }
  };
  proj().chapters.forEach(c => { if (io.blocksText(c.doc).some(l => l.match(re))) snapshot(c); walk(c.doc); });
  persist(); loadChapter(); toast(`${n} cambios. La versión anterior quedó en Versiones.`);
}
function snapshot(c) { c.versions.unshift({ t: Date.now(), doc: structuredClone(c.doc) }); c.versions.length = Math.min(c.versions.length, 20); }

/* ───── Corrector ───── */
let spellTimer, spellRun = 0, issue = null, grammarList = [];
function scheduleSpell(ms = 700) { clearTimeout(spellTimer); spellTimer = setTimeout(runSpell, ms); }
async function runSpell() {
  const on = state.settings.spell, run = ++spellRun, doc = editor.state.doc;
  editor.view.dom.spellcheck = !on;
  if (!on) { spell.paint(editor.view, []); return renderIssues(); }
  try {
    const found = await spell.findIssues(doc, { lang: proj().lang, voseo: state.settings.voseo, dictionary: state.settings.dictionary });
    if (run !== spellRun || doc !== editor.state.doc) return scheduleSpell();
    const head = editor.state.selection.head;
    spell.paint(editor.view, [...found.filter(i => !(i.to === head && i.kind === 'spell')), ...grammarList]);
    renderIssues();
  } catch (e) { console.error(e); editor.view.dom.spellcheck = true; }
}
function renderIssues() {
  const box = $('#issues');
  if (!box) return;
  const list = state.settings.spell ? spell.issuesOf(editor.state).slice(0, 60) : [];
  box.innerHTML = list.map(i => `<div class="card hit" data-iss="${i.from}"><b>${esc(i.word.trim() || '␣')}</b><p>${esc(i.msg)}</p></div>`).join('') || `<p>${state.settings.spell ? 'Sin avisos en esta parte.' : ''}</p>`;
}
async function showIssue(i) {
  const box = $('#suggest'), dom = editor.view.dom;
  hideSuggest(); issue = i;
  const place = () => {
    const c = editor.view.coordsAtPos(i.from);
    box.style.left = Math.max(8, Math.min(c.left, innerWidth - 270)) + 'px';
    box.style.top = (c.bottom + box.offsetHeight + 8 > innerHeight ? c.top - box.offsetHeight - 6 : c.bottom + 4) + 'px';
  };
  const draw = list => {
    box.innerHTML = `<small>${esc(i.msg)}</small>` + list.map(w => `<button data-fix="${esc(w)}">${esc(w.trim() || (w ? '␣' : 'Quitar'))}</button>`).join('') +
      (i.kind === 'spell' ? '<button data-learn>Añadir a mi diccionario</button>' : '');
    box.hidden = false; place();
  };
  draw(i.fix || []);
  if (i.kind === 'spell') { const list = await spell.suggestions(i.word, proj().lang); if (issue === i) draw(list); }
}
function applyIssue(b) {
  if (b.dataset.fix !== undefined) editor.chain().focus().insertContentAt({ from: issue.from, to: issue.to }, b.dataset.fix ? { type: 'text', text: b.dataset.fix } : '').run();
  else { state.settings.dictionary.push(issue.word); persist(); }
  grammarList = [];
  hideSuggest(); scheduleSpell(50);
}
async function checkGrammar() {
  toast('Revisando con LanguageTool…');
  try {
    grammarList = await spell.grammar(editor.state.doc, proj().lang);
    state.settings.spell = true;
    toast(grammarList.length ? `${grammarList.length} avisos de gramática` : 'LanguageTool no encontró problemas');
    runSpell();
  } catch (e) { toast('No se pudo revisar: comprueba la conexión. ' + e.message); }
}

/* ───── Biblioteca y tapas ───── */
const RULINGS = { rayado: 'Rayada', cuadriculado: 'Cuadriculada', punteado: 'Punteada', liso: 'Lisa' };
const placeholder = p => p.title === 'Mi primer libro' && !p.sync && !p.author && !p.chapters.some(c => docWords(c.doc));
const projectWords = p => p.chapters.reduce((n, c) => n + docWords(c.doc), 0);
function showLibrary() {
  reader.stop(); dictation.stop(); sheet.close(); setDirty(false);
  if (modes.mode !== 'word') setMode('word');
  hideSuggest();
  $('#cover').hidden = true;
  library.render($('#library'), state.projects.filter(p => !placeholder(p)), projectWords);
  desk.render();
  $('#library').hidden = false;
}
const hideLibrary = () => { $('#library').hidden = true; editor.commands.focus(); offerTour(); };
// al principio solo una bienvenida; lo demás se explica al usarlo, y la guía completa está en «?»
function offerTour() {
  setTimeout(() => { if (!$('#dlg').open && !$('#library').hidden) help.welcome(); }, 350);
}
function startTour() {
  if (!$('#library').hidden) return tour.start('library');
  if (modes.mode !== 'word') setMode('word');
  openSide(null); tour.start('editor');
}

/* ───── Revisión: índice alfabético y registro de exportaciones ───── */
async function makeIndex(terms) {
  const p = proj(), title = 'Índice alfabético';
  p.chapters = p.chapters.filter(c => c.title !== title);
  try {
    const found = await indexPages(p, terms);
    if (!found.length) return toast('Ninguno de esos términos aparece en el libro');
    const para = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
    const c = newChapter(false, p.chapters.length + 1, p.type);
    c.title = title; c.doc = { type: 'doc', content: found.map(([t, pages]) => para(`${t}  …  ${pages.join(', ')}`)) };
    p.chapters.push(c);
    toast('Índice creado al final del libro');
  } catch (e) { console.error(e); toast('No se pudo crear: ' + e.message); }
  if (!p.chapters.some(c => c.id === p.chapter)) p.chapter = p.chapters[0].id;
  loadChapter(); persist(); scheduleSync();
}
const exported = (fmt, p = proj()) => { (p.exports ||= {})[fmt] = { t: Date.now(), h: fingerprint(p) }; persist(); };

/* ───── El libro impreso ───── */
async function bookPress(what) {
  if (what === 'wrap') return press.wrap();
  if (what === 'compare') return press.compare(d => { proj().design = d; persist(); scheduleSync(); toast('Estilo aplicado'); if (!$('#pro').hidden) openPage('design'); });
  toast('Preparando las páginas…');
  const p = proj(), page = PAGES[p.page] && p.page !== 'A4' ? p.page : '6x9';
  try {
    const r = await printer.compose(p, p.chapters, { ...printer.PRINT_DEFAULTS, paper: page, size: 0, spacing: 0, header: 'alt' }, null);
    press.preview(r.bytes);
  } catch (e) { console.error(e); toast('No se pudo preparar: ' + e.message); }
}

/* ───── Insertar: imágenes, tablas, bloques y comentarios ───── */
function insertDialog() {
  setMode('word');
  const boxes = isScript() ? '' : `<h4>Bloques especiales</h4><div class="grid">${Object.entries(BOXES).map(([k, v]) => `<button data-i="box:${k}">${v}</button>`).join('')}</div>`;
  dialog(`<h2>Insertar</h2><div class="grid"><button data-i="image">Imagen</button><button data-i="table">Tabla</button><button data-i="comment">Comentario</button></div>${boxes}<div class="dfoot"><button data-i="close">Cancelar</button></div>`, (b, d) => {
    const [kind, value] = (b.dataset.i || '').split(':');
    if (!kind) return;
    d.close();
    if (kind === 'image') $('#imgfile').click();
    else if (kind === 'table') editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    else if (kind === 'comment') addComment();
    else if (kind === 'box') setBox(value);
  });
}
function setBox(kind) {
  if (findUp(editor.state, 'box')) editor.chain().focus().updateAttributes('box', { kind }).run();
  else if (!editor.chain().focus().wrapIn('box', { kind }).run()) toast('Coloca el cursor en un párrafo suelto');
}
async function addImage(file) {
  try {
    const img = await readImage(file);
    editor.chain().focus().insertContent([{ type: 'image', attrs: { ...img, size: 'f' } }, { type: 'paragraph' }]).run();
  } catch (e) { toast(e.message); }
}
function renderCtx() {
  const bar = $('#ctx');
  if (!editor.isEditable) return void (bar.hidden = true);
  const img = editor.state.selection.node?.type.name === 'image' && editor.state.selection.node, box = findUp(editor.state, 'box');
  const b = (x, t, on) => `<button data-x="${x}" class="${on ? 'on' : ''}">${t}</button>`;
  let h = '';
  if (img) h = `<span>Imagen</span>${b('size:s', 'Pequeña', img.attrs.size === 's')}${b('size:m', 'Media', img.attrs.size === 'm')}${b('size:f', 'Ancho completo', img.attrs.size === 'f')}${b('alt', img.attrs.alt ? 'Descripción ✓' : 'Descripción')}${b('delimg', 'Quitar')}`;
  else if (editor.isActive('table')) h = `<span>Tabla</span>${b('row', '+ Fila')}${b('col', '+ Columna')}${b('delrow', '− Fila')}${b('delcol', '− Columna')}${b('deltable', 'Quitar tabla')}`;
  else if (box) h = `<select aria-label="Tipo de bloque">${Object.entries(BOXES).map(([k, v]) => `<option value="${k}" ${k === box.node.attrs.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>${box.node.attrs.kind === 'cancion' ? `<span class="hint">Acordes entre [ ]</span>${b('down', 'Tono −')}${b('up', 'Tono +')}` : ''}${b('unbox', 'Quitar bloque')}`;
  bar.hidden = !h;
  if (bar.innerHTML !== h) bar.innerHTML = h;
  const sel = bar.querySelector('select');
  if (sel) { sel.value = box.node.attrs.kind; sel.onchange = () => setBox(sel.value); }
}
function ctxAction(x) {
  if (!x) return;
  const [k, v] = x.split(':'), c = () => editor.chain().focus();
  if (k === 'alt') { const pos = editor.state.selection.from; return askText('Descripción de la imagen', editor.state.selection.node.attrs.alt || '', text => { c().setNodeSelection(pos).updateAttributes('image', { alt: text }).run(); }); }
  ({
    size: () => c().updateAttributes('image', { size: v }).run(), delimg: () => c().deleteSelection().run(),
    row: () => c().addRowAfter().run(), col: () => c().addColumnAfter().run(), delrow: () => c().deleteRow().run(), delcol: () => c().deleteColumn().run(), deltable: () => c().deleteTable().run(),
    down: () => transpose(editor, -1), up: () => transpose(editor, 1), unbox: () => c().lift('box').run(),
  })[k]?.();
  renderCtx();
}
function commentRanges(doc = editor.state.doc) {
  const out = new Map();
  doc.descendants((n, pos) => {
    const m = n.isText && n.marks.find(x => x.type.name === 'comment');
    if (!m) return;
    const c = out.get(m.attrs.id) || { id: m.attrs.id, text: m.attrs.text, from: pos, quote: '' };
    c.to = pos + n.nodeSize; c.quote += n.text; out.set(c.id, c);
  });
  return [...out.values()];
}
function addComment() {
  let { from, to, empty, $from } = editor.state.selection;
  if (empty) {
    // sin selección, se comenta la palabra donde está el cursor
    const t = $from.parent.textContent, o = $from.parentOffset;
    const a = t.slice(0, o).match(/[\p{L}\p{N}]*$/u)[0].length, z = t.slice(o).match(/^[\p{L}\p{N}]*/u)[0].length;
    from -= a; to += z;
  }
  if (from === to) return toast('Selecciona el texto que quieres comentar');
  askText('Comentario', '', text => { if (text) editor.chain().focus().setTextSelection({ from, to }).setMark('comment', { id: uid(), text }).setTextSelection(to).run(); });
}
function editComment(id) {
  const c = commentRanges().find(x => x.id === id);
  if (!c) return;
  const apply = text => {
    const type = editor.schema.marks.comment, tr = editor.state.tr.removeMark(c.from, c.to, type);
    if (text) tr.addMark(c.from, c.to, type.create({ id, text }));
    editor.view.dispatch(tr);
  };
  askText('Comentario', c.text, apply, () => apply(''));
}
function commentList() {
  const list = proj().chapters.flatMap(ch => commentRanges(editor.schema.nodeFromJSON(ch.doc)).map(c => ({ ...c, ch })));
  dialog(`<h2>Comentarios</h2>${list.map((c, i) => `<button class="comentario" data-g="${i}"><b>${esc(c.ch.title)}</b><q>${esc(c.quote.slice(0, 80))}</q><span>${esc(c.text)}</span></button>`).join('') || '<p>Todavía no hay comentarios. Selecciona un texto y usa «+ Insertar → Comentario».</p>'}<div class="dfoot"><button data-g="close" class="primary">Cerrar</button></div>`, (b, d) => {
    const g = b.dataset.g;
    if (g === undefined) return;
    d.close();
    const c = list[+g];
    if (!c) return;
    setMode('word'); proj().chapter = c.ch.id; loadChapter();
    const now = commentRanges().find(x => x.id === c.id);
    if (now) editor.chain().focus().setTextSelection({ from: now.from, to: now.to }).scrollIntoView().run();
  });
}
function askText(title, value, done, remove) {
  $('#dlg').close();
  dialog(`<h2>${title}</h2><textarea id="asktext" rows="4">${esc(value)}</textarea><div class="dfoot">${remove ? '<button data-a="del">Borrar</button>' : ''}<button data-a="no">Cancelar</button><button data-a="ok" class="primary">Guardar</button></div>`, (b, d) => {
    const a = b.dataset.a;
    if (!a) return;
    const text = $('#asktext').value.trim();
    d.close();
    if (a === 'ok') done(text); else if (a === 'del') remove();
  });
  $('#asktext').focus();
}

/* ───── Dónde lo dejé y vista de página ───── */
function editResume() {
  askText('Dónde lo dejé', proj().resume || '', text => { proj().resume = text; persist(); scheduleSync(); showResume(); });
}
function showResume() {
  const r = $('#resume'), note = proj().resume;
  r.hidden = !note;
  if (note) r.innerHTML = `<p><b>Lo dejaste aquí:</b> ${esc(note)}</p><button data-x="edit">Cambiar</button><button data-x="close" aria-label="Cerrar">✕</button>`;
}
function togglePageView() {
  const on = !document.body.classList.contains('pageview');
  if (on) { setMode('word'); sheet.close(); openSide(null); window.CandilAndroid?.hideKeyboard(); }
  document.body.classList.toggle('pageview', on);
  $('#paper').dataset.title = on && !isScript() ? chap().title : '';
  $('#pvexit').hidden = !on;
  editor.setEditable(!on, false);
  if (on) { editor.commands.blur(); $('#ctx').hidden = true; }
}

function showCover() {
  const c = $('#cover'), p = proj();
  c.className = ''; c.dataset.kind = p.type;
  covers.dress(c.querySelector('.hard'), p.cover);
  c.querySelector('h2').textContent = p.title || 'Sin título';
  c.querySelector('.sub').textContent = covers.normalize(p.cover).subtitle;
  c.querySelector('.who').textContent = p.author || '';
  $('#library').hidden = true;
  c.hidden = false;
  c.querySelector('.front').focus();
  const face = c.querySelector('.front');
  library.fitFace(face); document.fonts.ready.then(() => library.fitFace(face));
}
function openCover() {
  const c = $('#cover');
  if (c.classList.contains('open')) return;
  // los folios se abren como hoja suelta; lo demás, como libro
  setMode(proj().type === 'folios' ? 'word' : 'book');
  c.classList.add('open');
  setTimeout(() => { c.hidden = true; editor.commands.focus('end', { scrollIntoView: false }); offerTour(); }, 1700);
}
function openProject(id) { setDirty(false); state.current = id; loadChapter(); persist(); showCover(); }
function createProject(type, color, binding) {
  const p = newProject(type, library.KINDS[type].title, color);
  if (binding) p.cover = { ...covers.normalize(p.cover), binding };
  state.projects.push(p); openProject(p.id); scheduleSync();
}
function deleteProject() {
  confirmDialog(`¿Borrar «${proj().title}»? No se puede deshacer. Si dudas, guarda antes una copia desde Exportar.`, 'Borrar', () => {
    if (proj().sync) (state.deleted ||= {})[state.current] = proj().sync.rev;
    state.projects = state.projects.filter(p => p.id !== state.current);
    if (!state.projects.length) state.projects.push(newProject('libro', 'Mi primer libro'));
    state.current = state.projects[0].id; loadChapter(); persist(); scheduleSync(); showLibrary();
  });
}

function coverDialog() {
  const p = proj(), c = p.cover = covers.normalize(p.cover), d = $('#dlg');
  const options = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${Array.isArray(v) ? v[0] : v}</option>`).join('');
  d.close();
  dialog(`<h2>Personalizar la tapa</h2><div class="designer">
    <div class="preview"><div class="front face"><span class="frame"><h2></h2><span class="sub"></span><span class="who"></span></span></div><div class="spine book" aria-hidden="true">${library.spineHTML(p.title || 'Sin título')}</div></div>
    <div>
      <label class="field">Título<input data-t="title" value="${esc(p.title)}"></label>
      <label class="field">Subtítulo<input data-v="subtitle" value="${esc(c.subtitle)}"></label>
      <label class="field">Autor<input data-t="author" value="${esc(p.author)}"></label>
      <div class="swatches">${Object.entries(covers.COLORS).map(([k, v]) => `<button data-color="${k}" style="background:${k}" title="${v}" aria-label="${v}"></button>`).join('')}<input type="color" data-v="color" value="${c.color}" aria-label="Otro color"></div>
      <label class="field">Encuadernación<select data-v="binding">${options(covers.BINDINGS, c.binding)}</select></label>
      <label class="field">Acabado<select data-v="finish">${options(covers.FINISHES, c.finish)}</select></label>
      <label class="field">Color de las letras<select data-v="ink">${options(covers.INKS, c.ink)}</select></label>
      <label class="field">Tipografía de la tapa<select data-v="font">${covers.COVER_FONTS.map(f => `<option ${f === c.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
      <label class="field">Cantos (se ven en 3D)<select data-v="edges">${options(covers.EDGES, c.edges)}</select></label>
      <label class="field">Marco<select data-v="frame">${options(covers.FRAMES, c.frame)}</select></label>
      <label class="field">Imagen de tapa (opcional)<input type="file" accept="image/png,image/jpeg,image/webp" data-art></label>
      <button data-noart>Quitar imagen</button>
    </div></div>
    <div class="dfoot"><button data-ok class="primary">Listo</button></div>`,
    (b) => {
      if (b.dataset.color) { c.color = b.dataset.color; d.querySelector('[data-v=color]').value = c.color; paint(); }
      else if ('noart' in b.dataset) { c.image = ''; paint(); }
      else if ('ok' in b.dataset) d.close();
    });
  function paint() {
    const face = d.querySelector('.face');
    covers.dress(face, c);
    face.querySelector('h2').textContent = p.title || 'Sin título';
    face.querySelector('.sub').textContent = c.subtitle;
    face.querySelector('.who').textContent = p.author;
    const spine = d.querySelector('.preview .spine');
    covers.dress(spine, c); spine.querySelector('.t').textContent = p.title || 'Sin título'; library.fit(d); library.fitFace(face);
  }
  d.oninput = async e => {
    const t = e.target;
    if (t.dataset.v) c[t.dataset.v] = t.value;
    else if (t.dataset.t) { p[t.dataset.t] = t.value; $('#ptitle').value = p.title; }
    else if (t.dataset.art !== undefined && t.files[0]) {
      try { c.image = await covers.shrink(t.files[0]); } catch { toast('No se pudo leer esa imagen'); }
    } else return;
    paint();
  };
  d.onclose = () => { d.onclose = d.oninput = null; persist(); scheduleSync(); modes.refresh(); if (!$('#cover').hidden) showCover(); renderSide(); };
  paint();
}

/* ───── Imprimir ───── */
function printDialog() {
  const o = state.settings.print = { ...printer.PRINT_DEFAULTS, ...state.settings.print };
  const select = (key, label, map) => `<label class="field">${label}<select data-o="${key}">${Object.entries(map).map(([k, v]) => `<option value="${k}" ${String(o[key]) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
  let ready = null, run = 0;
  const d = $('#dlg');
  d.close();
  dialog(`<h2>Imprimir</h2><div class="cols">
    ${select('scope', 'Qué imprimir', { all: 'Todo', one: 'Solo esta parte' })}
    ${select('paper', 'Papel de la impresora', Object.fromEntries(Object.keys(PAGES).map(k => [k, PAGES[k][0]])))}
    ${select('layout', 'Distribución', { una: 'Una página por hoja', dos: 'Dos páginas por hoja', folleto: 'Folleto para doblar y coser' })}
    ${select('margin', 'Márgenes', { estrecho: 'Estrechos', normal: 'Normales', ancho: 'Anchos' })}
    ${select('size', 'Tamaño de letra', Object.fromEntries([0, 9, 10, 11, 12, 13, 14, 16, 18].map(n => [n, n ? n + ' pt' : 'La del estilo'])))}
    ${select('spacing', 'Interlineado', { 0: 'El del estilo', 1: 'Sencillo', 1.3: 'Cómodo', 1.6: '1,5 líneas', 2.1: 'Doble (para corregir)' })}
    ${select('numbers', 'Números de página', { bottom: 'Abajo al centro', top: 'Arriba a la derecha', none: 'Sin números' })}
    ${select('header', 'Encabezados', { '': 'Sin encabezado', 1: 'Título', alt: 'Autor y título alternados' })}
    ${select('cover', 'Portada', { titulo: 'Título y autor', color: 'La tapa a color', no: 'Sin portada' })}
    ${select('gutter', 'Margen extra de encuadernación', { 0: 'Ninguno', 6: '6 mm', 12: '12 mm' })}
    ${select('large', 'Edición en letra grande', { '': 'No', 1: 'Sí (16 pt o más)' })}
    ${select('odd', 'Capítulos', { '': 'En cualquier página', 1: 'Empiezan a la derecha' })}
    ${select('blank', 'Hojas en blanco al principio y al final', { 0: 'Ninguna', 1: '1', 2: '2' })}
    ${select('bleed', 'Sangrado para imprenta', { 0: 'Sin sangrado', 3.2: '3,2 mm' })}
    </div><p class="hint" id="pinfo">Calculando…</p>
    <div class="dfoot"><button data-x>Cerrar</button><button data-view>Ver páginas</button><button data-pdf>Guardar PDF</button><button data-print class="primary">Imprimir</button></div>`,
    (b) => {
      if ('x' in b.dataset) return d.close();
      if (!ready) return toast('Todavía estoy preparando las páginas');
      const name = io.nameFor(proj(), 'pdf');
      if ('view' in b.dataset) { const bytes = ready.bytes; d.close(); press.preview(bytes); }
      else if ('pdf' in b.dataset) { io.save(name, new Blob([ready.bytes], { type: 'application/pdf' })); toast('PDF guardado'); }
      else if ('print' in b.dataset) printer.send(ready.bytes, name);
    });
  async function compose() {
    const mine = ++run, p = proj();
    ready = null;
    $('#pinfo').textContent = 'Calculando…';
    for (const k of ['gutter', 'bleed', 'blank']) d.querySelector(`[data-o=${k}]`).disabled = o.layout !== 'una';
    try {
      const art = o.cover === 'color' ? await covers.coverImage(p) : null;
      const r = await printer.compose(p, o.scope === 'one' ? [chap()] : p.chapters, o, art);
      if (mine !== run || !$('#pinfo')) return;
      ready = r;
      $('#pinfo').textContent = `${r.pages} páginas en ${r.sheets} ${r.sheets === 1 ? 'hoja' : 'hojas'}. ` +
        (o.layout === 'folleto' ? 'En la impresora elige doble cara, voltear por el borde corto, tamaño real.' : o.layout === 'dos' ? 'Imprime en horizontal.' : 'Las copias y la doble cara se eligen en la ventana de la impresora.');
    } catch (e) { console.error(e); if (mine === run && $('#pinfo')) $('#pinfo').textContent = 'No se pudo preparar: ' + e.message; }
  }
  d.oninput = null;
  d.onchange = e => { const k = e.target.dataset.o; if (k) { o[k] = e.target.value; persist(); compose(); } };
  d.onclose = () => { d.onclose = d.onchange = null; run++; };
  compose();
}

function setMode(m) {
  hideSuggest(); modes.set(m); applySettings();
  // en concentración solo queda la máquina de escribir: también se ocultan las barras del teléfono
  window.CandilAndroid?.fullscreen?.(modes.mode === 'focus');
  if (m === 'focus') sheet.close();
}

/* ───── Tablero, escenario y voz ───── */
function openBoard() {
  reader.stop(); dictation.stop(); hideSuggest();
  if (modes.mode !== 'word') setMode('word');
  board.render();
  $('#board').hidden = false;
}
function closeBoard() { $('#board').hidden = true; editor.commands.focus(); }
const boardApi = {
  project: proj, snapshot, close: closeBoard, wpm: () => state.settings.wpm,
  changed() { loadChapter(); persist(); scheduleSync(); },
  add() {
    const p = proj();
    if (isScript()) {
      const c = p.chapters.at(-1), scene = { type: 'paragraph', attrs: { el: 'scene' }, content: [{ type: 'text', text: 'INT. NUEVA ESCENA' }] };
      const empty = !JSON.stringify(c.doc).includes('"text"');
      c.doc = { type: 'doc', content: [...(empty ? [] : c.doc.content), scene] };
    } else p.chapters.push(newChapter(false, p.chapters.length + 1, p.type));
    this.changed();
  },
  open({ c, i }) {
    const p = proj();
    p.chapter = p.chapters[isScript() ? c : i].id;
    closeBoard(); loadChapter(); persist();
    if (!isScript()) return;
    let n = -1, at = null;
    editor.state.doc.forEach((node, pos) => { if (node.attrs.el === 'scene' && ++n === i) at = pos + node.nodeSize - 1; });
    if (at !== null) editor.chain().focus().setTextSelection(at).scrollIntoView().run();
  },
};

function voiceUi(kind, s = {}) {
  const box = $('#voice'), reading = kind === 'read';
  document.querySelectorAll('[data-act=read]').forEach(b => b.classList.toggle('on', reading));
  document.querySelectorAll('[data-act=dictate]').forEach(b => b.classList.toggle('on', kind === 'dictate'));
  box.hidden = !kind;
  if (reading) box.innerHTML = `<button data-v="back" aria-label="Frase anterior">⏮</button><button data-v="pause">${s.paused ? 'Seguir' : 'Pausa'}</button><button data-v="next" aria-label="Frase siguiente">⏭</button>
    <select aria-label="Velocidad">${[0.8, 1, 1.2, 1.5].map(v => `<option value="${v}" ${v === s.rate ? 'selected' : ''}>${v}×</option>`).join('')}</select><button data-v="stop">Detener</button>`;
  else if (kind === 'dictate') box.innerHTML = `<i class="rec"></i><span>${esc(s.partial || 'Te escucho. Di «punto», «coma» o «nuevo párrafo».')}</span><button data-v="stop">Terminar</button>`;
}

/* ───── Marcas, ritmo y escaleta ───── */
function insertCue(kind) {
  const withText = ['OBJETO', 'MÚSICA', 'LUZ'].includes(kind);
  editor.chain().focus().insertContent({ type: 'text', text: withText ? `[${kind}: ]` : `[${kind}] ` }).run();
  if (withText) editor.commands.setTextSelection(editor.state.selection.head - 1);
}

function paceDialog(done) {
  const s = state.settings;
  let t0 = 0;
  $('#dlg').close();
  dialog(`<h2>Tu ritmo al hablar</h2><p class="hint">Con él calculo cuánto dura cada texto. En los guiones cuenta el diálogo y las pausas; en lo demás, todo menos los títulos.</p>
    <label class="field">Palabras por minuto<input type="number" id="wpm" min="60" max="260" value="${s.wpm}"></label>
    <p class="hint">Para medirlo, toca «Empezar», lee esto en voz alta como en una función y toca «Terminé».</p>
    <p class="sample">${esc(SAMPLE)}</p>
    <div class="dfoot"><button data-m>Empezar</button><button data-x class="primary">Listo</button></div>`,
    (b, d) => {
      if ('x' in b.dataset) return d.close();
      if (!t0) { t0 = performance.now(); b.textContent = 'Terminé'; return; }
      const min = (performance.now() - t0) / 60000, got = Math.round(sampleWords / min);
      t0 = 0; b.textContent = 'Medir otra vez';
      if (got < 60 || got > 260) return toast('Esa medida no parece real. Lee el texto entero en voz alta.');
      $('#wpm').value = s.wpm = got; persist(); renderStats(); toast(`Tu ritmo: ${got} palabras por minuto`);
    });
  const d = $('#dlg');
  d.onchange = null;
  d.oninput = e => { const v = +e.target.value; if (e.target.id === 'wpm' && v >= 60 && v <= 260) { s.wpm = v; persist(); renderStats(); } };
  d.onclose = () => { d.onclose = d.oninput = null; done?.(); };
}

function openShow() {
  reader.stop(); dictation.stop(); sheet.close(); hideSuggest(); editor.commands.blur();
  if (modes.mode !== 'word') setMode('word');
  showPanel.render();
  $('#show').hidden = false;
}
const linesOf = doc => io.blocksText(doc);
// cierra lo que esté encima antes de abrir una pantalla completa
function quiet() { reader.stop(); dictation.stop(); sheet.close(); hideSuggest(); editor.commands.blur(); window.CandilAndroid?.hideKeyboard(); }
function openInsights() { quiet(); if (modes.mode !== 'word') setMode('word'); insights.open(); }
function closeInsights() { $('#insights').hidden = true; if ($('#library').hidden) editor.commands.focus(); }

// el capítulo se parte por donde está el cursor
function splitChapter() {
  const p = proj(), c = chap(), doc = editor.state.doc, at = editor.state.selection.from;
  const before = doc.cut(0, at), after = doc.cut(at);
  if (!before.textContent.trim() || !after.textContent.trim()) return toast('Pon el cursor donde quieras cortar, con texto antes y después');
  snapshot(c);
  const next = newChapter(isScript(), p.chapters.length + 1, p.type);
  c.doc = before.toJSON(); next.doc = after.toJSON();
  p.chapters.splice(p.chapters.indexOf(c) + 1, 0, next);
  p.chapter = next.id; loadChapter(); persist(); scheduleSync();
  toast('Dividido en dos partes. La anterior guardó una versión');
}
function quickNote() {
  const c = chap();
  dialog(`<h2>Nota rápida</h2><p class="hint">Se guarda en las notas de «${esc(c.title)}».</p><label class="field">Nota<textarea id="qnote" rows="4"></textarea></label><div class="dfoot"><button data-x>Cancelar</button><button data-ok class="primary">Guardar nota</button></div>`,
    (b, d) => {
      const text = 'ok' in b.dataset && $('#qnote').value.trim();
      if (text) { c.notes = [c.notes, text].filter(Boolean).join('\n'); persist(); scheduleSync(); renderSide(); toast('Nota guardada'); }
      d.close();
    });
}
// máquina de escribir en la hoja normal: el renglón se queda a media altura
function keepCentered() {
  if (!state.settings.typeScroll || modes.mode !== 'word' || !editor.isFocused) return;
  requestAnimationFrame(() => {
    const box = $('#scroll').getBoundingClientRect(), at = editor.view.coordsAtPos(editor.state.selection.head);
    $('#scroll').scrollTop += at.top - (box.top + box.height * .42);
  });
}

function openPage(view) { quiet(); if (modes.mode !== 'word') setMode('word'); openSide(null); pro.open(view); }
function closePage() { $('#pro').hidden = true; if ($('#library').hidden) renderSide(); }
const copyBook = p => p.chapters.map(c => ({ id: c.id, title: c.title, doc: structuredClone(c.doc) }));
function saveDraft() {
  const p = proj(); p.drafts ||= [];
  p.drafts.unshift({ name: `Borrador ${(p.draftCount = (p.draftCount || 0) + 1)}`, t: Date.now(), chapters: copyBook(p) });
  p.drafts.length = Math.min(p.drafts.length, 10); persist(); scheduleSync(); toast('Borrador guardado');
}
function useDraft(i) {
  const p = proj(), d = p.drafts[i];
  saveDraft();
  p.chapters = d.chapters.map(o => ({ ...(p.chapters.find(c => c.id === o.id) || newChapter(isScript(), 1, p.type)), id: o.id, title: o.title, doc: structuredClone(o.doc) }));
  if (!p.chapters.some(c => c.id === p.chapter)) p.chapter = p.chapters[0].id;
  loadChapter(); persist(); scheduleSync(); toast('Borrador recuperado');
}
function fixSpaces() {
  const walk = n => { if (n.text) n.text = n.text.replace(/(\S) {2,}(?=\S)/g, '$1 '); n.content?.forEach(walk); };
  proj().chapters.forEach(c => { if (io.blocksText(c.doc).some(l => /\S {2,}\S/.test(l))) { snapshot(c); walk(c.doc); } });
  loadChapter(); persist(); scheduleSync(); toast('Espacios corregidos. Cada parte guardó una versión');
}
let sprinting = null;
function sprint(minutes) {
  clearInterval(sprinting); closePage(); editor.commands.focus();
  const total = () => proj().chapters.reduce((n, c) => n + docWords(c.id === proj().chapter ? editor.getJSON() : c.doc), 0);
  const start = total(), end = Date.now() + minutes * 60000, box = $('#sprint');
  noDelete = !!state.settings.noDelete;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000)), done = Math.max(0, total() - start);
    box.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}  ${done} palabras  ✕`;
    if (!left) { clearInterval(sprinting); box.hidden = true; noDelete = false; toast(`Sprint terminado: ${done} palabras en ${minutes} minutos`); }
  };
  box.hidden = false; box.onclick = () => { clearInterval(sprinting); box.hidden = true; noDelete = false; }; tick(); sprinting = setInterval(tick, 1000);
}
function noteDialog(value, done, remove) {
  dialog(`<h2>Nota al pie</h2><label class="field">Texto de la nota<textarea id="fntext" rows="4">${esc(value)}</textarea></label><div class="dfoot">${remove ? '<button data-rm>Quitar nota</button>' : ''}<button data-x>Cancelar</button><button data-ok class="primary">Guardar nota</button></div>`,
    (b, d) => {
      if ('ok' in b.dataset) { const t = $('#fntext').value.trim(); if (t) done(t); }
      if ('rm' in b.dataset) remove();
      d.close();
    });
}
function addNote() {
  if (modes.mode !== 'word' && modes.mode !== 'book') setMode('word');
  const at = editor.state.selection.to;
  noteDialog('', text => editor.chain().focus().insertContentAt(at, { type: 'footnote', attrs: { text } }).run());
}
function editNote(pos, value) {
  editor.commands.blur();
  noteDialog(value, text => editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, null, { text })), () => editor.view.dispatch(editor.state.tr.delete(pos, pos + 1)));
}
// la palabra elegida, o la que está bajo el cursor
function wordAt() {
  const { from, to, $from } = editor.state.selection;
  if (from !== to) return { from, to, word: editor.state.doc.textBetween(from, to).trim() };
  const text = $from.parent.textBetween(0, $from.parent.content.size, '', '\ufffc'), start = from - $from.parentOffset;
  for (const m of text.matchAll(/[\p{L}]+/gu)) if (m.index <= $from.parentOffset && $from.parentOffset <= m.index + m[0].length) return { from: start + m.index, to: start + m.index + m[0].length, word: m[0] };
  return null;
}
async function showSynonyms() {
  const at = wordAt();
  editor.commands.blur(); window.CandilAndroid?.hideKeyboard();
  const body = r => `<h2>Sinónimos</h2><label class="field">Palabra<input id="synword" value="${esc(r?.word || '')}" autocomplete="off"></label><div class="syns">${r ? (r.groups.length ? r.groups.map(g => `<p>${g.map(w => `<button data-syn="${esc(w)}">${esc(w)}</button>`).join('')}</p>`).join('') : `<p>No hay sinónimos para «${esc(r.word)}».</p>`) : ''}</div><p class="hint">Tesauro libre de LibreOffice (LGPL).</p><div class="dfoot"><button data-x>Cerrar</button><button data-find class="primary">Buscar</button></div>`;
  const show = async word => {
    const r = word ? { word, ...await synonyms(word) } : null;
    dialog(body(r), (b, d) => {
      if (b.dataset.syn && at) editor.chain().focus().insertContentAt({ from: at.from, to: at.to }, sameCase(at.word, b.dataset.syn)).run();
      else if ('find' in b.dataset) return show($('#synword').value.trim());
      else if (b.dataset.syn) return show(b.dataset.syn);
      d.close();
    });
  };
  show(at?.word || '');
}
function bibliography() {
  const p = proj(), title = 'Bibliografía';
  const list = (p.sources || []).filter(s => s.title).sort((a, b) => (a.author || a.title).localeCompare(b.author || b.title, 'es'));
  if (!list.length) return toast('Ponle título a alguna fuente');
  const doc = { type: 'doc', content: list.map(s => ({ type: 'paragraph', content: [...(s.author ? [{ type: 'text', text: s.author + '. ' }] : []), { type: 'text', text: s.title, marks: [{ type: 'italic' }] }, { type: 'text', text: [s.year && ` (${s.year})`, '.', s.url && ' ' + s.url].filter(Boolean).join('') }] })) };
  let c = p.chapters.find(x => x.title === title);
  if (c) snapshot(c); else { c = newChapter(isScript(), p.chapters.length + 1, p.type); c.title = title; p.chapters.push(c); }
  c.doc = doc;
  if (p.chapter === c.id) loadChapter();
  renderNav(); persist(); scheduleSync(); toast('Bibliografía puesta al final del libro');
}
const openMenu = () => { quiet(); drawRecent(); $('#menu').hidden = false; };
/* Menú por grupos, con buscador y lo último usado */
const plainText = s => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
function setupMenu() {
  const nav = $('#menu nav'), openGroups = () => state.settings.menuOpen ||= ['Escribir'];
  const sync = () => { for (const g of nav.querySelectorAll('section[data-g]')) { const on = navigator.webdriver || openGroups().includes(g.dataset.g); g.classList.toggle('closed', !on); g.querySelector('.grp').setAttribute('aria-expanded', on); } };
  nav.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('grp')) {
      const name = b.closest('section').dataset.g, list = openGroups();
      list.includes(name) ? list.splice(list.indexOf(name), 1) : list.push(name);
      persist(); return sync();
    }
    if (b.dataset.recent) return nav.querySelector(`section[data-g] [data-act="${b.dataset.recent}"]`).click();
    if (b.dataset.act && b.dataset.act !== 'closemenu') state.settings.recent = [b.dataset.act, ...(state.settings.recent || []).filter(x => x !== b.dataset.act)].slice(0, 4);
  });
  $('#menusearch').addEventListener('input', e => {
    const q = plainText(e.target.value.trim());
    nav.classList.toggle('searching', !!q);
    for (const b of nav.querySelectorAll('section[data-g] [data-act]')) b.hidden = !!q && !plainText(b.textContent).includes(q);
    for (const g of nav.querySelectorAll('section[data-g]')) g.hidden = !!q && !g.querySelector('[data-act]:not([hidden])');
  });
  sync();
}
function drawRecent() {
  const nav = $('#menu nav'), search = $('#menusearch');
  if (search.value) { search.value = ''; search.dispatchEvent(new Event('input')); }
  $('#recent').innerHTML = (state.settings.recent || []).map(a => { const b = nav.querySelector(`section[data-g] [data-act="${a}"]`); return b ? `<button data-recent="${a}">${b.textContent}</button>` : ''; }).join('');
}
let bgUrl = '';
async function focusBackground() {
  const file = await idb('readonly', s => s.get('focusbg')).catch(() => null), box = $('#focusbg');
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = file ? URL.createObjectURL(file) : '';
  box.innerHTML = !file ? '' : file.type.startsWith('video') ? `<video src="${bgUrl}" muted loop playsinline autoplay></video>` : `<img src="${bgUrl}" alt="">`;
  document.body.classList.toggle('hasbg', !!file);
}
const closeMenu = () => { $('#menu').hidden = true; };

function openStudio() {
  reader.stop(); dictation.stop(); sheet.close(); hideSuggest(); editor.commands.blur(); window.CandilAndroid?.hideKeyboard();
  studio.open();
}
function closeStudio() { studio.close(); if ($('#library').hidden) editor.commands.focus(); }

function closeShow() { $('#show').hidden = true; if ($('#library').hidden) editor.commands.focus(); }

async function printShow(show, rows, bag, total) {
  toast('Preparando la escaleta…');
  const doc = sheetDoc(show, rows, bag, total);
  const fake = { type: 'libro', title: show.name || 'Mi show', author: '', font: 'Atkinson Hyperlegible', size: 12, page: 'A4', indent: false, lang: 'es' };
  try {
    const r = await printer.compose(fake, [{ id: 'x', title: show.name || 'Escaleta', doc }], { ...printer.PRINT_DEFAULTS, cover: 'no' });
    const name = io.nameFor(fake, 'pdf');
    $('#dlg').close();
    dialog(`<h2>Escaleta lista</h2><p>${r.pages} ${r.pages === 1 ? 'página' : 'páginas'} en A4.</p><div class="dfoot"><button data-x>Cerrar</button><button data-pocket>Chuleta de bolsillo</button><button data-pdf>Guardar PDF</button><button data-print class="primary">Imprimir</button></div>`,
      (b, d) => {
        if ('pocket' in b.dataset) return io.buildPdf(fake, [{ id: 'x', title: show.name || 'Show', doc }], { sheet: { w: 90, h: 140 }, margin: 6, size: 9, spacing: 1.1, numbers: 'none' }).then(x => io.save(name.replace('.pdf', ' chuleta.pdf'), x)).then(() => toast('Chuleta guardada'));
        if ('pdf' in b.dataset) { io.save(name, new Blob([r.bytes], { type: 'application/pdf' })); toast('PDF guardado'); }
        else if ('print' in b.dataset) printer.send(r.bytes, name);
        else d.close();
      });
  } catch (e) { console.error(e); toast('No se pudo preparar: ' + e.message); }
}

/* ───── Guardado rápido, atrás y panel ───── */
function applyColumns() {
  const n = chap().columns || 1;
  editor.view.dom.classList.toggle('cols2', n === 2);
  editor.view.dom.classList.toggle('cols3', n === 3);
}
function quickSave() {
  persist(true); setDirty(false);
  runSync(false); backups.run().catch(() => {});
  toast('Guardado');
}
// un paso atrás: cierra lo que esté encima; del texto se vuelve a la biblioteca y desde ella se sale
function goBack() {
  if (lock?.locked) return false;
  if (help.visible) { help.hide(); return true; }
  const m3 = document.getElementById('map3d');
  if (m3) { m3.close3d(); return true; }
  if (press.open && !$('#dlg').open) { press.close(); return true; }
  if (document.body.classList.contains('pageview')) { togglePageView(); return true; }
  if (tour.active) { tour.close(); return true; }
  if ($('#dlg').open) { $('#dlg').close(); return true; }
  if (!$('#stage').hidden) { stage.close(); return true; }
  if (!$('#menu').hidden) { closeMenu(); return true; }
  if (!$('#studio').hidden) { closeStudio(); return true; }
  if (!$('#book3d').hidden) { $('#book3d').hidden = true; return true; }
  if (!$('#insights').hidden) { closeInsights(); return true; }
  if (press.open) { press.close(); return true; }
  if (!$('#pro').hidden) { const inner = [...document.querySelectorAll('#pro [data-back]')].pop(); if (inner) inner.click(); else closePage(); return true; }
  if (!$('#show').hidden) { closeShow(); return true; }
  if (!$('#board').hidden) { closeBoard(); return true; }
  if (reader.active || dictation.active) { reader.stop(); dictation.stop(); return true; }
  if (sheet.isOpen) { sheet.back(); return true; }
  if (!$('#cover').hidden) { showLibrary(); return true; }
  if (!$('#library').hidden) return false;
  if (modes.mode === 'focus') { setMode('word'); return true; }
  if (tab) { openSide(null); return true; }
  if (dirty) leaveDialog(); else showLibrary();
  return true;
}
function keyboard(show) {
  const dom = editor.view.dom;
  if (show) { dom.removeAttribute('inputmode'); dom.blur(); setTimeout(() => { editor.commands.focus(); window.CandilAndroid?.showKeyboard(); }, 80); }
  else if (document.body.classList.contains('touch')) { dom.setAttribute('inputmode', 'none'); window.CandilAndroid?.hideKeyboard(); }
}

/* ───── Salir ───── */
function leaveDialog() {
  hideSuggest();
  $('#dlg').close();
  dialog(`<h2>¿Qué quieres hacer?</h2><p class="hint">Tu texto se guarda solo. «Guardar y salir» además deja una versión de esta parte y sincroniza con Drive.</p>
    <div class="rows"><button data-l="save">Guardar y salir</button><button data-l="menu">Volver al menú</button><button data-l="exit">Salir</button></div>
    <div class="dfoot"><button data-l="stay" class="primary">Seguir escribiendo</button></div>`,
    async (b, d) => {
      const what = b.dataset.l;
      d.close();
      if (what === 'menu') { persist(true); setDirty(false); showLibrary(); }
      else if (what === 'exit') quit();
      else if (what === 'save') {
        const c = chap(), last = c.versions[0];
        if (docWords(c.doc) && JSON.stringify(last?.doc) !== JSON.stringify(c.doc)) snapshot(c);
        toast('Guardando…');
        // sin conexión no se retiene a nadie: la app sale igual y Drive se pondrá al día la próxima vez
        await Promise.race([runSync(false), new Promise(r => setTimeout(r, 6000))]);
        quit();
      }
    });
}
async function quit() {
  clearTimeout(saveTimer);
  await store.write(state).catch(() => {});
  await backups.run().catch(() => {});
  if (window.CandilAndroid) return window.CandilAndroid.exit();
  window.close();
  // una pestaña normal del navegador no se puede cerrar desde la página
  setTimeout(() => { showLibrary(); toast('Todo guardado. Ya puedes cerrar la pestaña.'); }, 300);
}

/* ───── Copias de seguridad ───── */
async function backupDialog() {
  await backups.run().catch(console.warn);
  const list = await backups.index(), folder = await backups.folder();
  $('#dlg').close();
  dialog(`<h2>Copias de seguridad</h2>
    <p class="hint">Candil guarda sola una copia por día, los últimos 14 días. ${window.CandilAndroid ? 'En Android 10 o posterior también la deja en Descargas/Candil.' : window.showDirectoryPicker ? (folder ? `Además la escribe en la carpeta «${esc(folder)}».` : 'Elige una carpeta (mejor una que se sincronice con la nube) para tener también los archivos fuera de la app.') : 'Descarga una de vez en cuando para tenerla fuera de este equipo.'}</p>
    <div class="rows">${list.map(x => `<button data-day="${x.day}">${new Date(x.time).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}<small>Ver y recuperar</small></button>`).join('') || '<p>Todavía no hay nada que copiar.</p>'}</div>
    <div class="dfoot">${!window.CandilAndroid && window.showDirectoryPicker ? '<button data-folder>Elegir carpeta</button>' : ''}<button data-all>Descargar todo ahora</button><button data-x class="primary">Cerrar</button></div>`,
    async (b, d) => {
      if ('x' in b.dataset) d.close();
      else if ('all' in b.dataset) io.save(`Candil-todo-${today()}.candil`, new Blob([backups.file()], { type: 'application/json' }));
      else if ('folder' in b.dataset) { try { toast(`Copias en «${await backups.chooseFolder()}»`); backupDialog(); } catch { /* se canceló */ } }
      else if (b.dataset.day) restoreDialog(b.dataset.day, await backups.read(b.dataset.day));
    });
}
function restoreDialog(d0, projects) {
  $('#dlg').close();
  dialog(`<h2>Copia del ${new Date(d0 + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'long' })}</h2>
    <p class="hint">Recuperar crea un proyecto nuevo; lo que tienes ahora no se toca.</p>
    <div class="rows">${projects.map((p, i) => placeholder(p) ? '' : `<button data-i="${i}">${esc(p.title || 'Sin título')}<small>${projectWords(p)} palabras. Recuperar</small></button>`).join('')}</div>
    <div class="dfoot"><button data-back>Volver</button></div>`,
    (b, d) => {
      if ('back' in b.dataset) return backupDialog();
      const p = structuredClone(projects[+b.dataset.i]);
      Object.assign(p, { id: uid(), title: `${p.title} (recuperado)` });
      state.projects.push(p); persist(); d.close(); showLibrary(); scheduleSync(); toast(`«${p.title}» está en la biblioteca`);
    });
}

/* ───── Google Drive ───── */
let syncing = false, syncTimer;
function driveStatus(text) { $('#cloud').textContent = text; }
async function runSync(interactive) {
  if (syncing || (!interactive && !state.google?.on)) return;
  syncing = true;
  try {
    if (!await drive.authorize(state, interactive, codeUi)) return driveStatus('Drive: toca para sincronizar');
    driveStatus('Drive: sincronizando…');
    const open = proj(), r = await drive.sync(state, p => p.chapters.forEach(c => editor.schema.nodeFromJSON(c.doc).check()));
    state.google.on = true;
    if (proj() !== open) loadChapter(); else { renderNav(); renderStats(); }
    persist();
    driveStatus('Drive: al día ' + new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }));
    if (r.conflicts) toast('Un proyecto se había cambiado en dos equipos: guardé las dos copias.');
    else if (interactive) toast(`Sincronizado: ${r.up} subidos, ${r.down} descargados`);
    renderSide();
  } catch (e) {
    console.error(e);
    driveStatus('Drive: sin sincronizar');
    if (interactive) toast(e.message);
  } finally { syncing = false; }
}
const codeUi = {
  show(code, url, cancel) {
    dialog(`<h2>Conectar Google Drive</h2><p>Abre la página de Google e introduce este código:</p><p class="code">${esc(code)}</p><div class="dfoot"><button data-cancel>Cancelar</button><button data-go class="primary">Abrir Google</button></div>`,
      (b, d) => { if ('go' in b.dataset) window.CandilAndroid.openUrl(url); else { cancel(); d.close(); } });
  },
  close: () => $('#dlg').close(),
};
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(() => runSync(false), 15000); }

/* ───── Diálogos ───── */
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 3500); }
function dialog(html, onClick) {
  const d = $('#dlg');
  d.innerHTML = html;
  d.onclick = e => { const b = e.target.closest('button'); if (b) onClick(b, d); };
  d.showModal();
}

function confirmDialog(msg, action, fn) {
  $('#dlg').close();
  dialog(`<p>${esc(msg)}</p><div class="dfoot"><button data-x>Cancelar</button><button data-ok class="primary">${action}</button></div>`, (b, d) => { d.close(); if ('ok' in b.dataset) fn(); });
}

function exportDialog() {
  const script = isScript();
  dialog(`<h2>Exportar</h2>
    <label class="field">Qué incluir<select id="xscope"><option value="all">Todo el proyecto</option><option value="one">Solo esta parte</option></select></label>
    <label class="field">Tamaño de página<select id="xpaper">${pageOptions().replace(`value="${proj().page}"`, `value="${proj().page}" selected`)}</select></label>
    <label class="field">Portada con título y autor<select id="xtitle"><option value="1">Sí</option><option value="">No</option></select></label>
    <div class="rows"><button data-f="docx">Word (.docx)</button><button data-f="pdf">PDF</button><button data-f="epub">EPUB (libro electrónico)</button>
    ${script ? '<button data-f="fdx">Final Draft (.fdx)</button><button data-f="fountain">Fountain (.fountain)</button>' : ''}
    <button data-f="md">Markdown (.md)</button><button data-f="html">Página web (.html)</button><button data-f="txt">Texto plano (.txt)</button><button data-f="zip">Carpeta completa (.zip)<small>Capítulos, imágenes, mundo y proyecto</small></button><button data-f="secret">Copia cifrada<small>Protegida con contraseña</small></button><button data-f="candil">Copia del proyecto (.candil)<small>Para respaldo o para pasarlo a otro dispositivo</small></button></div>
    <div class="dfoot"><button data-x>Cerrar</button></div>`,
    async (b, d) => {
      const f = b.dataset.f;
      if (!f) return d.close();
      const p = proj(), list = $('#xscope').value === 'one' ? [chap()] : p.chapters;
      p.page = $('#xpaper').value;
      const opt = { titlePage: !!$('#xtitle').value };
      d.close(); toast('Preparando el archivo…');
      try {
        if (f === 'docx') await io.toDocx(p, list, opt);
        else if (f === 'pdf') await io.toPdf(p, list, opt);
        else if (f === 'epub') await io.toEpub(p, list, { ...opt, coverImage: await covers.coverImage(p) });
        else if (f === 'fdx') io.toFdx(p, list);
        else if (f === 'fountain') io.toFountain(p, list);
        else if (f === 'txt') io.toTxt(p, list);
        else if (f === 'md') ex.saveMd(p, list);
        else if (f === 'html') ex.saveHtml(p, list);
        else if (f === 'zip') await ex.saveFolder(p, list);
        else if (f === 'secret') return askPassword('Contraseña para la copia', pass => ex.saveEncrypted(p, pass).then(() => toast('Copia cifrada guardada')).catch(e => toast('No se pudo cifrar: ' + e.message)));
        else io.backup(p);
        if (['docx', 'pdf', 'epub'].includes(f) && list.length === p.chapters.length) exported(f, p);
        if (!window.CandilAndroid) toast('Archivo creado. Búscalo en tus descargas.');
      } catch (e) { console.error(e); toast('No se pudo crear el archivo: ' + e.message); }
    });
}

async function importFile(file) {
  const ext = file.name.split('.').pop().toLowerCase(), name = file.name.replace(/\.[^.]+$/, '');
  let p;
  try {
    if (ext === 'candil' || ext === 'json') {
      let data = JSON.parse(await file.text());
      if (data.candilEnc) return askPassword('Contraseña de la copia', async pass => {
        try { const text = await ex.decrypt(data, pass); importFile(new File([text], name + '.candil')); }
        catch { toast('Esa contraseña no abre la copia'); }
      });
      if (data.projects) {
        const ids = new Map();
        for (const x of data.projects) { x.chapters.forEach(c => editor.schema.nodeFromJSON(c.doc).check()); delete x.sync; const old = x.id; x.id = uid(); ids.set(old, x.id); x.cover = covers.normalize(x.cover); state.projects.push(x); }
        for (const s of data.shows || []) (state.shows ||= []).push({ ...s, id: uid(), items: (s.items || []).map(i => i.p ? { ...i, p: ids.get(i.p) || i.p } : i) });
        persist(); showLibrary(); return toast(`${data.projects.length} proyectos recuperados`);
      }
      p = data.project;
      p.chapters.forEach(c => editor.schema.nodeFromJSON(c.doc).check());
      p.id = uid(); delete p.sync; p.page ||= 'A5'; p.cover = covers.normalize(p.cover);
    } else if (ext === 'fdx' || ext === 'fountain') {
      p = newProject('guion', name);
      const src = await file.text();
      if (ext === 'fdx') p.chapters[0].doc = io.parseFdx(src);
      else { const r = io.parseFountain(src); p.chapters[0].doc = r.doc; if (r.title) p.title = r.title; }
    } else if (['docx', 'odt', 'rtf', 'txt', 'md', 'zip'].includes(ext)) {
      p = newProject('libro', name);
      let parts;
      if (ext === 'zip') parts = await ex.zipToChapters(await file.arrayBuffer());
      else {
        const html = ext === 'docx' ? await io.docxToHtml(await file.arrayBuffer()) : ext === 'odt' ? await ex.odtToHtml(await file.arrayBuffer())
          : ext === 'rtf' ? ex.rtfToHtml(await file.text()) : ext === 'md' ? ex.mdToHtml(await file.text()) : (await file.text()).split(/\r?\n/).map(l => `<p>${esc(l)}</p>`).join('');
        // cada Título 1 del documento pasa a ser un capítulo
        const box = new DOMParser().parseFromString(html, 'text/html').body;
        parts = [{ title: 'Capítulo 1', html: '' }];
        for (const n of box.children) {
          if (n.tagName === 'H1') { if (parts.at(-1).html) parts.push({ html: '' }); parts.at(-1).title = n.textContent || `Capítulo ${parts.length}`; }
          else parts.at(-1).html += n.outerHTML;
        }
        // la portada (solo el título) no es un capítulo
        const lead = new DOMParser().parseFromString(parts[0].html, 'text/html').body.textContent.trim();
        if (parts.length > 1 && (!lead || lead === name)) parts.shift();
      }
      if (!parts.length) return toast('No encontré capítulos en ese archivo');
      p.chapters = parts.map((x, i) => {
        editor.commands.setContent(x.html || '<p></p>', { emitUpdate: false });
        return { ...newChapter(false, i + 1), title: x.title, doc: editor.getJSON() };
      });
      p.chapter = p.chapters[0].id;
      p.sourceFile = file.name;
      const before = state.projects.find(x => x.sourceFile === file.name);
      if (before) { loadChapter(); return reimport(before, p); }
    } else return toast('Puedo abrir Word, ODT, RTF, texto, Markdown, ZIP de capítulos o Scrivener, guiones y .candil');
    adopt(p);
  } catch (e) { console.error(e); loadChapter(); toast('No se pudo leer ese archivo. Comprueba que no esté dañado.'); }
}

function insertImage(src, w, h, alt) {
  closePage();
  editor.chain().focus().insertContent([{ type: 'image', attrs: { src, w, h, size: 'f', alt } }, { type: 'paragraph' }]).run();
  toast('Puesto en el texto');
}
function addChapter(title, content) {
  const p = proj();
  let c = p.chapters.find(x => x.title === title);
  if (c) snapshot(c); else { c = newChapter(isScript(), p.chapters.length + 1, p.type); c.title = title; p.chapters.push(c); }
  c.doc = { type: 'doc', content };
  if (p.chapter === c.id) loadChapter();
  renderNav(); persist(); scheduleSync(); toast(`Página «${title}» al final del libro`);
}
function switchText(id) {
  closePage(); state.current = id; loadChapter(); persist(); setDirty(false);
  toast(`Abierto: ${proj().title}`);
}
function makeVariant(what) {
  const p = proj(), copy = structuredClone(p);
  delete copy.sync; delete copy.sourceFile;
  copy.id = uid(); copy.variantOf = p.variantOf || p.id; copy.title = `${p.title} — ¿Y si ${what}?`; copy.drafts = [];
  state.projects.push(copy); switchText(copy.id); scheduleSync();
}
function compareVariant(id) {
  const other = state.projects.find(x => x.id === id), mine = proj(), text = c => c ? io.blocksText(c.doc).join('\n') : '';
  return Array.from({ length: Math.max(mine.chapters.length, other.chapters.length) }, (_, i) => {
    const a = mine.chapters[i], b = other.chapters[i];
    if (text(a) === text(b)) return '';
    return `<details><summary>${esc((a || b).title)}</summary><p class="diff">${diff(text(a), text(b)).map(([t, v]) => t > 0 ? `<ins>${esc(v)}</ins>` : t < 0 ? `<del>${esc(v)}</del>` : esc(v.length > 120 ? v.slice(0, 50) + ' … ' + v.slice(-50) : v)).join('')}</p></details>`;
  }).join('');
}
function askName(title, done) {
  dialog(`<h2>${title}</h2><input id="askname" maxlength="60"><div class="dfoot"><button data-a="no">Cancelar</button><button data-a="ok" class="primary">Aceptar</button></div>`, (b, d) => {
    if (!b.dataset.a) return;
    const v = $('#askname').value.trim();
    d.close();
    if (b.dataset.a === 'ok' && v) done(v);
  });
  $('#askname').focus();
}
// libro nuevo a partir de las fichas
function addBook(title, parts) {
  if (!parts.length) return toast('No hay fichas con nombre para incluir');
  const p = newProject('libro', title);
  p.chapters = parts.map((x, i) => ({ ...newChapter(false, i + 1), title: x.title, doc: { type: 'doc', content: x.content } }));
  p.chapter = p.chapters[0].id;
  closePage(); state.projects.push(p); state.current = p.id; loadChapter(); persist(); scheduleSync();
  toast(`«${title}» creado. Está en tu biblioteca`);
}
function adopt(p) {
  state.projects.push(p); state.current = p.id; loadChapter(); persist(); $('#library').hidden = true;
  toast(`«${p.title}» importado`);
}
// el mismo archivo otra vez: primero se enseña qué cambió
function reimport(old, fresh) {
  const text = c => io.blocksText(c.doc).join('\n');
  const rows = Array.from({ length: Math.max(old.chapters.length, fresh.chapters.length) }, (_, i) => {
    const a = old.chapters.find(c => c.title === fresh.chapters[i]?.title) || old.chapters[i], b = fresh.chapters[i];
    if (!b) return `<div class="note">Ya no está: «${esc(a.title)}»</div>`;
    if (a && text(a) === text(b)) return '';
    return `<details><summary>${a ? 'Cambió' : 'Nueva'}: ${esc(b.title)}</summary><p class="diff">${diff(a ? text(a) : '', text(b)).map(([t, v]) => t > 0 ? `<ins>${esc(v)}</ins>` : t < 0 ? `<del>${esc(v)}</del>` : esc(v.length > 120 ? v.slice(0, 50) + ' … ' + v.slice(-50) : v)).join('')}</p></details>`;
  }).filter(Boolean).join('');
  $('#dlg').close();
  dialog(`<h2>Ya habías importado este archivo</h2>${rows || '<p>El texto es el mismo.</p>'}<div class="dfoot"><button data-r="no">Cancelar</button><button data-r="copy">Crear una copia aparte</button><button data-r="replace" class="primary">Actualizar el texto</button></div>`, (b, d) => {
    const r = b.dataset.r;
    if (!r) return;
    d.close();
    if (r === 'copy') { fresh.title += ' (nuevo)'; adopt(fresh); }
    if (r === 'replace') {
      (old.drafts ||= []).unshift({ name: 'Antes de reimportar', t: Date.now(), chapters: copyBook(old) });
      old.drafts.length = Math.min(old.drafts.length, 10);
      old.chapters = fresh.chapters; old.chapter = fresh.chapters[0].id;
      state.current = old.id; loadChapter(); persist(); scheduleSync(); $('#library').hidden = true;
      toast('Actualizado. Lo anterior quedó en Borradores.');
    }
  });
}
function askPassword(title, done) {
  $('#dlg').close();
  dialog(`<h2>${title}</h2><input type="password" id="pass" autocomplete="new-password"><p class="hint">Si la olvidas, nadie puede abrir la copia.</p><div class="dfoot"><button data-a="no">Cancelar</button><button data-a="ok" class="primary">Aceptar</button></div>`, (b, d) => {
    if (!b.dataset.a) return;
    const v = $('#pass').value;
    d.close();
    if (b.dataset.a === 'ok' && v) done(v);
  });
  $('#pass').focus();
}

/* Texto que llega desde otra app, o el atajo de nota rápida */
function takeShared() {
  const raw = window.CandilAndroid?.takeShared?.();
  if (!raw) return;
  if (raw === 'note:') { $('#library').hidden = true; $('#cover').hidden = true; return quickNote(); }
  let p = state.projects.find(x => x.inbox);
  if (!p) { p = newProject('cuaderno', 'Recibido de otras apps'); p.inbox = true; p.chapters = [newChapter(false, 1, p.type)]; state.projects.push(p); }
  const c = p.chapters[0], paras = raw.slice(5).split(/\n+/).map(text => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) }));
  const empty = !JSON.stringify(c.doc).includes('"text"');
  c.doc = { type: 'doc', content: [...(empty ? [] : c.doc.content), ...paras] };
  if (state.current === p.id) loadChapter();
  persist(); scheduleSync(); toast('Guardado en «Recibido de otras apps»');
  if (!$('#library').hidden) showLibrary();
}

/* Un capítulo dañado se recupera de la última copia; lo que había se conserva aparte */
async function repair() {
  let fixed = 0;
  for (const p of state.projects) for (const c of p.chapters) {
    try { editor.schema.nodeFromJSON(c.doc).check(); continue; } catch { /* dañado */ }
    (state.damaged ||= []).push({ p: p.id, c: c.id, doc: c.doc, t: Date.now() });
    let good = null;
    for (const d of await backups.index().catch(() => [])) {
      const old = (await backups.read(d.day).catch(() => [])).find(x => x.id === p.id)?.chapters.find(x => x.id === c.id);
      try { editor.schema.nodeFromJSON(old.doc).check(); good = old.doc; break; } catch { /* esa copia no sirve */ }
    }
    // sin copia válida se rescata el texto que quede
    const texts = []; const walk = n => { if (typeof n?.text === 'string') texts.push(n.text); n?.content?.forEach?.(walk); }; walk(c.doc);
    c.doc = good || { type: 'doc', content: (texts.length ? texts : ['']).map(t => ({ type: 'paragraph', ...(t ? { content: [{ type: 'text', text: t }] } : {}) })) };
    fixed++;
  }
  if (fixed) { persist(); toast(`${fixed} parte${fixed > 1 ? 's' : ''} dañada${fixed > 1 ? 's' : ''} recuperada${fixed > 1 ? 's' : ''}`); }
}

/* ───── Arranque ───── */
// Lee lo guardado. Nunca confunde «no pude leer» con «no hay nada»: eso borraría los textos al guardar
async function readState() {
  if (!window.indexedDB) return undefined;
  for (let i = 0; ; i++) try {
    return await store.read();
  } catch (e) {
    if (i === 3) throw e;
    dbP = null; await new Promise(r => setTimeout(r, 300 * (i + 1)));
  }
}
async function cannotRead(error) {
  console.warn(error);
  const prev = await idb('readonly', s => s.get('state.prev')).catch(() => null);
  const box = document.createElement('div');
  box.id = 'unreadable'; box.setAttribute('role', 'alert');
  box.innerHTML = `<h1>No pude leer tus textos</h1><p>No he tocado ni borrado nada. Cierra otras ventanas de Candil, comprueba que queda espacio libre y vuelve a intentarlo.</p><button data-retry>Reintentar</button>${prev?.projects?.length ? '<button data-rescue>Guardar una copia de la versión anterior</button>' : ''}`;
  box.onclick = e => {
    if (e.target.closest('[data-retry]')) location.reload();
    if (e.target.closest('[data-rescue]')) io.save('Candil-rescate.candil', new Blob([JSON.stringify({ candil: 1, projects: prev.projects })], { type: 'application/json' }));
  };
  $('#boot')?.remove(); document.body.append(box);
}

function applySettings() {
  const s = state.settings, root = document.documentElement;
  root.dataset.dark = s.dark ? '1' : '';
  root.dataset.paper = s.paper;
  document.body.dataset.mood = s.mood;
  document.body.dataset.ink = s.ink;
  document.body.dataset.leaf = s.leaf;
  $('#pentype').value = s.pen; $('#inksel').value = s.ink; $('#leaf').value = s.leaf;
  root.style.setProperty('--fsize', s.fsize + 'pt');
  root.style.setProperty('--hand', `"${s.hand}"`);
  for (const id of ['mood', 'hand']) $('#' + id).value = s[id];
  applyLook(s);
  applyTheme(s);
  document.body.classList.toggle('calm', !!s.calm);
  root.style.setProperty('--veil', (s.veil ?? 55) + '%');
  window.CandilAndroid?.setTextZoom?.(s.zoom || 100);
  document.body.classList.toggle('dim', !!s.dim); document.body.classList.toggle('typewriter', !!state.settings.typeScroll);
  $('#candlesel').value = s.candle; $('#papercolor').value = s.paper; $('#papercolor2').value = s.paper;
  document.querySelectorAll('[data-act=sound]').forEach(b => { b.classList.toggle('on', s.sound); b.textContent = s.sound ? 'Sonido sí' : 'Sonido no'; });
  document.querySelectorAll('[data-act=dark]').forEach(b => { b.classList.toggle('on', s.dark); if (b.role === 'switch') b.ariaChecked = String(!!s.dark); });
  document.querySelectorAll('[data-act=spell]').forEach(b => b.classList.toggle('on', s.spell));
  document.querySelectorAll('[data-mode-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modeBtn === (modes?.mode || 'word')));
}

async function start() {
  watchDevice();
  try { state = await readState(); } catch (e) { return cannotRead(e); }
  // la versión que abrió bien se aparta antes de tocarla
  if (state) idb('readwrite', s => s.put(state, 'state.prev')).catch(e => console.warn('copia previa', e));
  navigator.storage?.persist?.().catch(() => {});
  if (store.broken) setTimeout(() => toast('Hay un texto que no pude leer. Sigue guardado sin cambios; recupéralo desde Copias.'), 1500);
  if (!state) { const p = newProject('libro', 'Mi primer libro'); state = { projects: [p], current: p.id, log: {}, settings: {} }; }
  state.settings = { daily: 500, mood: 'tinta', warm: 68, glow: 85, carriage: 'acero', carriageColor: '#2f55a4', rod: 'acero', frame: 'ninguna', ambient: 'silencio', volume: 40, dim: false, smart: true, quotes: 'angulares', cleanPaste: true, typeScroll: false, sound: false, dark: false, paper: 'blanco', hand: 'Dancing Script', spell: true, voseo: true, dictionary: [], library: state.settings.cover ?? true, candle: 'izquierda', autonum: true, pen: 'pluma', ink: 'negra', leaf: 'lisa', bookZoom: innerWidth < 700 ? 1.3 : 1, fsize: compact() ? 13 : 15, wpm: 130, ...state.settings };
  if (!state.settings.eink) { state.settings.mood = 'tinta'; state.settings.eink = true; }
  lock = createLock(state.settings, { save: () => persist(), toast });
  lock.show();
  for (const p of state.projects) { p.page ||= p.type === 'guion' ? 'A4' : 'A5'; p.cover = covers.normalize(p.cover); }

  $('#font').innerHTML = fontOptions();
  $('#page').innerHTML = pageOptions();
  $('#hand').innerHTML = HANDS.map(f => `<option>${f}</option>`).join('');
  if (matchMedia('(pointer: coarse)').matches || window.CandilAndroid) document.body.classList.add('touch');
  watchDevice(() => modes?.refresh());
  $('#cue').innerHTML = '<option value="">+ Marca</option>' + Object.entries(CUES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('#element').innerHTML = Object.entries(ELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

  editor = new Editor({
    element: $('#paper'),
    extensions: [spell.SpellMarks, StarterKit.configure({ link: false, code: false, codeBlock: false, trailingNode: false, heading: { levels: [1, 2, 3, 4, 5] } }), ...Format, Cues, createWriting(state.settings), Footnote(editNote), ...Rich, TextAlign.configure({ types: ['heading', 'paragraph'] }), TextStyle, FontFamily, Script, Forward, Reading],
    editorProps: { attributes: { spellcheck: 'true', 'aria-label': 'Texto' }, handleTextInput: onText, scrollThreshold: 60, scrollMargin: 60, handleScrollToSelection: () => !!modes && modes.mode !== 'word',
      handleClick: (view, pos) => { const i = state.settings.spell && spell.issuesOf(view.state).find(x => pos >= x.from && pos <= x.to); if (i) setTimeout(() => showIssue(i)); return false; } },
    onUpdate() {
      if (loading) return;
      const c = chap();
      c.doc = editor.getJSON();
      const n = docWords(c.doc);
      state.log[today()] = (state.log[today()] || 0) + n - lastCount;
      lastCount = n;
      renderCtx(); setDirty(true); persist(); scheduleFigures(); suggest(); grammarList = []; scheduleSpell(); scheduleSync();
    },
    onSelectionUpdate() { if (!loading) { renderTools(); suggest(); renderCtx(); } },
    onBlur() { setTimeout(hideSuggest, 200); },
  });
  modes = createModes(editor, state.settings, proj);
  sheet = createSheet(editor, {
    project: proj, chapter: chap, settings: state.settings, elements: ELS, fonts: FONTS, hands: HANDS,
    pages: Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, v[0]])),
    mode: () => modes.mode, setMode, toast, save: () => persist(), length: d => io.blocksText(d).join('').length,
    act: name => actions[name](), cue: insertCue,
    columns: n => { chap().columns = n; applyColumns(); setDirty(true); persist(); scheduleSync(); },
    set: (key, value) => {
      if (key === 'page') proj().page = value; else state.settings[key] = value;
      applySettings(); modes.refresh(); persist();
    },
    opened: (open, back) => {
      document.body.classList.toggle('sheet-open', open);
      if (open) keyboard(false); else if (back) keyboard(true); else editor.view.dom.removeAttribute('inputmode');
      setTimeout(() => { modes.refresh(); if (open && modes.mode === 'word') editor.commands.scrollIntoView(); }, 60);
    },
  });
  createInk(editor, () => modes.mode === 'manu');
  press = createPress($('#press'), { project: proj, settings: state.settings, save: () => { persist(); scheduleSync(); }, toast });
  help = createHelp(state.settings, { save: () => persist(), toast, tour: startTour, busy: () => tour?.active || document.body.classList.contains('pageview') });
  editor.view.dom.addEventListener('click', e => { const c = e.target.closest('[data-comment]'); if (c) editComment(c.dataset.id); });
  $('#imgfile').onchange = e => { if (e.target.files[0]) addImage(e.target.files[0]); e.target.value = ''; };
  $('#ctx').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  $('#ctx').onclick = e => { const b = e.target.closest('button'); if (b) ctxAction(b.dataset.x); };
  $('#scroll').prepend($('#resume'));
  $('#resume').onclick = e => { const x = e.target.closest('button')?.dataset.x; if (x === 'edit') editResume(); if (x === 'close') $('#resume').hidden = true; };
  board = createBoard($('#board'), boardApi);
  stage = createStage($('#stage'), { project: proj, chapter: chap, settings: state.settings, save: () => persist(), closed: () => { if ($('#show').hidden) editor.commands.focus(); } });
  showPanel = createShow($('#show'), {
    state: () => state, projects: () => state.projects.filter(p => !placeholder(p)), wpm: () => state.settings.wpm, save: () => persist(), toast,
    close: closeShow, pace: paceDialog, print: printShow,
    saveText: (name, text) => { io.save(name, new Blob([text], { type: 'text/plain' })); toast('Lista guardada'); },
    confirm: (msg, fn) => confirmDialog(msg, 'Borrar', fn),
    rehearse: list => stage.open(list),
    open(pid, cid) {
      $('#show').hidden = true; $('#library').hidden = true; $('#cover').hidden = true;
      setDirty(false); state.current = pid; proj().chapter = cid; loadChapter(); persist(); offerTour();
    },
  });
  studio = createStudio($('#studio'), {
    settings: state.settings, mode: () => modes.mode,
    changed() { applySettings(); ambient.set(state.settings.ambient, state.settings.volume); persist(); },
    close: closeStudio, go: () => { closeStudio(); setMode('focus'); },
  });
  // el navegador solo deja sonar tras un toque: el ambiente guardado vuelve con el primero
  desk = createDesk($('#desk'), {
    projects: () => state.projects.filter(p => !placeholder(p)), current: () => state.current, log: () => state.log, goal: () => state.settings.daily, words: docWords, lines: linesOf,
    open(pid, cid, q) {
      $('#library').hidden = true; setDirty(false); state.current = pid; proj().chapter = cid; loadChapter(); persist();
      if (q) goTo(cid, q); else editor.commands.focus('end');
      offerTour();
    },
  });
  book3d = createBook3d($('#book3d'));
  insights = createInsights($('#insights'), {
    project: proj, lines: linesOf, wpm: () => state.settings.wpm, close: closeInsights,
    go(id, q) { closeInsights(); goTo(id, q); },
  });
  editor.on('selectionUpdate', keepCentered);
  pro = createPro($('#pro'), {
    project: proj, projects: () => state.projects.filter(p => !placeholder(p)), lines: linesOf, log: () => state.log, goal: () => state.settings.daily,
    close: closePage, go(id, q) { closePage(); goTo(id, q); }, save: () => { persist(); scheduleSync(); }, toast,
    press: what => bookPress(what), settings: state.settings, makeIndex, idb, ask: askName, addBook,
    relook() { applySettings(); ambient.set(state.settings.ambient, state.settings.volume); persist(); },
    music: () => ambient.forget(), background: focusBackground, lock,
    words: p => p.chapters.reduce((n, c) => n + docWords(c.id === proj().chapter && p.id === state.current ? editor.getJSON() : c.doc), 0),
    insertImage, addChapter, variant: makeVariant, compare: compareVariant, open: switchText,
    changed: () => { loadChapter(); persist(); scheduleSync(); },
    confirm: confirmDialog, saveDraft, useDraft, fixSpaces, sprint, chapterTitle: () => chap().title, bibliography,
  });
  setupMenu();
  // cualquier opción del menú lo cierra antes de abrir lo suyo
  $('#menu').addEventListener('click', e => { const b = e.target.closest('button'); if (e.target.id === 'menu' || (b && !b.classList.contains('grp'))) closeMenu(); }, true);
  addEventListener('pointerdown', () => ambient.set(state.settings.ambient, state.settings.volume), { once: true, capture: true });
  addEventListener('visibilitychange', () => { ambient.pause(document.hidden); lock.away(document.hidden); });
  window.candilPause = on => { ambient.pause(on); lock.away(on); };
  focusBackground();
  tour = createTour(state.settings, {
    save: () => persist(), toast,
    opening() { sheet.close(); hideSuggest(); editor.commands.blur(); window.CandilAndroid?.hideKeyboard(); },
    closed() { if ($('#library').hidden) editor.commands.focus(); },
  });
  reader = createReader(editor, { lang: () => proj().lang, script: isScript, toast, ui: voiceUi });
  dictation = createDictation(editor, { lang: () => proj().lang, toast, ui: voiceUi });
  backups = createBackups(idb, { projects: () => state.projects, shows: () => state.shows, worth: p => !placeholder(p) });
  $('#voice').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  $('#voice').onclick = e => {
    const v = e.target.closest('button')?.dataset.v;
    if (v === 'stop') { reader.stop(); dictation.stop(); } else if (v === 'pause') reader.pause(); else if (v) reader.skip(v === 'next' ? 1 : -1);
  };
  $('#voice').onchange = e => reader.speed(+e.target.value);
  applySettings();
  await document.fonts.load('16px "Courier Prime"').catch(() => {});
  await repair();
  loadChapter();
  $('#saved').textContent = 'Guardado';

  const cmd = () => editor.chain().focus();
  const actions = {
    quicksave: quickSave, format: () => sheet.toggle(),
    menu: openMenu, closemenu: closeMenu, drafts: () => openPage('drafts'), world: () => openPage('world'), threads: () => openPage('hilos'), health: () => openPage('health'), continuity: () => openPage('continuity'), rename: () => openPage('rename'), writing: () => openPage('writing'), rhymes: () => openPage('rhymes'), bookindex: () => openPage('index'), goals: () => openPage('goals'), calendar: () => openPage('calendar'), moodboard: () => openPage('moodboard'), series: () => openPage('series'), alphabets: () => openPage('alphabets'), audio: () => openPage('audio'), launch: () => openPage('launch'), stats: () => openPage('stats'), design: () => openPage('design'), timeline: () => openPage('timeline'), footnote: addNote, synonyms: showSynonyms, maps: () => openPage('maps'), sources: () => openPage('sources'),
    studio: openStudio, insights: openInsights, split: splitChapter, note: quickNote, spin: () => book3d.open(proj()), board: openBoard, backups: backupDialog, show: openShow, pace: () => paceDialog(),
    help: () => help.guide(), insert: insertDialog, comments: commentList, resume: editResume, pageview: togglePageView,
    stage: () => { reader.stop(); dictation.stop(); hideSuggest(); editor.commands.blur(); stage.open(); },
    read: () => { if (reader.active) return reader.stop(); dictation.stop(); reader.start(); },
    dictate: () => { reader.stop(); if (!dictation.active) editor.commands.focus(); dictation.toggle(); },
    library: showLibrary, print: printDialog, export: exportDialog, custom: coverDialog, remove: deleteProject,
    import: () => $('#file').click(), closelib: hideLibrary, exit: () => setMode('word'),
    cloud: () => { if (drive.ready(state.settings)) runSync(true); else openSide('ajustes'); },
    open: openCover, skip: () => { $('#cover').hidden = true; editor.commands.focus(); offerTour(); },
    opts: () => $('#fbar').classList.toggle('show'),
    prev: () => modes.flip(-1), next: () => modes.flip(1),
    spell: () => { state.settings.spell = !state.settings.spell; applySettings(); persist(); runSpell(); },
    keyboard: toggleKeyboard,
    nav: () => $('main').classList.toggle('nav-closed'),
    panel: () => openSide(tab ? null : 'notas'), find: () => { openSide('buscar'); $('#q').focus(); },
    fnotes: () => { setMode('word'); openSide('notas'); }, ffind: () => { setMode('word'); openSide('buscar'); $('#q').focus(); },
    dark: () => { state.settings.dark = !state.settings.dark; state.settings.theme = ''; applySettings(); persist(); },
    look: () => openPage('look'),
    undo: () => cmd().undo().run(), redo: () => cmd().redo().run(),
    bold: () => cmd().toggleBold().run(), italic: () => cmd().toggleItalic().run(), underline: () => cmd().toggleUnderline().run(), strike: () => cmd().toggleStrike().run(),
    ul: () => cmd().toggleBulletList().run(), ol: () => cmd().toggleOrderedList().run(), sep: () => cmd().setHorizontalRule().run(),
    bigger: () => size(1), smaller: () => size(-1),
    sound: () => { state.settings.sound = !state.settings.sound; applySettings(); persist(); },
    addchap: () => { const p = proj(), c = newChapter(isScript(), p.chapters.length + 1, p.type); p.chapters.push(c); p.chapter = c.id; loadChapter(); persist(); },
    up: () => move(-1), down: () => move(1),
    delchap: () => {
      const p = proj(), c = chap();
      if (p.chapters.length === 1) return toast('El proyecto necesita al menos una parte');
      confirmDialog(`¿Borrar «${c.title}» y sus versiones? No se puede deshacer.`, 'Borrar', () => { p.chapters = p.chapters.filter(x => x !== c); p.chapter = p.chapters[0].id; loadChapter(); persist(); });
    },
  };
  function size(d) {
    const s = state.settings;
    if (modes.mode === 'book') s.bookZoom = Math.min(2, Math.max(0.7, s.bookZoom + d * 0.1));
    else s.fsize = Math.min(28, Math.max(10, s.fsize + d));
    applySettings(); modes.refresh(); persist();
  }
  function toggleKeyboard() {
    const dom = editor.view.dom, hide = dom.getAttribute('inputmode') !== 'none';
    hide ? dom.setAttribute('inputmode', 'none') : dom.removeAttribute('inputmode');
    dom.blur();
    if (hide) window.CandilAndroid?.hideKeyboard();
    document.querySelectorAll('[data-act=keyboard]').forEach(b => { b.classList.toggle('on', hide); b.textContent = hide ? 'Mostrar teclado' : 'Ocultar teclado'; });
    setTimeout(() => { editor.commands.focus(); if (!hide) window.CandilAndroid?.showKeyboard(); }, 80);
  }
  function move(d) { const l = proj().chapters, i = l.indexOf(chap()), j = i + d; if (l[j]) { [l[i], l[j]] = [l[j], l[i]]; renderNav(); persist(); } }

  // evitar que los botones le quiten el foco al texto
  for (const bar of ['#tools', '#fbar', '#quick', '#app header', '#suggest', '#modes', '#prev', '#next']) $(bar).addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) actions[b.dataset.act]();
    const mb = e.target.closest('[data-mode-btn]');
    if (mb) setMode(mb.dataset.modeBtn);
    const al = e.target.closest('[data-align]');
    if (al) cmd().setTextAlign(al.dataset.align).run();
  });
  $('#library').addEventListener('click', e => {
    const b = e.target.closest('[data-lib], [data-blank]');
    if (!b) return;
    if (b.dataset.lib) openProject(b.dataset.lib); else createProject(b.dataset.blank, b.dataset.color, b.dataset.binding);
  });
  editor.view.dom.addEventListener('click', e => {
    const id = e.target.closest?.('.cardlink')?.dataset.link, card = id && proj().cards.find(c => c.id === id);
    if (!card) return;
    setTimeout(() => {
      options = []; issue = null;
      const box = $('#suggest'), r = e.target.getBoundingClientRect();
      box.innerHTML = `<button data-card-open="${card.id}">Ver ficha de ${esc(card.name)}</button>`;
      box.style.left = Math.max(8, Math.min(r.left, innerWidth - 230)) + 'px'; box.style.top = r.bottom + 6 + 'px'; box.hidden = false;
    }, 80);
  });
  $('#suggest').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.cardOpen) { hideSuggest(); openPage('world'); return pro.card(b.dataset.cardOpen); } if (issue) applyIssue(b); else acceptSuggestion(+b.dataset.i); };
  $('#block').onchange = e => {
    const v = e.target.value, c = cmd();
    if (editor.isActive('blockquote') && v !== 'quote') c.unsetBlockquote();
    if (v === 'h1') c.setHeading({ level: 1 }); else if (v === 'h2') c.setHeading({ level: 2 }); else if (v === 'quote') c.setParagraph().setBlockquote(); else c.setParagraph();
    c.run();
  };
  $('#element').onchange = e => setEl(e.target.value);
  $('#cue').onchange = e => { if (e.target.value) insertCue(e.target.value); e.target.value = ''; };
  // Con texto seleccionado cambia solo ese trozo; sin selección, todo el documento
  $('#font').onchange = e => {
    const f = e.target.value;
    if (editor.state.selection.empty) { proj().font = f; document.documentElement.style.setProperty('--doc-font', `"${f}"`); persist(); renderSide(); editor.commands.focus(); }
    else cmd().setFontFamily(`"${f}"`).run();
  };
  for (const [id, key] of [['mood', 'mood'], ['hand', 'hand'], ['papercolor', 'paper'], ['papercolor2', 'paper'], ['candlesel', 'candle'], ['pentype', 'pen'], ['inksel', 'ink'], ['leaf', 'leaf']])
    $('#' + id).onchange = e => { state.settings[key] = e.target.value; if (key === 'paper') state.settings.theme = ''; applySettings(); modes.refresh(); persist(); };
  $('#page').onchange = e => { proj().page = e.target.value; modes.refresh(); persist(); };
  $('#ptitle').oninput = e => { setDirty(true); proj().title = e.target.value; persist(); scheduleSync(); };
  $('#chapters').onclick = e => { const li = e.target.closest('li'); if (li) { proj().chapter = li.dataset.id; loadChapter(); persist(); if (compact()) $('main').classList.add('nav-closed'); } };
  $('#chapters').onkeydown = e => { if (e.key === 'Enter') e.target.click(); };
  $('#file').onchange = e => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; };

  $('#side').addEventListener('click', e => {
    const t = e.target.closest('button, .hit');
    if (!t) return;
    const d = t.dataset, p = proj(), c = chap();
    if ('tab' in d) openSide(d.tab || null);
    else if (d.add) { p.cards.unshift({ id: uid(), kind: d.add, name: '', text: '' }); renderSide(); persist(); }
    else if (d.del) confirmDialog('¿Borrar esta ficha?', 'Borrar', () => { p.cards = p.cards.filter(k => k.id !== d.del); renderSide(); persist(); });
    else if ('snap' in d) { snapshot(c); renderSide(); persist(); }
    else if (d.restore) { const v = c.versions[+d.restore]; snapshot(c); c.doc = structuredClone(v.doc); loadChapter(); persist(); toast('Versión restaurada'); }
    else if (d.hit) goTo(d.hit, $('#q').value);
    else if (d.iss) { const i = spell.issuesOf(editor.state).find(x => x.from === +d.iss); if (i) { editor.chain().focus().setTextSelection({ from: i.from, to: i.to }).scrollIntoView().run(); setTimeout(() => showIssue(i), 60); } }
    else if ('grammar' in d) checkGrammar();
    else if ('custom' in d) coverDialog();
    else if ('backups' in d) backupDialog();
    else if (d.drive === 'connect') runSync(true);
    else if (d.drive === 'off') { state.google = {}; window.CandilAndroid?.googleSignOut?.(); drive.forget(); for (const x of state.projects) delete x.sync; persist(); renderSide(); driveStatus('Drive: conectar'); }
    else if (t.id === 'repall') replaceAll();
  });
  $('#side').addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'q') return search();
    if (d.c) { chap()[d.c] = t.value; renderNav(); }
    else if (d.k) proj().cards.find(k => k.id === t.closest('[data-card]').dataset.card)[d.k] = t.value;
    else if (d.p) {
      const p = proj();
      p[d.p] = d.p === 'size' ? Math.min(24, Math.max(9, +t.value || 13)) : d.p === 'indent' ? !!t.value : t.value;
      $('#paper').classList.toggle('indent', !isScript() && p.indent);
      document.documentElement.style.setProperty('--doc-font', `"${p.font}"`);
      document.documentElement.style.setProperty('--doc-size', p.size + 'pt');
      editor.view.dom.lang = p.lang;
      if (d.p === 'lang') { grammarList = []; scheduleSpell(50); }
      scheduleSync();
    } else if (d.s === 'daily') state.settings.daily = Math.max(50, +t.value || 500);
    else if (d.s === 'gWeb' || d.s === 'gAndroid' || d.s === 'gSecret') state.settings[d.s] = t.value.trim();
    else if (d.s) { state.settings[d.s] = !!t.value; applySettings(); scheduleSpell(50); }
    else return;
    persist(); renderStats();
  });

  document.addEventListener('keydown', e => {
    if (tour.active || !$('#stage').hidden) return;
    if (!$('#show').hidden) { if (e.key === 'Escape' && !$('#dlg').open) closeShow(); return; }
    if (!$('#board').hidden) { if (e.key === 'Escape') closeBoard(); return; }
    if (e.key === 'Escape' && (reader.active || dictation.active)) { reader.stop(); dictation.stop(); return; }
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), m = modes.mode;
    const alt = e.altKey && !mod && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
    if (alt !== false && alt >= 0) { e.preventDefault(); setMode(['word', 'focus', 'manu', 'book'][alt]); }
    else if (k === 'f11' || (mod && e.shiftKey && k === 'f')) { e.preventDefault(); setMode(m === 'focus' ? 'word' : 'focus'); }
    else if (k === 'escape' && !$('#dlg').open) {
      const m3 = document.getElementById('map3d');
      if (m3) { m3.close3d(); return; }
      if (!$('#suggest').hidden) hideSuggest();
      else if (!$('#library').hidden) hideLibrary();
      else if (m !== 'word' && !sheet.isOpen) setMode('word');
      else { e.preventDefault(); goBack(); }
    }
    else if (mod && k === 'p') { e.preventDefault(); printDialog(); }
    else if (m === 'book' && (k === 'pageup' || k === 'pagedown')) { e.preventDefault(); modes.flip(k === 'pageup' ? -1 : 1); }
    else if (mod && k === 's') { e.preventDefault(); quickSave(); }
    else if (mod && k === 'e') { e.preventDefault(); actions.export(); }
    else if (mod && k === 'k') { e.preventDefault(); openMenu(); }
    else if (mod && k === 'f') { e.preventDefault(); setMode('word'); actions.find(); }
  });
  // al salir de pantalla completa con Esc, se vuelve al modo Word
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && modes.mode !== 'word' && !window.CandilAndroid) setMode('word'); });
  const flush = () => persist(true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { flush(); runSync(false); } else runSync(false); });
  setInterval(() => !document.hidden && runSync(false), 90000);
  driveStatus(state.google?.on ? 'Drive: conectado' : 'Drive: conectar');
  if (state.settings.library) showLibrary();
  await opening(FONTS);
  $('#boot').remove();
  takeShared(); window.candilShared = takeShared;
  offerTour();
  runSync(false);
  const backup = () => backups.run().catch(e => console.warn('copia', e));
  setTimeout(backup, 4000); setInterval(backup, 10 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) backup(); });
  addEventListener('pointerdown', () => backups.renew().catch(() => {}), { once: true });
  addEventListener('pagehide', flush);
  window.candilBack = goBack;
  // en el navegador, el botón atrás hace lo mismo que en la app de Android
  if (!window.CandilAndroid) {
    addEventListener('pointerdown', () => history.pushState({ candil: 1 }, ''), { once: true });
    addEventListener('popstate', () => { if (window.candilBack()) history.pushState({ candil: 1 }, ''); else history.back(); });
  }
  if (compact()) $('main').classList.add('nav-closed');
}
start().catch(e => { console.error(e); $('#boot')?.remove(); });
