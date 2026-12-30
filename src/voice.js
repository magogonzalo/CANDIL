// Leer en voz alta y dictar. En Android usa las voces y el reconocimiento del teléfono; en el resto, los del navegador
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { blankCues } from './cues.js';

const native = () => window.CandilAndroid;
const key = new PluginKey('reading');
export const Reading = Extension.create({
  name: 'reading',
  addProseMirrorPlugins: () => [new Plugin({
    key,
    state: { init: () => DecorationSet.empty, apply(tr, set) { const r = tr.getMeta(key); if (r === undefined) return set.map(tr.mapping, tr.doc); return r ? DecorationSet.create(tr.doc, [Decoration.inline(r.from, r.to, { class: 'reading' })]) : DecorationSet.empty; } },
    props: { decorations: s => key.getState(s) },
  })],
});

/* ───── Lectura ───── */
// Frases cortas: algunos motores cortan los textos largos. Cada personaje del guion recibe un tono propio
export function sentences(doc, from, script) {
  const out = [], tones = [1, 0.8, 1.25, 0.65, 1.45, 0.9, 1.12];
  const cast = new Map();
  let speaker = '';
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // las marcas de actuación no se leen
    const el = script ? node.attrs.el : null, text = blankCues(node.textBetween(0, node.content.size, '', ' '));
    if (el === 'character') {
      speaker = text.replace(/\(.*?\)/g, '').trim().toLocaleUpperCase('es');
      if (!cast.has(speaker)) cast.set(speaker, tones[(cast.size + 1) % tones.length]);
    } else if (el && el !== 'dialogue' && el !== 'parenthetical') speaker = '';
    if (pos + node.nodeSize <= from) return false;
    for (const m of text.matchAll(/[^.!?…]+(?:[.!?…]+["»”']*|$)/g)) {
      let at = m.index, chunk = m[0];
      while (chunk.trim()) {
        let cut = chunk.length;
        if (cut > 220) cut = chunk.lastIndexOf(' ', 220) + 1 || 220;
        const part = chunk.slice(0, cut);
        if (/[\p{L}\p{N}]/u.test(part)) out.push({ from: pos + 1 + at, to: pos + 1 + at + part.length, text: part.trim(), pitch: el === 'dialogue' ? cast.get(speaker) || 1 : 1 });
        at += cut; chunk = chunk.slice(cut);
      }
    }
    return false;
  });
  return out;
}

const spoken = new Map(); let uid = 0;
window.candilSpoke = (id, ok) => { spoken.get(id)?.(ok); spoken.delete(id); };

export function createReader(editor, api) {
  let list = [], i = 0, run = 0, paused = false, rate = 1, active = false;
  const show = r => editor.view.dispatch(editor.state.tr.setMeta(key, r));
  const say = (part, lang) => new Promise(res => {
    if (native()?.speak) { const id = String(++uid); spoken.set(id, res); return native().speak(id, part.text, lang, rate, part.pitch); }
    const u = new SpeechSynthesisUtterance(part.text);
    const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    // las voces «naturales» suenan mucho mejor cuando el sistema las trae
    u.voice = voices.find(v => /natural|neural/i.test(v.name)) || voices.find(v => v.lang === lang) || voices[0] || null;
    u.lang = u.voice?.lang || lang; u.rate = rate; u.pitch = part.pitch;
    u.onend = () => res(true); u.onerror = e => res(e.error === 'interrupted' || e.error === 'canceled');
    say.last = u;
    speechSynthesis.speak(u);
  });
  const silence = () => { if (native()?.stopSpeaking) native().stopSpeaking(); else window.speechSynthesis?.cancel(); };
  async function loop() {
    const mine = ++run, lang = api.lang() === 'en' ? 'en-US' : 'es-ES';
    for (; i < list.length; i++) {
      const part = list[i];
      if (part.to > editor.state.doc.content.size) break;
      show(part);
      editor.view.domAtPos(part.from).node.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const ok = await say(part, lang);
      if (mine !== run) return;
      if (!ok) { api.toast('No hay una voz disponible para leer en este equipo'); break; }
    }
    stop();
  }
  function stop() { run++; active = false; silence(); show(null); api.ui(null); }
  return {
    get active() { return active; },
    stop,
    start() {
      if (!native()?.speak && !window.speechSynthesis) return api.toast('Este navegador no puede leer en voz alta');
      const head = editor.state.selection.head;
      list = sentences(editor.state.doc, 0, api.script());
      // empieza en la frase del cursor; si está al final, desde el principio
      i = Math.max(0, list.findIndex(s => s.to >= head));
      if (head >= editor.state.doc.content.size - 2) i = 0;
      if (!list.length) return api.toast('No hay texto que leer');
      paused = false; active = true; api.ui('read', { paused, rate });
      loop();
    },
    pause() { paused = !paused; if (paused) { run++; silence(); } else loop(); api.ui('read', { paused, rate }); },
    skip(d) { i = Math.max(0, Math.min(list.length - 1, i + d)); run++; silence(); if (!paused) loop(); else show(list[i]); },
    speed(v) { rate = v; if (!paused) { run++; silence(); loop(); } },
  };
}

/* ───── Dictado ───── */
const SIGNS = [
  [/\s*\b(punto y aparte|nuevo párrafo|nueva línea)\b\s*/gi, '\n'],
  [/\s*\bpunto y seguido\b/gi, '.'], [/\s*\bpunto y coma\b/gi, ';'], [/\s*\bdos puntos\b/gi, ':'], [/\s*\bpuntos suspensivos\b/gi, '…'],
  [/\babre (signo de )?interrogación\s*/gi, '¿'], [/\s*\b(cierra (signo de )?|signo de )interrogación\b/gi, '?'],
  [/\babre (signo de )?exclamación\s*/gi, '¡'], [/\s*\b(cierra (signo de )?|signo de )exclamación\b/gi, '!'],
  [/\babre comillas\s*/gi, '«'], [/\s*\bcierra comillas\b/gi, '»'], [/\braya de diálogo\s*/gi, '—'],
  // «punto» y «coma» solo cuentan al final de una frase dictada, para no romper «punto de vista»
  [/\s*\bpunto$/i, '.'], [/\s*\bcoma$/i, ','],
];
export const punctuate = text => SIGNS.reduce((t, [re, to]) => t.replace(re, to), text.trim());

export function createDictation(editor, api) {
  let on = false, rec = null, fails = 0;
  function insert(raw) {
    const lines = punctuate(raw).replace(/([.?!…]\s+[¿¡«—]?)(\p{Ll})/gu, (m, end, letter) => end + letter.toLocaleUpperCase('es')).split('\n');
    lines.forEach((line, i) => {
      if (i) editor.commands.keyboardShortcut('Enter');
      if (!line) return;
      const { $from } = editor.state.selection, before = $from.parent.textBetween(0, $from.parentOffset);
      let t = line;
      if (!before.trim() || /[.?!…]["»]?\s*$/.test(before)) t = t.replace(/\p{L}/u, c => c.toLocaleUpperCase('es'));
      if (before && !/[\s¿¡«—(]$/.test(before) && !/^[.,;:?!…»)]/.test(t)) t = ' ' + t;
      editor.commands.insertContent({ type: 'text', text: t });
    });
  }
  function stop(message) {
    if (!on) return;
    on = false;
    if (native()?.listen) native().stopListening(); else rec?.abort();
    api.ui(null);
    if (message) api.toast(message);
  }
  window.candilHeard = (text, done, error) => {
    if (!on) return;
    if (error) return stop(error);
    if (done && text) insert(text);
    api.ui('dictate', { partial: done ? '' : text });
  };
  function browser() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    rec = new R();
    rec.lang = api.lang() === 'en' ? 'en-US' : 'es-ES'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => {
      let partial = '';
      fails = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) insert(e.results[i][0].transcript); else partial += e.results[i][0].transcript;
      }
      api.ui('dictate', { partial });
    };
    rec.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      stop(e.error === 'not-allowed' ? 'Sin permiso para usar el micrófono' : e.error === 'network' ? 'El dictado necesita conexión, y algunos navegadores no lo ofrecen. Prueba con Chrome.' : 'El dictado no está disponible aquí');
    };
    // el navegador corta tras un silencio: se vuelve a escuchar mientras siga activado
    rec.onend = () => { if (on && ++fails < 30) rec.start(); else stop(); };
    rec.start();
  }
  return {
    get active() { return on; },
    stop,
    toggle() {
      if (on) return stop();
      if (!native()?.listen && !(window.SpeechRecognition || window.webkitSpeechRecognition)) return api.toast('Este navegador no permite dictar. Funciona en Chrome y en la app de Android.');
      on = true; fails = 0;
      api.ui('dictate', { partial: '' });
      if (native()?.listen) native().listen(api.lang() === 'en' ? 'en-US' : 'es-ES'); else { try { browser(); } catch { stop('No se pudo abrir el micrófono'); } }
    },
  };
}
