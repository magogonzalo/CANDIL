// Tablero de corcho: escenas (guion) o partes (libro, cuaderno, folios) como fichas que se reordenan arrastrando
import { plain } from './io.js';
import { seconds, clock } from './cues.js';

export const TAGS = ['Idea', 'Borrador', 'Revisando', 'Terminado'];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const isScene = n => n.attrs?.el === 'scene';

// Un guion se parte por sus encabezados de escena; lo anterior al primero queda fijo al principio
export function split(doc) {
  const head = [], scenes = [];
  for (const n of doc.content || []) {
    if (isScene(n)) scenes.push([n]);
    else if (scenes.length) scenes.at(-1).push(n);
    else head.push(n);
  }
  return { head, scenes };
}
const join = ({ head, scenes }) => {
  const content = [...head, ...scenes.flat()];
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph', attrs: { el: 'scene' } }] };
};

export function move(project, from, to, snapshot) {
  if (project.type !== 'guion') {
    const [c] = project.chapters.splice(from.i, 1);
    project.chapters.splice(Math.max(0, Math.min(project.chapters.length, to.i)), 0, c);
    return;
  }
  const a = project.chapters[from.c], b = project.chapters[to.c];
  snapshot(a); if (b !== a) snapshot(b);
  const pa = split(a.doc), pb = b === a ? pa : split(b.doc);
  const [scene] = pa.scenes.splice(from.i, 1);
  pb.scenes.splice(Math.max(0, Math.min(pb.scenes.length, to.i)), 0, scene);
  a.doc = join(pa); if (b !== a) b.doc = join(pb);
}

export function createBoard(root, api) {
  const script = () => api.project().type === 'guion';
  const count = blocks => blocks.map(plain).join(' ').split(/\s+/).filter(Boolean).length;
  const time = blocks => clock(seconds({ type: 'doc', content: blocks }, script(), api.wpm()));
  const card = (at, title, syn, tag, words, num, long, labels) => `<article class="index" data-c="${at.c}" data-i="${at.i}" data-tag="${esc(tag)}">
    <div class="grip" title="Arrastra para reordenar"><i></i><span>${num}</span><button data-step="-1" aria-label="Mover antes">‹</button><button data-step="1" aria-label="Mover después">›</button></div>
    <h3>${esc(title || 'Sin encabezado')}</h3>
    <textarea placeholder="¿Qué pasa aquí?" aria-label="Resumen">${esc(syn)}</textarea>
    <input class="labels" placeholder="Etiquetas, separadas por comas" aria-label="Etiquetas" value="${esc(labels)}">
    <footer><select aria-label="Estado">${TAGS.map(t => `<option ${t === tag ? 'selected' : ''}>${t}</option>`).join('')}</select><span>${words} pal. ⏱ ${long}</span><button data-open>Abrir</button></footer></article>`;

  let only = '';
  const labelsOf = text => String(text || '').split(',').map(x => x.trim()).filter(Boolean);
  function filter() {
    const all = [...new Set([...root.querySelectorAll('input.labels')].flatMap(i => labelsOf(i.value)))].sort();
    if (!all.includes(only)) only = '';
    for (const el of root.querySelectorAll('.index')) el.hidden = !!only && !labelsOf(el.querySelector('input.labels').value).includes(only);
    root.querySelector('.labelbar').innerHTML = all.length ? ['', ...all].map(x => `<button data-label="${esc(x)}" class="${x === only ? 'on' : ''}">${esc(x || 'Todas')}</button>`).join('') : '';
  }
  function render() {
    const p = api.project(), keep = root.scrollTop;
    let n = 0;
    const groups = script()
      ? p.chapters.map((c, ci) => ({ title: c.title, c: ci, cards: split(c.doc).scenes.map((s, i) => card({ c: ci, i }, plain(s[0]), s[0].attrs?.syn || '', s[0].attrs?.tag || 'Borrador', count(s), ++n, time(s), s[0].attrs?.labels || '')) }))
      : [{ title: '', c: 0, cards: p.chapters.map((c, i) => card({ c: 0, i }, c.title, c.synopsis, c.status, count(c.doc.content || []), i + 1, time(c.doc.content || []), c.labels || '')) }];
    root.innerHTML = `<div class="boardhead"><h2>${esc(p.title)}</h2><button data-new>${script() ? 'Nueva escena' : 'Nueva parte'}</button><button data-close>Volver al texto</button></div><div class="labelbar"></div>` +
      groups.map(g => `<section>${script() && groups.length > 1 ? `<h4>${esc(g.title)}</h4>` : ''}<div class="pins" data-group="${g.c}">${g.cards.join('') || '<p>Escribe un encabezado (INT. o EXT.) o toca «Nueva escena».</p>'}</div></section>`).join('');
    filter();
    root.scrollTop = keep;
  }
  const at = el => ({ c: +el.dataset.c, i: +el.dataset.i });
  const apply = (from, to) => { move(api.project(), from, to, api.snapshot); api.changed(); render(); };

  root.addEventListener('click', e => {
    const b = e.target.closest('button'), el = e.target.closest('.index');
    if (!b) return;
    if ('label' in b.dataset) { only = b.dataset.label; return filter(); }
    if ('close' in b.dataset) return api.close();
    if ('new' in b.dataset) { api.add(); return render(); }
    if ('open' in b.dataset) return api.open(at(el));
    if (b.dataset.step) {
      const { c, i } = at(el), j = i + +b.dataset.step, total = root.querySelectorAll(`.index[data-c="${c}"]`).length;
      if (j >= 0 && j < total) apply({ c, i }, { c, i: j });
      else if (script() && api.project().chapters[c + +b.dataset.step]) apply({ c, i }, { c: c + +b.dataset.step, i: j < 0 ? 1e6 : 0 });
    }
  });
  root.addEventListener('input', e => {
    const el = e.target.closest('.index');
    if (!el) return;
    const { c, i } = at(el), p = api.project(), isTag = e.target.tagName === 'SELECT', value = e.target.value;
    if (e.target.classList.contains('labels')) {
      if (script()) { const node = split(p.chapters[c].doc).scenes[i][0]; node.attrs = { ...node.attrs, labels: value }; } else p.chapters[i].labels = value;
      return api.changed();
    }
    if (script()) {
      const node = split(p.chapters[c].doc).scenes[i][0];
      node.attrs = { ...node.attrs, [isTag ? 'tag' : 'syn']: value };
    } else p.chapters[i][isTag ? 'status' : 'synopsis'] = value;
    if (isTag) el.dataset.tag = value;
    api.changed();
  });

  // arrastre con ratón o dedo, tomando la ficha por su cabecera
  root.addEventListener('pointerdown', e => {
    const grip = e.target.closest('.grip');
    if (!grip || e.target.closest('button') || e.button) return;
    e.preventDefault();
    const el = grip.parentElement, from = at(el), x0 = e.clientX, y0 = e.clientY;
    let target = null, after = false;
    el.classList.add('dragging');
    const clear = () => root.querySelectorAll('.before,.after').forEach(x => x.classList.remove('before', 'after'));
    const onMove = ev => {
      el.style.transform = `translate(${ev.clientX - x0}px,${ev.clientY - y0}px) rotate(3deg)`;
      clear();
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      target = under?.closest('.index, .pins') || null;
      if (target?.classList.contains('index')) { const r = target.getBoundingClientRect(); after = ev.clientX > r.left + r.width / 2; target.classList.add(after ? 'after' : 'before'); }
      if (ev.clientY < 90) root.scrollTop -= 14; else if (ev.clientY > innerHeight - 60) root.scrollTop += 14;
    };
    const done = ev => {
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', done); removeEventListener('pointercancel', done);
      el.classList.remove('dragging'); el.style.transform = ''; clear();
      if (ev.type === 'pointercancel' || !target || target === el) return;
      let to;
      if (target.classList.contains('index')) { const t = at(target); to = { c: t.c, i: t.i + (after ? 1 : 0) }; }
      else to = { c: script() ? +target.dataset.group : 0, i: 1e6 };
      // al sacar la ficha, las que venían detrás corren un puesto
      if (to.c === from.c && to.i > from.i) to.i--;
      if (to.c !== from.c || to.i !== from.i) apply(from, to);
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', done); addEventListener('pointercancel', done);
  });
  root.addEventListener('change', e => { if (e.target.classList.contains('labels')) filter(); });
  return { render };
}
