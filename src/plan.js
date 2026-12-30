// Planificación: metas, estadísticas, calendario, tablero libre, series y alfabetos
import { readImage } from './rich.js';
import { save, nameFor } from './io.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const num = n => Math.round(n).toLocaleString('es');
const iso = d => d.toLocaleDateString('sv');
const day = back => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - back); return d; };
const nice = d => d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
const LETTERS = 'abcdefghijklmnñopqrstuvwxyz';
const GREG = 'Enero 31|Febrero 28|Marzo 31|Abril 30|Mayo 31|Junio 30|Julio 31|Agosto 31|Septiembre 30|Octubre 31|Noviembre 30|Diciembre 31';
const WEEK = 'Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo';

export const parseCalendar = c => {
  const months = String(c.months || GREG).split(/[|\n]/).map(x => x.trim().match(/^(.*?)\s+(\d+)$/)).filter(Boolean).map(m => ({ name: m[1], days: Math.max(1, Math.min(400, +m[2])) }));
  const week = String(c.week || WEEK).split(/[|\n]/).map(x => x.trim()).filter(Boolean);
  return { months: months.length ? months : [{ name: 'Mes', days: 30 }], week: week.length ? week : ['Día'] };
};
// día absoluto desde el año 0: con él se ordena y se sabe en qué día de la semana cae
export const absolute = (cal, d) => d.y * cal.months.reduce((n, m) => n + m.days, 0) + cal.months.slice(0, d.m).reduce((n, m) => n + m.days, 0) + d.d - 1;
export const weekday = (cal, d) => ((absolute(cal, d) % cal.week.length) + cal.week.length) % cal.week.length;

export function yearSummary(log, year) {
  const days = Object.entries(log).filter(([k, v]) => k.startsWith(year + '-') && v > 0).sort(([a], [b]) => a.localeCompare(b));
  let best = ['', 0], streak = 0, top = 0, last = null; const months = Array(12).fill(0);
  for (const [k, v] of days) {
    if (v > best[1]) best = [k, v];
    months[+k.slice(5, 7) - 1] += v;
    const t = Date.parse(k + 'T12:00:00Z');
    streak = last !== null && Math.round((t - last) / 864e5) === 1 ? streak + 1 : 1; last = t; top = Math.max(top, streak);
  }
  return { total: days.reduce((n, [, v]) => n + v, 0), days: days.length, best, streak: top, months };
}

export function createPlan(root, api, head, render) {
  let range = 28, month = 0, year = 1, calView = 'list', boardId = null, mode = 'move', color = '#7d2430', alphaId = null, letter = 'a', phrase = 'candil', drag = null, stroke = null;
  const P = () => api.project();
  const log = () => api.log();

  /* ── Tablero libre ── */
  const boards = () => P().boards ||= [];
  const board = () => boards().find(b => b.id === boardId) || boards()[0];
  const points = s => s.map(q => q.join(',')).join(' ');
  // el pulso del dedo se redondea al dibujar; el trazo original se guarda tal cual
  function smooth(p) {
    if (p.length < 3) return p;
    let s = p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q);
    for (let n = 0; n < 2; n++) s = [s[0], ...s.slice(0, -1).flatMap((a, i) => { const b = s[i + 1]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; }), s[s.length - 1]];
    return s.map(q => q.map(v => Math.round(v * 10) / 10));
  }
  const item = it => `<div class="bitem ${it.type}" data-item="${it.id}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px${it.type === 'color' ? `;background:${it.color}` : ''}">
    <div class="grab"><button data-pl="small" aria-label="Más pequeño">−</button><button data-pl="big" aria-label="Más grande">+</button><button data-pl="unitem" aria-label="Quitar">✕</button></div>
    ${it.type === 'note' ? `<textarea data-pf="note" rows="4" placeholder="Nota">${esc(it.text)}</textarea>` : it.type === 'image' ? `<img src="${it.src}" alt="" draggable="false">` : `<input type="color" data-pf="swatch" value="${it.color}" aria-label="Color">`}</div>`;
  const place = it => { const s = root.querySelector('.canvaswrap'); Object.assign(it, { id: uid(), x: (s?.scrollLeft || 0) + 20 + board().items.length % 5 * 18, y: (s?.scrollTop || 0) + 20 + board().items.length % 5 * 18 }); board().items.push(it); api.save(); render(); };

  /* ── Alfabetos ── */
  const alphas = () => P().alphabets ||= [];
  const alpha = () => alphas().find(a => a.id === alphaId) || alphas()[0];
  const glyph = (a, ch, x = 0, s = 1) => `<g transform="translate(${x} 0) scale(${s})">${(a.glyphs[ch] || []).map(l => `<polyline points="${points(smooth(l))}" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</g>`;
  function written(a, text) {
    let x = 0;
    const g = [...text.toLocaleLowerCase('es')].map(ch => {
      const c = ch === 'ñ' ? ch : ch.normalize('NFD')[0];
      const at = x; x += c === ' ' ? 45 : 80;
      return c === ' ' ? '' : a.glyphs[c] ? glyph(a, c, at, .75) : `<text x="${at + 37}" y="55" text-anchor="middle" font-size="34" fill="currentColor" opacity=".35">${esc(c)}</text>`;
    }).join('');
    return { w: Math.max(x, 80), svg: g };
  }
  function alphaImage(done) {
    const t = written(alpha(), phrase), svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${t.w}" height="90" viewBox="0 0 ${t.w} 90" color="#26201a"><rect width="100%" height="100%" fill="#fff"/><g transform="translate(0 8)">${t.svg}</g></svg>`, img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = t.w * 2; c.height = 180; c.getContext('2d').drawImage(img, 0, 0, c.width, 180); done(c); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ── Series y versiones ── */
  const seriesOf = p => api.projects().filter(x => x.series?.name && x.series.name === p.series?.name).sort((a, b) => (+a.series.n || 0) - (+b.series.n || 0));

  const views = {
    goals() {
      const p = P(), total = api.words(p), goal = +p.goal || 0, left = Math.max(0, goal - total);
      const pace = Array.from({ length: 28 }, (_, i) => Math.max(0, log()[iso(day(i))] || 0)).reduce((a, b) => a + b, 0) / 28;
      const until = p.deadline ? Math.ceil((new Date(p.deadline + 'T12:00') - day(0)) / 864e5) : null;
      return head('Metas') + `<div class="showbody"><label class="field">Palabras que quieres que tenga<input type="number" min="0" step="1000" data-pf="goal" value="${goal || ''}" placeholder="50000"></label>
        <label class="field">Fecha límite<input type="date" data-pf="deadline" value="${p.deadline || ''}"></label>
        <p class="lead">${num(total)} palabras${goal ? ` de ${num(goal)}` : ''}</p>${goal ? `<div class="bar"><i style="width:${Math.min(100, total / goal * 100)}%"></i></div>` : ''}
        ${!goal ? '<p>Pon una meta y te diré cuánto escribir cada día.</p>' : !left ? '<div class="note">Meta cumplida.</div>' : `
          ${until === null ? '' : until > 0 ? `<div class="note">Te faltan ${num(left)} palabras y ${until} días: <b>${num(Math.ceil(left / until))} al día</b>.</div>` : `<div class="note">La fecha límite ya llegó y faltan ${num(left)} palabras.</div>`}
          <div class="note">${pace >= 1 ? `A tu ritmo de las últimas 4 semanas (${num(pace)} al día) terminarías el <b>${nice(day(-Math.ceil(left / pace)))}</b>.` : 'Cuando escribas unos días estimaré cuándo terminas.'}</div>`}</div>`;
    },
    stats() {
      const goal = api.goal(), days = Array.from({ length: range }, (_, i) => { const d = day(range - 1 - i); return { d, n: Math.max(0, log()[iso(d)] || 0) }; });
      const top = Math.max(goal, ...days.map(x => x.n)), sum = days.reduce((s, x) => s + x.n, 0), wrote = days.filter(x => x.n).length;
      const y = day(0).getFullYear(), s = yearSummary(log(), y), peak = Math.max(1, ...s.months);
      const books = api.projects().map(p => [p.title || 'Sin título', api.words(p)]).sort((a, b) => b[1] - a[1]);
      return head('Estadísticas') + `<div class="showbody"><div class="row">${[7, 28, 84].map(n => `<button data-pl="range" data-id="${n}" class="${range === n ? 'on' : ''}">${n} días</button>`).join('')}</div>
        <dl><div><dt>Hoy</dt><dd>${num(days.at(-1).n)}</dd></div><div><dt>En ${range} días</dt><dd>${num(sum)}</dd></div><div><dt>Días escritos</dt><dd>${wrote}</dd></div><div><dt>Media al escribir</dt><dd>${num(wrote ? sum / wrote : 0)}</dd></div></dl>
        <div class="chart ${range > 40 ? 'dense' : ''}">${days.map(x => `<i title="${x.d.toLocaleDateString('es')}: ${x.n}" class="${x.n >= goal ? 'met' : ''}" style="height:${x.n / top * 100}%"></i>`).join('')}<s style="bottom:${goal / top * 100}%"></s></div>
        <p class="hint">La línea marca tu meta diaria de ${goal} palabras.</p>
        <h3>Sprint de escritura</h3><div class="row">${[10, 15, 25].map(m => `<button data-sprint="${m}">${m} minutos</button>`).join('')}</div>
        <label class="check"><input type="checkbox" data-pf="nodelete" ${api.settings.noDelete ? 'checked' : ''}> Sprint sin borrar: solo se puede avanzar</label>
        <h3>Tu año ${y}</h3><dl><div><dt>Palabras</dt><dd>${num(s.total)}</dd></div><div><dt>Días escritos</dt><dd>${s.days}</dd></div><div><dt>Racha más larga</dt><dd>${s.streak}</dd></div><div><dt>Mejor día</dt><dd>${num(s.best[1])}</dd></div></dl>
        <div class="chart months">${s.months.map((n, i) => `<i class="met" title="${num(n)}" style="height:${n / peak * 100}%"></i>`).join('')}</div><div class="monthnames">${'EFMAMJJASOND'.split('').map(c => `<span>${c}</span>`).join('')}</div>
        <h3>Tus textos</h3>${books.map(([t, n]) => `<div class="bookrow"><span>${esc(t)}</span><em>${num(n)}</em></div>`).join('')}</div>`;
    },
    calendar() {
      const p = P(), cfg = p.calendar ||= {}, cal = parseCalendar(cfg), ev = p.events ||= [];
      month = Math.min(month, cal.months.length - 1);
      const dated = ev.map((v, i) => ({ v, i })).filter(x => x.v.date).sort((a, b) => absolute(cal, a.v.date) - absolute(cal, b.v.date));
      const label = d => `${cal.week[weekday(cal, d)]} ${d.d} de ${cal.months[d.m]?.name || '?'} del año ${d.y}`;
      let h = head('Calendario') + `<div class="showbody"><div class="row"><button data-pl="calview" data-id="list" class="${calView === 'list' ? 'on' : ''}">Lista</button><button data-pl="calview" data-id="month" class="${calView === 'month' ? 'on' : ''}">Mes</button><button data-pl="newevent" class="primary">+ Suceso con fecha</button></div>`;
      if (calView === 'month') {
        const first = weekday(cal, { y: year, m: month, d: 1 }), n = cal.months[month].days;
        h += `<div class="row rel"><select data-pf="month" aria-label="Mes">${cal.months.map((m, i) => `<option value="${i}" ${i === month ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select><input type="number" data-pf="year" value="${year}" aria-label="Año"></div>
          <div class="calgrid" style="grid-template-columns:repeat(${cal.week.length},1fr)">${cal.week.map(w => `<b>${esc(w.slice(0, 3))}</b>`).join('')}${'<span></span>'.repeat(first)}${Array.from({ length: n }, (_, i) => {
            const here = dated.filter(x => x.v.date.y === year && x.v.date.m === month && x.v.date.d === i + 1);
            return `<span class="${here.length ? 'has' : ''}">${i + 1}${here.map(x => `<small>${esc(x.v.what || '•')}</small>`).join('')}</span>`;
          }).join('')}</div>`;
      } else h += dated.map(({ v, i }) => `<div class="event" data-cal="${i}"><b>${esc(label(v.date))}</b>
          <div class="row rel"><input type="number" data-pf="d" value="${v.date.d}" min="1" aria-label="Día"><select data-pf="m" aria-label="Mes">${cal.months.map((m, k) => `<option value="${k}" ${k === v.date.m ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select><input type="number" data-pf="y" value="${v.date.y}" aria-label="Año"></div>
          <textarea data-pf="what" rows="2" placeholder="Qué pasa">${esc(v.what)}</textarea><button data-pl="unevent">Borrar</button></div>`).join('') || '<p>Los sucesos con fecha se ordenan solos y aparecen también en la línea de tiempo.</p>';
      return h + `<details><summary>Inventar el calendario</summary><label class="field">Meses y días de cada uno (uno por línea)<textarea data-pf="months" rows="6">${esc((cfg.months || GREG).replaceAll('|', '\n'))}</textarea></label><label class="field">Días de la semana (uno por línea)<textarea data-pf="week" rows="4">${esc((cfg.week || WEEK).replaceAll('|', '\n'))}</textarea></label><button data-pl="apply">Aplicar</button></details></div>`;
    },
    moodboard() {
      const b = board();
      boardId = b?.id;
      let h = head('Tablero libre') + `<div class="showbody wide"><div class="row">${boards().map(x => `<button data-pl="board" data-id="${x.id}" class="${x.id === boardId ? 'on' : ''}">${esc(x.name)}</button>`).join('')}<button data-pl="newboard">+ Tablero</button></div>`;
      if (!b) return h + '<p>Junta notas, imágenes, muestras de color y dibujos para inspirarte.</p></div>';
      return h + `<input data-pf="boardname" value="${esc(b.name)}" aria-label="Nombre del tablero">
        <div class="row"><button data-pl="note">+ Nota</button><label class="filebtn">+ Imagen<input type="file" accept="image/*" data-pf="bimage" hidden></label><button data-pl="swatch">+ Color</button><button data-pl="pen" class="${mode === 'draw' ? 'on' : ''}">Dibujar</button>${mode === 'draw' ? `<input type="color" data-pf="ink" value="${color}" aria-label="Color del trazo">` : ''}<button data-pl="undo">Deshacer trazo</button><button data-pl="delboard">Borrar tablero</button></div>
        <div class="canvaswrap"><div class="canvas ${mode}"><svg width="1200" height="1600">${b.lines.map(l => `<polyline points="${points(l.p)}" stroke="${l.c}"/>`).join('')}</svg>${b.items.map(item).join('')}</div></div></div>`;
    },
    series() {
      const p = P(), s = p.series || { name: '', n: 1 }, mates = seriesOf(p).filter(x => x.id !== p.id);
      const names = [...new Set(api.projects().map(x => x.series?.name).filter(Boolean))];
      const root_ = p.variantOf || p.id, variants = api.projects().filter(x => x.id !== p.id && (x.id === root_ || x.variantOf === root_));
      return head('Serie y versiones') + `<div class="showbody"><label class="field">Serie o colección<input data-pf="series" list="serieslist" value="${esc(s.name)}" placeholder="Nombre de la serie"></label><datalist id="serieslist">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <label class="field">Número dentro de la serie<input type="number" min="0" data-pf="seriesn" value="${s.n}"></label>
        ${mates.length ? `<h3>En esta serie</h3>${mates.map(x => `<div class="bookrow"><span>${x.series.n}. ${esc(x.title)}</span><button data-pl="open" data-id="${x.id}">Abrir</button></div>`).join('')}` : '<p class="hint">Los textos con el mismo nombre de serie quedan juntos en la biblioteca. Sus fichas se traen desde Mundo.</p>'}
        <h3>Página «También de…»</h3><p class="hint">Añade al final una lista con tus otros libros.</p><button data-pl="also">Añadir página</button>
        <h3>¿Qué pasaría si…?</h3><p class="hint">Una copia para probar otro rumbo sin tocar el original.</p><button data-pl="variant">Crear versión alternativa</button>
        ${variants.map(x => `<div class="bookrow"><span>${esc(x.title)}</span><button data-pl="compare" data-id="${x.id}">Comparar</button><button data-pl="open" data-id="${x.id}">Abrir</button></div>`).join('')}<div id="compare"></div></div>`;
    },
    alphabets() {
      const a = alpha();
      alphaId = a?.id;
      let h = head('Alfabetos') + `<div class="showbody"><div class="row">${alphas().map(x => `<button data-pl="alpha" data-id="${x.id}" class="${x.id === alphaId ? 'on' : ''}">${esc(x.name)}</button>`).join('')}<button data-pl="newalpha">+ Alfabeto</button></div>`;
      if (!a) return h + '<p>Inventa la escritura de tu mundo: dibuja cada letra con el dedo y escribe con ella.</p></div>';
      const t = written(a, phrase);
      return h + `<input data-pf="alphaname" value="${esc(a.name)}" aria-label="Nombre del alfabeto">
        <div class="letters">${[...LETTERS].map(c => `<button data-pl="letter" data-id="${c}" class="${c === letter ? 'on' : ''} ${a.glyphs[c]?.length ? 'done' : ''}">${c}</button>`).join('')}</div>
        <svg class="glyphpad" viewBox="0 0 100 100"><path d="M0 25H100M0 75H100" class="guide"/><path d="M0 50H100M0 90H100M50 0V100M25 0V100M75 0V100" class="guide faint"/><text x="50" y="72" text-anchor="middle">${letter}</text>${glyph(a, letter)}</svg>
        <div class="row"><button data-pl="unstroke">Deshacer trazo</button><button data-pl="clear">Borrar letra</button></div>
        <label class="field">Escribe algo<input data-pf="phrase" value="${esc(phrase)}"></label><div class="written"><svg viewBox="0 0 ${t.w} 80" height="80" width="${t.w}">${t.svg}</svg></div>
        <div class="row"><button class="primary" data-pl="ainsert">Poner en el texto</button><button data-pl="apng">Guardar imagen</button><button data-pl="delalpha">Borrar alfabeto</button></div></div>`;
    },
  };

  function click(b) {
    const a = b.dataset.pl, id = b.dataset.id, p = P(), done = () => { api.save(); render(); };
    if (a === 'range') { range = +id; return render(); }
    if (a === 'calview') { calView = id; return render(); }
    if (a === 'newevent') { (p.events ||= []).push({ id: uid(), when: '', what: '', chapter: '', date: { y: year, m: month, d: 1 } }); calView = 'list'; return done(); }
    if (a === 'unevent') { const i = +b.closest('[data-cal]').dataset.cal; return api.confirm('¿Borrar este suceso?', 'Borrar', () => { p.events.splice(i, 1); done(); }); }
    if (a === 'apply') return render();
    if (a === 'board') { boardId = id; return render(); }
    if (a === 'newboard') { const n = { id: uid(), name: `Tablero ${boards().length + 1}`, items: [], lines: [] }; boards().push(n); boardId = n.id; return done(); }
    if (a === 'note') return place({ type: 'note', text: '', w: 180 });
    if (a === 'swatch') return place({ type: 'color', color, w: 90 });
    if (a === 'pen') { mode = mode === 'draw' ? 'move' : 'draw'; return render(); }
    if (a === 'undo') { board().lines.pop(); return done(); }
    if (a === 'delboard') return api.confirm('¿Borrar este tablero?', 'Borrar', () => { p.boards = boards().filter(x => x !== board()); boardId = null; done(); });
    if (a === 'small' || a === 'big' || a === 'unitem') {
      const list = board().items, i = list.findIndex(x => x.id === b.closest('[data-item]').dataset.item);
      if (a === 'unitem') list.splice(i, 1); else list[i].w = Math.max(80, Math.min(600, list[i].w + (a === 'big' ? 40 : -40)));
      return done();
    }
    if (a === 'open') return api.open(id);
    if (a === 'also') {
      const others = api.projects().filter(x => x.id !== p.id && x.type === 'libro' && !x.variantOf && (!p.author || x.author === p.author));
      if (!others.length) return api.toast('Todavía no tienes otros libros que listar');
      return api.addChapter(`También de ${p.author || 'este autor'}`, others.map(x => ({ type: 'paragraph', content: [{ type: 'text', text: x.title, marks: [{ type: 'italic' }] }, ...(x.series?.name ? [{ type: 'text', text: ` (${x.series.name}, ${x.series.n})` }] : [])] })));
    }
    if (a === 'variant') return api.ask('¿Qué pasaría si…?', what => api.variant(what));
    if (a === 'compare') { document.querySelector('#compare').innerHTML = api.compare(id) || '<p>Todavía son iguales.</p>'; return; }
    if (a === 'alpha') { alphaId = id; return render(); }
    if (a === 'newalpha') { const n = { id: uid(), name: `Alfabeto ${alphas().length + 1}`, glyphs: {} }; alphas().push(n); alphaId = n.id; return done(); }
    if (a === 'letter') { letter = id; return render(); }
    if (a === 'unstroke') { alpha().glyphs[letter]?.pop(); return done(); }
    if (a === 'clear') { delete alpha().glyphs[letter]; return done(); }
    if (a === 'delalpha') return api.confirm('¿Borrar este alfabeto?', 'Borrar', () => { p.alphabets = alphas().filter(x => x !== alpha()); alphaId = null; done(); });
    if (a === 'ainsert') return alphaImage(c => api.insertImage(c.toDataURL('image/jpeg', .9), c.width, c.height, phrase));
    if (a === 'apng') return alphaImage(c => c.toBlob(x => { save(nameFor(p, 'png').replace('.png', ' alfabeto.png'), x); api.toast('Imagen guardada'); }));
  }

  function input(t) {
    const k = t.dataset.pf, p = P();
    if (!k) return false;
    const again = () => { api.save(); render(); return true; };
    if (k === 'goal') p.goal = +t.value || 0;
    else if (k === 'deadline') { p.deadline = t.value; return again(); }
    else if (k === 'nodelete') api.settings.noDelete = t.checked;
    else if (k === 'month') { month = +t.value; render(); return true; }
    else if (k === 'year') { if (t.value !== '') year = +t.value; return true; }
    else if (k === 'months' || k === 'week') p.calendar[k] = t.value.split('\n').join('|');
    else if (['d', 'm', 'y', 'what'].includes(k)) {
      const v = p.events[+t.closest('[data-cal]').dataset.cal];
      if (k === 'what') v.what = t.value; else if (t.value !== '') v.date[k] = +t.value;
      if (k === 'm') return again();
    } else if (k === 'boardname') board().name = t.value;
    else if (k === 'ink') color = t.value;
    else if (k === 'note' || k === 'swatch') {
      const it = board().items.find(x => x.id === t.closest('[data-item]').dataset.item);
      if (k === 'note') it.text = t.value; else { it.color = t.value; t.closest('[data-item]').style.background = t.value; }
    } else if (k === 'bimage') { if (t.files[0]) readImage(t.files[0], 900).then(i => place({ type: 'image', src: i.src, w: 220 })).catch(() => api.toast('No pude leer la imagen')); return true; }
    else if (k === 'series' || k === 'seriesn') { p.series = { name: '', n: 1, ...p.series, [k === 'series' ? 'name' : 'n']: k === 'series' ? t.value.trim() : +t.value || 0 }; }
    else if (k === 'alphaname') alpha().name = t.value;
    else if (k === 'phrase') { phrase = t.value; const w = written(alpha(), phrase), s = root.querySelector('.written svg'); s.setAttribute('viewBox', `0 0 ${w.w} 80`); s.setAttribute('width', w.w); s.innerHTML = w.svg; return true; }
    api.save(); return true;
  }

  // arrastrar elementos del tablero, y dibujar en él o en una letra
  const local = (e, el) => { const r = el.getBoundingClientRect(); return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)]; };
  const inPad = (e, el) => local(e, el).map(v => Math.round(v * 100 / el.getBoundingClientRect().width));
  root.addEventListener('pointerdown', e => {
    const pad = e.target.closest('.glyphpad'), cv = e.target.closest('.canvas'), grab = e.target.closest('.bitem');
    if (pad) { const a = alpha(); stroke = { el: pad, at: inPad, p: [inPad(e, pad)] }; (a.glyphs[letter] ||= []).push(stroke.p); }
    else if (cv && mode === 'draw') { stroke = { el: cv, at: local, p: [local(e, cv)] }; board().lines.push({ c: color, p: stroke.p }); cv.querySelector('svg').insertAdjacentHTML('beforeend', `<polyline class="live" stroke="${color}"/>`); }
    else if (grab && !e.target.closest('textarea,input,button')) { const it = board().items.find(x => x.id === grab.dataset.item); drag = { el: grab, it, dx: e.clientX - it.x, dy: e.clientY - it.y }; }
    else return;
    e.preventDefault();
    try { (stroke?.el || drag.el).setPointerCapture(e.pointerId); } catch {}
  });
  root.addEventListener('pointermove', e => {
    if (stroke) {
      stroke.p.push(stroke.at(e, stroke.el));
      let line = stroke.el.querySelector('polyline.live');
      if (!line) { stroke.el.insertAdjacentHTML('beforeend', '<polyline class="live" fill="none" stroke="currentColor" stroke-width="7"/>'); line = stroke.el.querySelector('polyline.live'); }
      line.setAttribute('points', points(stroke.p));
    } else if (drag) {
      drag.it.x = Math.max(0, Math.min(1100, e.clientX - drag.dx)); drag.it.y = Math.max(0, Math.min(1500, e.clientY - drag.dy));
      drag.el.style.left = drag.it.x + 'px'; drag.el.style.top = drag.it.y + 'px';
    }
  });
  for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, () => {
    if (!stroke && !drag) return;
    const s = root.querySelector('.canvaswrap'), x = s?.scrollLeft, y = s?.scrollTop, redraw = !!stroke;
    stroke = drag = null; api.save();
    if (redraw) { render(); const w = root.querySelector('.canvaswrap'); if (w) { w.scrollLeft = x; w.scrollTop = y; } }
  });
  // al salir del campo del día o del año se vuelve a ordenar
  root.addEventListener('change', e => { if (['d', 'y', 'year'].includes(e.target.dataset.pf)) render(); });
  return { views, click, input };
}
