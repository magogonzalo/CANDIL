import { calm } from './calm.js';
// Modos de escritura: Word, concentración, manuscrito y libro. Se cambian sin salir del texto.
import { PAGES } from './fonts.js';
import { createPen } from './pen.js';
import { drawLamp } from './lamp.js';

const $ = s => document.querySelector(s);

// Texturas generadas en el propio dispositivo: madera del escritorio y grano del papel
function textures() {
  const make = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return `url(${c.toDataURL('image/jpeg', 0.82)})`; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wood = make(512, 512, (g, w, h) => {
    g.fillStyle = '#4a1f12'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const y = rnd() * h, a = rnd() * 0.22;
      g.strokeStyle = rnd() > 0.5 ? `rgba(20,6,2,${a * 1.6})` : `rgba(160,84,44,${a})`;
      g.lineWidth = 0.5 + rnd() * 3; g.beginPath(); g.moveTo(0, y);
      const amp = rnd() * 7, ph = rnd() * 6;
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / w * Math.PI * 2 + ph) * amp);
      g.stroke();
    }
  });
  const grain = make(256, 256, (g, w, h) => {
    g.fillStyle = '#efe6d6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > 0.5 ? `rgba(120,90,50,${rnd() * 0.09})` : `rgba(255,255,255,${rnd() * 0.25})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.5, 1); }
  });
  // borde rasgado
  const left = [], right = [];
  for (let i = 0; i <= 120; i++) { const y = (i / 120 * 100).toFixed(2) + '%'; left.push(`${(rnd() * 9).toFixed(1)}px ${y}`); right.unshift(`calc(100% - ${(rnd() * 9).toFixed(1)}px) ${y}`); }
  const st = document.documentElement.style;
  st.setProperty('--wood', wood); st.setProperty('--grain', grain); st.setProperty('--deckle', `polygon(${[...left, ...right].join(',')})`);
}

export function createModes(editor, settings, getProject) {
  const scroll = $('#scroll'), paper = $('#paper'), canvas = $('#lamp'), ctx = canvas.getContext('2d');
  const carriage = $('#carriage'), turn = $('#turn');
  const pen = createPen(settings, calm);
  let mode = 'word', x = 0, y = 0, tx = 0, ty = 0, kick = 0, raf = 0, audio, noise, typingTimer;
  let textSize = 24, H = 0, lineY = 0, book = null, spread = 0, queued = false;
  textures();

  function measure() {
    H = window.visualViewport?.height || innerHeight;
    lineY = Math.round(H * (mode === 'manu' ? (H < 520 ? 0.6 : 0.56) : (H < 520 ? 0.66 : 0.7)));
    document.documentElement.style.setProperty('--line-y', lineY + 'px');
    canvas.width = Math.ceil(innerWidth / 3); canvas.height = Math.ceil(H / 3);
    if (mode === 'book') layoutBook();
  }

  /* ───── Libro: cada columna es una página ───── */
  function layoutBook() {
    const [, wmm, hmm] = PAGES[getProject().page] || PAGES.A5;
    // en una tableta en vertical, una sola página se lee mejor
    const narrow = innerWidth < 700 || (document.body.classList.contains('tablet') && innerHeight > innerWidth), per = narrow ? 1 : 2;
    const availW = innerWidth - (narrow ? 16 : 130), availH = H - (narrow ? 130 : 150);
    const k = narrow ? availW / wmm : Math.min(availW / (wmm * per), availH / hmm);
    const pw = Math.floor(wmm * k), ph = Math.floor(hmm * k);
    const mx = Math.round(pw * 0.11), my = Math.round(ph * 0.09), cw = pw - mx * 2, ch = ph - my * 2;
    const font = Math.max(7, getProject().size * 0.3528 * k * settings.bookZoom);
    const st = document.documentElement.style;
    for (const [n, v] of Object.entries({ pw, ph, mx, my, cw, ch, bfont: font })) st.setProperty('--' + n, v + 'px');
    st.setProperty('--per', per);
    st.setProperty('--board', getProject().cover?.color || '#5b1f27');
    // el alto útil es múltiplo del renglón, para que las hojas rayadas coincidan con el texto
    const lh = Math.round(font * (getProject().type === 'cuaderno' ? 1.6 : 1.45));
    st.setProperty('--lh', lh + 'px');
    st.setProperty('--ch', Math.floor(ch / lh) * lh + 'px');
    book = { per, pw, step: pw };
  }
  const columnOf = pos => Math.max(0, Math.floor((editor.view.coordsAtPos(pos).left - editor.view.dom.getBoundingClientRect().left + 2) / book.step));
  function showSpread(n) {
    const pages = columnOf(editor.state.doc.content.size - 1) + 1;
    n = Math.max(0, Math.min(n, Math.floor((pages - 1) / book.per)));
    if (n !== spread && !calm()) {
      turn.className = ''; void turn.offsetWidth;
      turn.className = n > spread ? 'fwd' : 'back';
    }
    spread = n;
    editor.view.dom.style.transform = `translateX(${-spread * book.per * book.step}px)`;
    const first = spread * book.per + 1;
    paper.dataset.l = first; paper.dataset.r = book.per === 2 ? first + 1 : '';
    const r = paper.getBoundingClientRect(), t = turn.style;
    t.left = r.left + (book.per === 2 ? r.width / 2 : 0) + 'px'; t.top = r.top + 'px';
    t.width = r.width / book.per + 'px'; t.height = r.height + 'px';
    $('#pageinfo').textContent = `pág. ${columnOf(editor.state.selection.head) + 1} de ${pages}`;
  }

  // Coloca el texto para que el cursor quede donde toca en cada modo
  function follow() {
    queued = false;
    if (mode === 'word') return;
    const head = editor.state.selection.head;
    if (mode === 'book') {
      if (!book) return;
      paper.scrollLeft = 0;
      showSpread(Math.floor(columnOf(head) / book.per));
      if (book.per === 1) { const c = editor.view.coordsAtPos(head); if (c.bottom > H - 40 || c.top < 70) scroll.scrollTop += c.top - H * 0.45; }
      return;
    }
    scroll.scrollTop += editor.view.coordsAtPos(head).bottom - lineY;
    const c = editor.view.coordsAtPos(head);
    tx = c.left; ty = c.bottom;
    textSize = parseFloat(getComputedStyle(editor.view.dom).fontSize) || 24;
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(follow); } };

  function draw(now) {
    if (mode !== 'focus' && mode !== 'manu') return;
    x = calm() ? tx : x + (tx - x) * 0.22;
    y = calm() ? ty : y + (ty - y) * 0.22;
    kick *= 0.9;
    if (mode === 'manu') {
      pen.frame(now, tx, ty - textSize * 0.42, textSize);
    } else {
      carriage.style.transform = `translateX(${x}px)`;
      lamp(now);
    }
    raf = requestAnimationFrame(draw);
  }

  function lamp(now) {
    const k = 1 / 3;
    drawLamp(ctx, canvas.width, canvas.height, x * k, (lineY + 14) * k, Math.min(H * 0.66, innerWidth * 1.15, 660) * k,
      { warm: settings.warm, glow: settings.glow, dark: settings.mood === 'noche', breath: calm() ? 1 : 1 + kick * 0.1 + Math.sin(now / 900) * 0.022 });
  }

  // Sonidos sintetizados: tecla de máquina de escribir o roce de pluma
  function sound(key) {
    if (!settings.sound || mode === 'word') return;
    audio ||= new AudioContext();
    if (!noise) {
      noise = audio.createBuffer(1, audio.sampleRate * 0.14, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const quill = mode === 'manu', t = audio.currentTime;
    const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.Q.value = quill ? 0.8 : 1;
    f.frequency.value = quill ? 3500 + Math.random() * 2500 : key === 'Enter' ? 900 : 1800 + Math.random() * 900;
    g.gain.setValueAtTime(quill ? 0.001 : 0.5, t);
    if (quill) g.gain.linearRampToValueAtTime(0.09, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + (quill ? 0.13 : 0.04));
    s.connect(f).connect(g).connect(audio.destination); s.start(); s.stop(t + 0.14);
  }

  function typed(key) {
    kick = 1; sound(key); if (mode === 'manu') pen.key(key);
    if (mode !== 'word') {
      document.body.classList.add('typing');
      clearTimeout(typingTimer); typingTimer = setTimeout(() => document.body.classList.remove('typing'), 2500);
    }
  }
  editor.view.dom.addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && (e.key.length === 1 || ['Enter', 'Backspace', 'Unidentified'].includes(e.key))) typed(e.key); });
  addEventListener('pointermove', () => document.body.classList.remove('typing'));
  editor.on('selectionUpdate', later);
  editor.on('update', later);
  const resize = () => { if (mode !== 'word') { measure(); later(); } };
  addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  paper.addEventListener('scroll', () => { if (mode === 'book') paper.scrollLeft = 0; });
  document.fonts.addEventListener?.('loadingdone', resize);

  return {
    get mode() { return mode; },
    refresh() { spread = 0; if (mode !== 'word') { measure(); requestAnimationFrame(() => { follow(); x = tx; y = ty; pen.reset(tx, ty); }); } },
    flip(d) { showSpread(spread + d); },
    set(next) {
      if (next === mode) return editor.commands.focus(undefined, { scrollIntoView: false });
      const was = mode;
      mode = next;
      document.body.dataset.mode = mode;
      cancelAnimationFrame(raf);
      editor.view.dom.style.transform = '';
      spread = 0; scroll.scrollTop = 0; paper.scrollLeft = 0;
      if (mode === 'word') {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        editor.commands.focus(undefined, { scrollIntoView: true });
        return;
      }
      if (was === 'word') document.documentElement.requestFullscreen?.().catch(() => {});
      measure();
      editor.commands.focus(undefined, { scrollIntoView: false });
      requestAnimationFrame(() => { follow(); x = tx; y = ty; pen.reset(tx, ty); raf = requestAnimationFrame(draw); });
    },
  };
}
