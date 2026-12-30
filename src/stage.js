// Modo escenario: texto grande sobre negro, desplazamiento automático, pedal o teclado y espejo para teleprompter
import { plain } from './io.js';
import { chips, seconds as duration, clock } from './cues.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const who = s => s.replace(/\(.*?\)/g, '').trim().toLocaleUpperCase('es');

function html(node, state) {
  if (node.type === 'text') {
    let t = chips(esc(node.text));
    for (const m of node.marks || []) { const tag = { bold: 'b', italic: 'i', underline: 'u', strike: 's' }[m.type]; if (tag) t = `<${tag}>${t}</${tag}>`; }
    return t;
  }
  if (node.type === 'hardBreak') return '<br>';
  if (node.type === 'horizontalRule') return '<p class="sep">* * *</p>';
  const inner = (node.content || []).map(n => html(n, state)).join('');
  if (node.type === 'paragraph') {
    const el = node.attrs?.el;
    if (el === 'character') state.speaker = who(plain(node));
    else if (el && el !== 'dialogue' && el !== 'parenthetical') state.speaker = '';
    const mine = (el === 'character' || el === 'dialogue') && state.speaker && state.speaker === state.me;
    return `<p${el ? ` data-el="${el}"` : ''}${mine ? ' class="mine"' : ''}>${inner || '<br>'}</p>`;
  }
  const tag = { heading: `h${node.attrs?.level || 2}`, blockquote: 'blockquote', bulletList: 'ul', orderedList: 'ol', listItem: 'li' }[node.type] || 'div';
  return `<${tag}>${inner}</${tag}>`;
}

export function createStage(root, api) {
  let playing = false, raf = 0, last = 0, pos = 0, seconds = 0, lock = null, me = '', scope = 'one', picked = null;
  const o = () => api.settings.stage = { speed: 40, size: 40, mirror: false, pedal: 'pantalla', ...api.settings.stage };
  const $ = s => root.querySelector(s);

  async function awake(on) {
    window.CandilAndroid?.keepAwake?.(on);
    try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* el equipo no lo permite */ }
  }
  // las partes que se ensayan: las de la escaleta, o la actual o todas las del texto abierto
  const all = () => picked || api.project().chapters.map(c => ({ ...c, script: api.project().type === 'guion' }));
  const chosen = () => picked || (scope === 'one' ? all().filter(c => c.id === api.chapter().id) : all());
  function body() {
    const state = { speaker: '', me }, list = chosen();
    $('.roll').innerHTML = list.map(c => { state.speaker = ''; return `<div class="${c.script ? 'script' : ''}">${list.length > 1 ? `<h1>${esc(c.title)}</h1>` : ''}${(c.doc.content || []).map(n => html(n, state)).join('')}</div>`; }).join('');
    $('.est').textContent = 'Dura unos ' + clock(list.reduce((n, c) => n + duration(c.doc, c.script, api.settings.wpm), 0));
  }
  function paint() {
    const s = o();
    $('.roll').style.fontSize = s.size + 'px';
    $('.view').classList.toggle('mirror', s.mirror);
    $('[data-s=play]').textContent = playing ? 'Pausa' : 'Empezar';
    $('[data-s=mirror]').classList.toggle('on', s.mirror);
    root.classList.toggle('playing', playing);
  }
  function tick(now) {
    if (!playing) return;
    const view = $('.view'), dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now; seconds += dt;
    // si el usuario arrastró el texto, se sigue desde donde lo dejó
    if (Math.abs(view.scrollTop - pos) > 3) pos = view.scrollTop;
    pos += dt * o().speed * o().size / 40;
    view.scrollTop = pos;
    $('time').textContent = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    if (view.scrollTop + view.clientHeight >= view.scrollHeight - 1) return play(false);
    raf = requestAnimationFrame(tick);
  }
  function play(on) {
    playing = on; last = 0; pos = $('.view').scrollTop;
    cancelAnimationFrame(raf);
    if (on) raf = requestAnimationFrame(tick);
    paint();
  }
  const jump = d => { const v = $('.view'); v.scrollTop += d * v.clientHeight * 0.6; pos = v.scrollTop; };
  const set = (k, v) => { o()[k] = v; api.save(); paint(); };
  function onKey(e) {
    const k = e.key;
    if (k === 'Escape') return close();
    // los pedales Bluetooth mandan teclas de página o flechas
    if (['PageDown', 'ArrowRight', 'ArrowDown', 'PageUp', 'ArrowLeft', 'ArrowUp', ' ', 'Enter'].includes(k)) e.preventDefault(); else return;
    const forward = ['PageDown', 'ArrowRight', 'ArrowDown'].includes(k);
    if (k === ' ' || k === 'Enter' || (o().pedal === 'pausa' && forward)) play(!playing);
    else if (o().pedal === 'pausa') jump(-1);
    else jump(forward ? 1 : -1);
  }
  function close() {
    play(false); root.hidden = true; awake(false);
    removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    api.closed();
  }
  root.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return e.target.closest('.view') ? play(!playing) : null;
    b.blur();
    const a = b.dataset.s, s = o();
    if (a === 'play') play(!playing);
    else if (a === 'top') { $('.view').scrollTop = pos = 0; seconds = 0; $('time').textContent = '0:00'; }
    else if (a === 'slower') set('speed', Math.max(8, s.speed - 6));
    else if (a === 'faster') set('speed', Math.min(220, s.speed + 6));
    else if (a === 'smaller') set('size', Math.max(20, s.size - 4));
    else if (a === 'bigger') set('size', Math.min(110, s.size + 4));
    else if (a === 'mirror') set('mirror', !s.mirror);
    else if (a === 'close') close();
  };
  root.onchange = e => {
    if (e.target.dataset.s === 'me') { me = e.target.value; body(); }
    else if (e.target.dataset.s === 'scope') { scope = e.target.value; body(); $('.view').scrollTop = pos = 0; }
    else if (e.target.dataset.s === 'pedal') set('pedal', e.target.value);
    e.target.blur();
  };

  return {
    close,
    // con una lista (la escaleta) se ensayan esas rutinas seguidas
    open(list = null) {
      const names = new Set();
      picked = list;
      for (const c of all()) if (c.script) for (const n of c.doc.content || []) if (n.attrs?.el === 'character') names.add(who(plain(n)));
      names.delete('');
      if (!names.has(me)) me = '';
      playing = false; seconds = 0; pos = 0;
      root.innerHTML = `<div class="view"><div class="roll"></div></div><div class="eye"></div>
        <div class="deck"><button data-s="play" class="primary">Empezar</button><button data-s="top">Al principio</button>
        <span>Velocidad <button data-s="slower" aria-label="Más lento">−</button><button data-s="faster" aria-label="Más rápido">+</button></span>
        <span>Letra <button data-s="smaller" aria-label="Más pequeña">A−</button><button data-s="bigger" aria-label="Más grande">A+</button></span>
        ${picked ? '' : `<select data-s="scope" aria-label="Qué mostrar"><option value="one">Esta parte</option><option value="all" ${scope === 'all' ? 'selected' : ''}>Todo</option></select>`}
        ${names.size ? `<select data-s="me" aria-label="Resaltar personaje"><option value="">Resaltar personaje…</option>${[...names].map(n => `<option ${n === me ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
        <select data-s="pedal" aria-label="Función del pedal"><option value="pantalla">Pedal: avanza pantalla</option><option value="pausa" ${o().pedal === 'pausa' ? 'selected' : ''}>Pedal: pausa y sigue</option></select>
        <button data-s="mirror">Espejo</button><time>0:00</time><span class="est"></span><button data-s="close">Salir</button></div>`;
      body(); root.hidden = false; paint(); awake(true);
      addEventListener('keydown', onKey, true);
      document.documentElement.requestFullscreen?.().catch(() => {});
    },
  };
}
