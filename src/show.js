// Escaleta del show: rutinas de distintos textos, en orden, con su tiempo y el atrezo que hay que llevar
import { measure, clock } from './cues.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);

export function createShow(root, api) {
  const state = () => api.state();
  function current() {
    const s = state();
    s.shows ||= [];
    if (!s.shows.length) s.shows.push({ id: uid(), name: 'Mi show', target: 45, items: [] });
    return s.shows.find(x => x.id === s.show) || s.shows[0];
  }
  const find = it => { const p = api.projects().find(x => x.id === it.p), c = p?.chapters.find(x => x.id === it.c); return c ? { p, c } : null; };

  // filas con su duración, a qué minuto empiezan y el atrezo de cada una
  function rows() {
    let at = 0;
    return current().items.map(it => {
      let r;
      if (it.type === 'custom') r = { title: it.title, from: 'Sin texto', secs: Math.round((+it.min || 0) * 60), props: [] };
      else {
        const f = find(it);
        if (f) {
          const script = f.p.type === 'guion', m = measure(f.c.doc, script);
          r = { title: f.c.title, from: f.p.title || 'Sin título', secs: Math.round(m.words / api.wpm() * 60 + m.pause), props: m.props, ...f };
        } else r = { title: 'Rutina eliminada', from: 'Ya no está en la biblioteca', secs: 0, props: [], gone: true };
      }
      r.it = it; r.at = at; at += r.secs;
      return r;
    });
  }
  function props(list) {
    const map = new Map();
    for (const r of list) for (const name of r.props) {
      const k = name.toLocaleLowerCase('es');
      if (!map.has(k)) map.set(k, { name, where: new Set() });
      map.get(k).where.add(r.title);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }
  function summary(total) {
    const target = (+current().target || 0) * 60, diff = target - total;
    if (!target) return { text: clock(total), over: false, part: 0 };
    return { text: `${clock(total)} de ${current().target} min`, note: Math.abs(diff) < 60 ? 'En hora' : diff > 0 ? `Faltan ${clock(diff)}` : `Sobran ${clock(-diff)}`, over: diff <= -60, part: Math.min(100, total / target * 100) };
  }
  function meter() {
    const list = rows(), s = summary(list.reduce((n, r) => n + r.secs, 0));
    root.querySelector('.total').innerHTML = `<b>${s.text}</b> <span class="${s.over ? 'over' : ''}">${s.note || ''}</span><i><u style="width:${s.part}%" class="${s.over ? 'over' : ''}"></u></i>`;
  }

  function render() {
    const show = current(), list = rows(), keep = root.scrollTop, bag = props(list);
    const groups = api.projects().map(p => `<optgroup label="${esc(p.title || 'Sin título')}">${p.chapters.map(c => `<option value="${p.id}|${c.id}">${esc(c.title)}</option>`).join('')}</optgroup>`).join('');
    root.innerHTML = `<div class="showhead"><h2>Escaleta del show</h2><button data-x="rehearse">Ensayar</button><button data-x="montage">Lista de montaje</button><button data-x="print">Imprimir</button><button data-x="close">Cerrar</button></div>
      <div class="showbody">
      <div class="showbar"><select data-f="pick" aria-label="Show">${state().shows.map(x => `<option value="${x.id}" ${x === show ? 'selected' : ''}>${esc(x.name || 'Sin nombre')}</option>`).join('')}</select><button data-x="new">Nuevo show</button><button data-x="drop">Borrar show</button></div>
      <div class="showbar"><label>Nombre<input data-f="name" value="${esc(show.name)}"></label><label class="min">Duración prevista (min)<input data-f="target" type="number" min="0" max="600" value="${esc(show.target)}"></label><button data-x="pace">Ritmo: ${api.wpm()} palabras/min</button></div>
      <p class="total"></p>
      <ol>${list.map((r, i) => `<li data-id="${r.it.id}" class="${r.gone ? 'gone' : ''}">
        <span class="grip" title="Arrastra para ordenar">${i + 1}</span>
        <div><b>${esc(r.title)}</b><small>${esc(r.from)}${r.props.length ? ` — Atrezo: ${esc(r.props.join(', '))}` : ''}</small></div>
        <time><b>${clock(r.secs)}</b><small>empieza ${clock(r.at)}</small></time>
        <span class="acts"><button data-x="up" aria-label="Subir">↑</button><button data-x="down" aria-label="Bajar">↓</button>${r.p ? '<button data-x="open">Abrir</button>' : ''}<button data-x="remove">Quitar</button></span></li>`).join('') || '<li class="empty">Elige abajo la primera rutina. Puedes mezclar partes de distintos guiones y libros.</li>'}</ol>
      <div class="showbar"><select data-f="add" aria-label="Añadir rutina"><option value="">Añadir una rutina…</option>${groups}</select></div>
      <div class="showbar"><input data-n="title" placeholder="Bloque sin texto: público, cambio de vestuario…"><input data-n="min" type="number" min="0" step="0.5" placeholder="min" aria-label="Minutos"><button data-x="custom">Añadir bloque</button></div>
      <h3>Atrezo que hay que llevar</h3>
      ${bag.length ? `<ul>${bag.map(x => `<li><b>${esc(x.name)}</b><small>${esc([...x.where].join(', '))}</small></li>`).join('')}</ul>` : '<p>Escribe [OBJETO: baraja] dentro de una rutina y aparecerá aquí.</p>'}
      </div>`;
    meter();
    root.scrollTop = keep;
  }
  const save = () => { api.save(); render(); };
  // lo que hay que llevar, preparar y dejar listo: sale de las marcas [OBJETO] y de las fichas de rutina
  function steps() {
    const list = rows(), fichas = api.projects().flatMap(p => p.cards || []).filter(c => c.kind === 'Rutina' && c.name.trim());
    const low = s => s.toLocaleLowerCase('es'), split = v => String(v || '').split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
    const out = { Llevar: new Set(props(list).map(x => x.name)), Preparar: new Set(), 'Volver a preparar después': new Set() };
    for (const r of list) {
      const f = fichas.find(c => low(r.title).includes(low(c.name)) || low(c.name).includes(low(r.title)));
      if (!f) continue;
      split(f.fields?.Material).forEach(x => { if (![...out.Llevar].some(y => low(y) === low(x))) out.Llevar.add(x); });
      if (f.fields?.['Preparación']) out.Preparar.add(`${f.name}: ${f.fields['Preparación']}`);
      if (f.fields?.Reinicio) out['Volver a preparar después'].add(`${f.name}: ${f.fields.Reinicio}`);
    }
    return Object.entries(out).map(([title, set]) => [title, [...set]]).filter(([, l]) => l.length);
  }
  function montage() {
    const all = steps(), checked = new Set(current().checked || []);
    root.querySelector('.showbody').innerHTML = `<div class="showbar"><button data-x="back">← Escaleta</button><button data-x="uncheck">Desmarcar todo</button><button data-x="savelist">Guardar como texto</button></div>` +
      (all.map(([title, list]) => `<h3>${title}</h3>${list.map(x => `<label class="check"><input type="checkbox" data-check="${esc(title + '|' + x)}" ${checked.has(title + '|' + x) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}`).join('') ||
        '<p>Añade rutinas a la escaleta. El material sale de las marcas [OBJETO: …] y de las fichas «Rutina de magia» con el mismo nombre.</p>');
  }
  const add = item => { current().items.push({ id: uid(), ...item }); save(); };
  function moveTo(id, to) {
    const l = current().items, i = l.findIndex(x => x.id === id), [it] = l.splice(i, 1);
    l.splice(Math.max(0, Math.min(l.length, to)), 0, it);
    save();
  }

  root.addEventListener('change', e => {
    const k = e.target.dataset.check;
    if (!k) return;
    const set = new Set(current().checked || []);
    set[e.target.checked ? 'add' : 'delete'](k); current().checked = [...set]; api.save();
  });
  root.addEventListener('click', e => {
    const x_ = e.target.closest('button')?.dataset.x;
    if (x_ === 'montage') return montage();
    if (x_ === 'back') return render();
    if (x_ === 'uncheck') { current().checked = []; api.save(); return montage(); }
    if (x_ === 'savelist') return api.saveText(`${current().name || 'Show'} montaje.txt`, steps().map(([t, l]) => `${t.toUpperCase()}\n${l.map(i => '[ ] ' + i).join('\n')}`).join('\n\n'));
    const b = e.target.closest('button[data-x]');
    if (!b) return;
    const x = b.dataset.x, id = e.target.closest('li')?.dataset.id, show = current(), i = show.items.findIndex(v => v.id === id);
    if (x === 'close') api.close();
    else if (x === 'new') { const s = { id: uid(), name: `Show ${state().shows.length + 1}`, target: 45, items: [] }; state().shows.push(s); state().show = s.id; save(); }
    else if (x === 'drop') api.confirm(`¿Borrar la escaleta «${show.name}»? Tus textos no se tocan.`, () => { state().shows = state().shows.filter(v => v !== show); state().show = null; save(); });
    else if (x === 'up') moveTo(id, i - 1);
    else if (x === 'down') moveTo(id, i + 1);
    else if (x === 'remove') { show.items.splice(i, 1); save(); }
    else if (x === 'open') { const it = show.items[i]; api.open(it.p, it.c); }
    else if (x === 'pace') api.pace(render);
    else if (x === 'custom') {
      const title = root.querySelector('[data-n=title]').value.trim(), min = +root.querySelector('[data-n=min]').value || 0;
      if (!title) return api.toast('Ponle un nombre al bloque');
      add({ type: 'custom', title, min });
    } else if (x === 'rehearse') {
      const list = rows().filter(r => r.c).map(r => ({ ...r.c, script: r.p.type === 'guion' }));
      if (!list.length) return api.toast('Añade primero alguna rutina con texto');
      api.rehearse(list);
    } else if (x === 'print') {
      const list = rows();
      if (!list.length) return api.toast('La escaleta está vacía');
      api.print(show, list, props(list), summary(list.reduce((n, r) => n + r.secs, 0)));
    }
  });
  root.addEventListener('change', e => {
    const f = e.target.dataset.f;
    if (f === 'pick') { state().show = e.target.value; save(); }
    else if (f === 'add' && e.target.value) { const [p, c] = e.target.value.split('|'); add({ p, c }); }
    else if (f === 'name') save();
  });
  root.addEventListener('input', e => {
    const f = e.target.dataset.f;
    if (f !== 'name' && f !== 'target') return;
    current()[f] = f === 'target' ? Math.max(0, +e.target.value || 0) : e.target.value;
    api.save(); meter();
  });

  // arrastre por el número, con ratón o dedo
  root.addEventListener('pointerdown', e => {
    const grip = e.target.closest('.grip');
    if (!grip || e.button) return;
    e.preventDefault();
    const el = grip.parentElement, y0 = e.clientY, all = () => [...root.querySelectorAll('li[data-id]')];
    let to = null;
    el.classList.add('dragging');
    const onMove = ev => {
      el.style.transform = `translateY(${ev.clientY - y0}px)`;
      const others = all().filter(x => x !== el);
      to = others.filter(x => { const r = x.getBoundingClientRect(); return ev.clientY > r.top + r.height / 2; }).length;
      all().forEach(x => x.classList.remove('before', 'after'));
      if (others[to]) others[to].classList.add('before'); else others.at(-1)?.classList.add('after');
      if (ev.clientY < 90) root.scrollTop -= 14; else if (ev.clientY > innerHeight - 60) root.scrollTop += 14;
    };
    const done = ev => {
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', done); removeEventListener('pointercancel', done);
      el.classList.remove('dragging'); el.style.transform = ''; all().forEach(x => x.classList.remove('before', 'after'));
      if (ev.type !== 'pointercancel' && to !== null) moveTo(el.dataset.id, to);
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', done); addEventListener('pointercancel', done);
  });
  return { render };
}

// El documento que se imprime para tener en el camerino
export function sheetDoc(show, rows, bag, total) {
  const p = (text, bold) => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text, ...(bold ? { marks: [{ type: 'bold' }] } : {}) }] } : {}) });
  return { type: 'doc', content: [
    p(`Duración: ${total.text}${total.note ? `. ${total.note}` : ''}`),
    p(''),
    ...rows.flatMap((r, i) => [p(`${i + 1}. ${r.title}  (${clock(r.secs)})`, true), p(`Empieza en el minuto ${clock(r.at)}. ${r.from}.${r.props.length ? ` Atrezo: ${r.props.join(', ')}.` : ''}`)]),
    ...(bag.length ? [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Atrezo que hay que llevar' }] }, ...bag.map(x => p(`[   ]  ${x.name}`))] : []),
  ] };
}
