// Panel desplegable de formato, al estilo de los procesadores de texto del móvil
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TINTS = ['#99ccff', '#cc99ff', '#ccffcc', '#ffcc99', '#ffe5e5', '#ffffff', '#3399ff', '#9933ff', '#66ff66', '#ffcc00', '#d46a6a', '#c0c0c0', '#0000ff', '#6600cc', '#99cc00', '#ff9900', '#993300', '#808080', '#000080', '#330066', '#008000', '#ff6600', '#800000', ''];
const STANDARD = ['#c00000', '#ffc000', '#92d050', '#00b0f0', '#7030a0', '#ffffff', '#ff0000', '#ffff00', '#00b050', '#0070c0', '#002060', ''];
const MARKERS = ['', '#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#ffb3b3', '#ffd27f', '#c6e0ff', '#d9d9d9'];
const SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 72];
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const lines = w => svg(w.map(([a, b], i) => `<path d="M${a} ${5 + i * 4.6}H${b}"/>`).join(''));
const ALIGN = { left: ['Izquierda', lines([[3, 21], [3, 14], [3, 21], [3, 14]])], center: ['Centrar', lines([[3, 21], [7, 17], [3, 21], [7, 17]])], right: ['Derecha', lines([[3, 21], [10, 21], [3, 21], [10, 21]])], justify: ['Justificar', lines([[3, 21], [3, 21], [3, 21], [3, 21]])] };
const STYLES = [['p', 'Normal'], ['h1', 'Encabezado 1'], ['h2', 'Encabezado 2'], ['h3', 'Encabezado 3'], ['h4', 'Encabezado 4'], ['h5', 'Encabezado 5'], ['enf', 'Énfasis'], ['enfuerte', 'Énfasis fuerte'], ['ensutil', 'Énfasis sutil'], ['clave', 'Puntos clave'], ['cita', 'Cita'], ['citad', 'Cita destacada'], ['refsutil', 'Referencia sutil'], ['refint', 'Referencia intensa'], ['libro', 'Título del libro'], ['lista', 'Párrafo de lista']];

export function createSheet(editor, api) {
  const root = document.querySelector('#sheet');
  let tab = 'inicio', view = '', copied = null;
  const chain = () => editor.chain().focus();
  const style = () => editor.getAttributes('textStyle');
  const block = () => editor.state.selection.$from.parent;
  const size = () => parseFloat(style().fontSize) || (block().type.name === 'heading' ? [0, 20, 16, 14, 13, 12][block().attrs.level] : api.project().size);
  const para = attrs => { const c = chain(); c.updateAttributes('paragraph', attrs).updateAttributes('heading', attrs).run(); };
  const tstyle = attrs => chain().setMark('textStyle', attrs).removeEmptyTextStyle().run();

  const btn = (cmd, label, on, title = '') => `<button data-c="${cmd}" class="${on ? 'on' : ''}" ${title ? `title="${title}" aria-label="${title}"` : ''}>${label}</button>`;
  const box = (html, cls = '') => `<div class="box ${cls}">${html}</div>`;
  const row = (cmd, label, value = '') => `<button class="line" data-c="${cmd}"><span>${label}</span><em>${esc(value)}</em><b aria-hidden="true">›</b></button>`;
  const toggle = (cmd, label, on) => `<button class="line" data-c="${cmd}" role="switch" aria-checked="${on}"><span>${label}</span><i class="sw ${on ? 'on' : ''}"></i></button>`;
  const swatches = (cmd, colors, current, shape) => colors.map(c => `<button data-c="${cmd}:${c}" class="${shape} ${(current || '') === c ? 'on' : ''}" style="--k:${c || 'transparent'}" aria-label="${c || 'Automático'}">${shape === 'letter' ? 'A' : c ? '' : '⊘'}</button>`).join('');
  const marks = () => [btn('bold', '<b>B</b>', editor.isActive('bold'), 'Negrita'), btn('italic', '<i>I</i>', editor.isActive('italic'), 'Itálica'),
    btn('underline', '<u>U</u>', editor.isActive('underline'), 'Subrayado'), btn('strike', '<s>ab</s>', editor.isActive('strike'), 'Tachado'), btn('vert:super', 'x<sup>2</sup>', style().vert === 'super', 'Superíndice')];
  const styleNow = () => editor.isActive('blockquote') ? (editor.getAttributes('blockquote').strong ? 'citad' : 'cita') : block().type.name === 'heading' ? 'h' + block().attrs.level : editor.isActive('bulletList') ? 'lista' : 'p';

  function inicio() {
    const p = api.project(), a = block().attrs, script = p.type === 'guion';
    const quick = script
      ? Object.entries(api.elements).map(([k, v]) => btn('el:' + k, v, a.el === k)).join('')
      : ['h1', 'h2', 'h3'].map((h, i) => btn('style:' + h, `<span class="h${i + 1}">Encabezado${i + 1}</span>`, styleNow() === h)).join('') + btn('style:p', 'Normal', styleNow() === 'p') + btn('view:estilo', '•••', false, 'Más estilos');
    return `<h4>Formato de fuente</h4>${box(`<div class="row">${marks().join('')}${btn('view:fuentemas', '•••', false, 'Más formato')}</div>
      <div class="row styles">${quick}</div>
      ${script ? '' : row('view:fuente', 'A&ensp;Fuente', (style().fontFamily || p.font).replace(/"/g, ''))}
      <div class="line"><span>A<small>A</small>&ensp;Tamaño de fuente</span><button data-c="size:-1" aria-label="Más pequeña">−</button><select data-v="size" aria-label="Tamaño">${[...new Set([...SIZES, size()])].sort((x, y) => x - y).map(n => `<option ${n === size() ? 'selected' : ''}>${n}</option>`).join('')}</select><button data-c="size:1" aria-label="Más grande">+</button></div>
      <div class="row">${swatches('color', ['', '#c00000', '#ffc000', '#92d050', '#00b0f0'], style().color, 'letter')}${btn('view:color', '•••', false, 'Más colores')}</div>`)}
      <h4>Copiar formato</h4>${box(`<div class="row">${btn('copy', 'Copiar formato')}${`<button data-c="paste" ${copied ? '' : 'disabled'}>Pegar formato</button>`}</div>`)}
      <h4>Resaltado</h4>${box(`<div class="row">${swatches('mark', MARKERS.slice(0, 5), style().backgroundColor, 'dot')}${btn('view:resaltado', '•••', false, 'Más colores')}</div>`)}
      <h4>Párrafos</h4>${box(`<div class="row">${Object.entries(ALIGN).map(([k, [t, icon]]) => btn('align:' + k, icon, editor.isActive({ textAlign: k }) || (k === 'left' && !a.textAlign), t)).join('')}</div>
      ${row('view:espacio', 'Espacio', a.lh ? `Múltiple (${a.lh})` : 'Normal')}${row('view:parrafo', 'Formato de párrafo')}`)}
      ${script ? '' : `<h4>Número</h4>${box(`<div class="row">${btn('list:none', '⊘', !editor.isActive('bulletList') && !editor.isActive('orderedList'), 'Sin lista')}${btn('list:dot', '• ≡', editor.isActive('bulletList') && !editor.getAttributes('bulletList').dot, 'Viñetas')}${btn('list:circle', '○ ≡', editor.getAttributes('bulletList').dot === 'circle', 'Viñetas huecas')}${btn('list:num', '1. ≡', editor.isActive('orderedList'), 'Numerada')}</div>
      <div class="row">${btn('level:1', 'Aumentar')}${btn('level:-1', 'Disminuir')}</div><div class="row">${btn('restart', 'Empezar de nuevo')}${btn('continue', 'Continuar')}</div>
      ${toggle('autonum', 'Numeración automática', api.settings.autonum)}`)}
      <h4>Columnas</h4>${box(`<div class="row">${[1, 2, 3].map(n => btn('cols:' + n, ['Una', 'Dos', 'Tres'][n - 1], (api.chapter().columns || 1) === n)).join('')}</div>`)}`}`;
  }
  function insertar() {
    return `<h4>Insertar</h4>${box(`${row('ins:sep', '* * *&ensp;Separador de escena')}${row('ins:raya', '—&ensp;Raya de diálogo')}${row('ins:comillas', '« »&ensp;Comillas')}${row('ins:fecha', 'Fecha de hoy')}${row('ins:salto', 'Salto de línea')}${row('ins:parte', 'Nueva parte')}`)}
      <h4>Marcas de actuación</h4>${box(`<div class="row wrap">${['PAUSA', 'MÚSICA', 'LUZ', 'OBJETO', 'RISA', 'APLAUSO'].map(k => btn('cue:' + k, k[0] + k.slice(1).toLowerCase())).join('')}</div>`)}
      <h4>Capítulo</h4>${box(`${row('act:split', 'Dividir aquí en dos partes')}${row('act:note', 'Nota rápida')}${row('act:footnote', 'Nota al pie')}`)}
      <h4>Signos</h4>${box(`<div class="row wrap">${['¿', '?', '¡', '!', '…', '–', '°', '€', '©', '§', '♪', '★'].map(s => btn('text:' + s, s)).join('')}</div>`)}`;
  }
  function ver() {
    const s = api.settings, p = api.project();
    const select = (key, label, map, val) => `<label class="line"><span>${label}</span><select data-v="${key}">${Object.entries(map).map(([k, v]) => `<option value="${k}" ${String(val) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
    return `<h4>Modo de escritura</h4>${box(`<div class="row">${[['word', 'Word'], ['focus', 'Concentración'], ['manu', 'Manuscrito'], ['book', 'Libro']].map(([k, v]) => btn('mode:' + k, v, api.mode() === k)).join('')}</div>`)}
      <h4>Hoja</h4>${box(`${select('paper', 'Color de la hoja', { blanco: 'Blanca', calido: 'Cálida', sepia: 'Sepia' }, s.paper)}${select('page', 'Tamaño de página', api.pages, p.page)}${toggle('dark', 'Modo oscuro', s.dark)}`)}
      <h4>Concentración y manuscrito</h4>${box(`${select('mood', 'Ambiente', { atardecer: 'Atardecer', noche: 'Noche', papel: 'Papel' }, s.mood)}${row('act:studio', 'Estudio de la máquina de escribir')}${select('pen', 'Con qué escribes', { pluma: 'Estilográfica', ave: 'Pluma de ave', lapiz: 'Lápiz' }, s.pen)}${select('ink', 'Tinta', { negra: 'Negra', azul: 'Azul', sepia: 'Sepia', roja: 'Roja' }, s.ink)}${select('leaf', 'Hoja a mano', { lisa: 'Pergamino liso', rayada: 'Pergamino rayado' }, s.leaf)}${select('candle', 'Vela', { izquierda: 'A la izquierda', arriba: 'Arriba', derecha: 'A la derecha' }, s.candle)}${select('hand', 'Letra a mano', Object.fromEntries(api.hands.map(h => [h, h])), s.hand)}${toggle('sound', 'Sonido al escribir', s.sound)}`)}
      <h4>Herramientas</h4>${box(`${row('act:board', 'Tarjetas')}${row('act:show', 'Escaleta del show')}${row('act:stage', 'Escenario')}${row('act:pace', 'Mi ritmo al hablar')}${row('act:help', 'Ver el recorrido')}`)}`;
  }
  function revisar() {
    const text = editor.state.doc.textContent, all = api.project().chapters.reduce((n, c) => n + api.length(c.doc), 0);
    return `<h4>Texto completo: ${all.toLocaleString('es')} caracteres</h4>${box(`<div class="line"><span>Esta parte</span><em>${text.length.toLocaleString('es')} caracteres</em></div>`)}
      <h4>Revisar</h4>${box(`${toggle('act:spell', 'Corrector', api.settings.spell)}${row('act:find', 'Buscar y reemplazar')}${row('act:panel', 'Notas y fichas')}${row('act:read', 'Escuchar')}${row('act:dictate', 'Dictar')}${row('act:insights', 'Informe del texto')}${row('act:note', 'Nota rápida')}${row('act:synonyms', 'Sinónimos')}`)}
      <h4>Mientras escribes</h4>${box(`${toggle('pref:smart', 'Puntuación inteligente', api.settings.smart)}<label class="line"><span>Comillas</span><select data-v="quotes">${Object.entries({ angulares: '« »', inglesas: '“ ”', rectas: '" "' }).map(([k, v]) => `<option value="${k}" ${api.settings.quotes === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${toggle('pref:cleanPaste', 'Pegar sin formato ajeno', api.settings.cleanPaste)}${toggle('pref:typeScroll', 'Renglón siempre a media altura', api.settings.typeScroll)}${toggle('pref:dim', 'Atenuar los otros párrafos', api.settings.dim)}`)}`;
  }
  const SUB = {
    fuentemas: ['Estilo de fuente', () => box(`<div class="row">${[...marks().filter((m, i) => i !== 2), btn('vert:sub', 'x<sub>2</sub>', style().vert === 'sub', 'Subíndice')].join('')}</div><div class="row">${btn('caps:upper', 'Todo en mayúsculas', style().caps === 'upper')}${btn('caps:small', 'Versalitas', style().caps === 'small')}</div>`) +
      `<h4>Subrayado</h4>${box(`<div class="row">${[['', 'solid'], ['dashed', 'dashed'], ['wavy', 'wavy']].map(([k, css]) => btn('line:' + k, `<span style="text-decoration:underline ${css}">U</span>`, editor.isActive('underline') && (editor.getAttributes('underline').line || '') === k)).join('')}</div><div class="row">${swatches('ink', ['', '#00b0f0', '#ffd400', '#c00000'], editor.getAttributes('underline').ink, 'dot')}</div>`)}`],
    estilo: ['Estilo', () => box(STYLES.map(([k, v]) => `<button class="line" data-c="style:${k}"><span class="s-${k}">${v}</span>${styleNow() === k ? '<em>✓</em>' : ''}</button>`).join(''))],
    fuente: ['Fuente', () => box(api.fonts.map(f => `<button class="line" data-c="font:${f}"><span style="font-family:'${f}'">${f}</span>${(style().fontFamily || api.project().font).replace(/"/g, '') === f ? '<em>✓</em>' : ''}</button>`).join(''))],
    color: ['Color de fuente', () => box(`<div class="grid">${swatches('color', TINTS, style().color, 'letter')}</div>`) + `<h4>Colores estándar</h4>` + box(`<div class="grid">${swatches('color', STANDARD, style().color, 'letter')}</div>`)],
    resaltado: ['Resaltado', () => box(`<div class="grid">${swatches('mark', MARKERS, style().backgroundColor, 'dot')}</div>`)],
    espacio: ['Espacio entre líneas', () => box([['', 'Normal'], ['1', 'Sencillo'], ['1.15', '1,15'], ['1.5', '1,5'], ['2', 'Doble']].map(([v, l]) => `<button class="line" data-c="lh:${v}"><span>${l}</span>${(block().attrs.lh || '') === v ? '<em>✓</em>' : ''}</button>`).join(''))],
    parrafo: ['Formato de párrafo', () => box(toggle('first', 'Sangría de primera línea', !!block().attrs.first) + `<div class="row">${btn('indent:1', 'Más sangría')}${btn('indent:-1', 'Menos sangría')}</div><div class="row">${btn('after:', 'Sin espacio después', !block().attrs.after)}${btn('after:6', '6 pt', block().attrs.after === '6')}${btn('after:12', '12 pt', block().attrs.after === '12')}</div>`)],
  };

  function render() {
    if (root.hidden) return;
    const keep = root.querySelector('.body')?.scrollTop || 0, same = root.dataset.view === view + tab;
    const kb = `<button data-c="keyboard" aria-label="Volver al teclado" title="Teclado">${svg('<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M7 15h10"/>')}</button>`;
    const head = view
      ? `<button data-c="view:" aria-label="Volver">‹</button><strong>${SUB[view][0]}</strong>${kb}`
      : `<nav>${[['inicio', 'Inicio'], ['insertar', 'Insertar'], ['ver', 'Ver'], ['revisar', 'Revisar']].map(([k, v]) => `<button data-c="tab:${k}" class="${tab === k ? 'on' : ''}">${v}</button>`).join('')}</nav>${kb}<button data-c="close" aria-label="Cerrar">✕</button>`;
    root.innerHTML = `<header>${head}</header><div class="body">${view ? SUB[view][1]() : { inicio, insertar, ver, revisar }[tab]()}</div>`;
    root.dataset.view = view + tab;
    if (same) root.querySelector('.body').scrollTop = keep;
  }

  function applyStyle(k) {
    const c = chain();
    if (k === 'p' || /^h\d$/.test(k)) {
      if (editor.isActive('blockquote')) c.unsetBlockquote();
      if (editor.isActive('bulletList')) c.liftListItem('listItem');
      (k === 'p' ? c.setParagraph() : c.setHeading({ level: +k[1] })).unsetAllMarks().run();
      return;
    }
    if (k === 'cita' || k === 'citad') { if (!editor.isActive('blockquote')) c.setBlockquote(); c.updateAttributes('blockquote', { strong: k === 'citad' ? '1' : null }).run(); return; }
    if (k === 'lista') { if (!editor.isActive('bulletList')) c.toggleBulletList().run(); return; }
    // estilos de letra: sin selección se aplican a la palabra donde está el cursor
    const sel = editor.state.selection;
    if (sel.empty) {
      const $p = sel.$from, text = $p.parent.textBetween(0, $p.parent.content.size, '', ' ');
      let a = $p.parentOffset, b = a;
      while (a && /[\p{L}\p{N}]/u.test(text[a - 1])) a--;
      while (b < text.length && /[\p{L}\p{N}]/u.test(text[b])) b++;
      if (b > a) c.setTextSelection({ from: $p.start() + a, to: $p.start() + b });
    }
    c.unsetAllMarks();
    const t = attrs => c.setMark('textStyle', attrs);
    if (k === 'enf') c.setItalic();
    if (k === 'enfuerte') { c.setBold().setItalic(); t({ color: '#0070c0' }); }
    if (k === 'ensutil') { c.setItalic(); t({ color: '#808080' }); }
    if (k === 'clave') c.setBold();
    if (k === 'refsutil') t({ caps: 'small', color: '#808080' });
    if (k === 'refint') { c.setBold().setUnderline(); t({ caps: 'small', color: '#0070c0' }); }
    if (k === 'libro') c.setBold().setItalic();
    c.run();
  }

  function run(cmd) {
    const [name, ...rest] = cmd.split(':'), v = rest.join(':');
    const sel = editor.state.selection;
    if (name === 'tab') { tab = v; view = ''; }
    else if (name === 'view') view = v;
    else if (name === 'close') return close();
    else if (name === 'keyboard') return close(true);
    else if (name === 'bold') chain().toggleBold().run();
    else if (name === 'italic') chain().toggleItalic().run();
    else if (name === 'underline') chain().toggleUnderline().run();
    else if (name === 'strike') chain().toggleStrike().run();
    else if (name === 'vert') tstyle({ vert: style().vert === v ? null : v });
    else if (name === 'caps') tstyle({ caps: style().caps === v ? null : v });
    else if (name === 'line' || name === 'ink') {
      const now = editor.getAttributes('underline');
      chain().setMark('underline', { ...now, [name]: v || null }).run();
    } else if (name === 'color') tstyle({ color: v || null });
    else if (name === 'mark') tstyle({ backgroundColor: v || null });
    else if (name === 'size') tstyle({ fontSize: Math.max(8, Math.min(72, size() + +v)) + 'pt' });
    else if (name === 'font') tstyle({ fontFamily: `"${v}"` });
    else if (name === 'style') applyStyle(v);
    else if (name === 'el') chain().updateAttributes('paragraph', { el: v }).run();
    else if (name === 'align') chain().setTextAlign(v).run();
    else if (name === 'lh') para({ lh: v || null });
    else if (name === 'after') para({ after: v || null });
    else if (name === 'first') para({ first: block().attrs.first ? null : '1' });
    else if (name === 'indent') para({ ind: String(Math.max(0, Math.min(6, (+block().attrs.ind || 0) + +v))).replace(/^0$/, '') || null });
    else if (name === 'level') {
      if (editor.isActive('listItem')) (v === '1' ? chain().sinkListItem('listItem') : chain().liftListItem('listItem')).run();
      else run('indent:' + v);
    } else if (name === 'list') {
      const c = chain();
      if (v === 'none') { if (editor.isActive('listItem')) c.liftListItem('listItem').run(); }
      else if (v === 'num') { if (!editor.isActive('orderedList')) c.toggleOrderedList().run(); }
      else { if (!editor.isActive('bulletList')) c.toggleBulletList(); c.updateAttributes('bulletList', { dot: v === 'circle' ? 'circle' : null }).run(); }
    } else if (name === 'restart' || name === 'continue') {
      if (!editor.isActive('orderedList')) return api.toast('Pon el cursor en una lista numerada');
      let before = 1;
      editor.state.doc.descendants((n, pos) => { if (n.type.name === 'orderedList' && pos + n.nodeSize <= sel.from) before = (n.attrs.start || 1) + n.childCount; });
      chain().updateAttributes('orderedList', { start: name === 'restart' ? 1 : before }).run();
    } else if (name === 'autonum') { api.settings.autonum = !api.settings.autonum; api.save(); }
    else if (name === 'cols') api.columns(+v);
    else if (name === 'copy') {
      const b = block().attrs;
      copied = { marks: editor.state.storedMarks || (sel.empty ? sel.$from.marks() : sel.$from.marksAcross(sel.$to) || []), para: { textAlign: b.textAlign, lh: b.lh, after: b.after, ind: b.ind, first: b.first } };
      api.toast('Formato copiado. Selecciona el texto y toca «Pegar formato».');
    } else if (name === 'paste' && copied) {
      const c = chain().unsetAllMarks();
      for (const m of copied.marks) c.setMark(m.type.name, m.attrs);
      c.run(); para(copied.para);
    } else if (name === 'ins') {
      if (v === 'sep') chain().setHorizontalRule().run();
      else if (v === 'raya') chain().insertContent('—').run();
      else if (v === 'comillas') { chain().insertContent('«»').run(); chain().setTextSelection(editor.state.selection.from - 1).run(); }
      else if (v === 'fecha') chain().insertContent(new Date().toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })).run();
      else if (v === 'salto') chain().setHardBreak().run();
      else { close(); return api.act('addchap'); }
    } else if (name === 'cue') api.cue(v);
    else if (name === 'text') chain().insertContent(v).run();
    else if (name === 'mode') { if (v === 'focus') close(); api.setMode(v); }
    else if (name === 'dark' || name === 'sound') api.act(name);
    else if (name === 'pref') api.set(v, !api.settings[v]);
    else if (name === 'act') {
      if (v !== 'spell') close();
      return api.act(v), render();
    }
    render();
  }

  function open() {
    view = '';
    root.hidden = false;
    api.opened(true);
    render();
  }
  function close(keyboard = false) {
    if (root.hidden) return;
    root.hidden = true;
    api.opened(false, keyboard);
  }
  root.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (b?.dataset.c) run(b.dataset.c); });
  root.addEventListener('change', e => {
    const k = e.target.dataset.v, v = e.target.value;
    if (k === 'size') tstyle({ fontSize: v + 'pt' });
    else if (k) api.set(k, v);
    render();
  });
  editor.on('selectionUpdate', render);
  return {
    open, close, toggle: () => root.hidden ? open() : close(),
    get isOpen() { return !root.hidden; },
    back() { if (view) { view = ''; render(); } else close(); },
  };
}
