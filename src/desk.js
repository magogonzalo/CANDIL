// Tu escritorio: seguir donde quedaste, la racha de la semana y buscar en todos los textos
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const low = s => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Mn}/gu, '');

import { dress } from './cover.js';
import { fit } from './library.js';

export function createDesk(root, api) {
  let q = '';
  const day = back => { const d = new Date(); d.setDate(d.getDate() - back); return { key: d.toLocaleDateString('sv'), letter: 'DLMXJVS'[d.getDay()] }; };
  function results() {
    const out = [], needle = low(q);
    if (needle.length > 1) for (const p of api.projects()) for (const c of p.chapters) for (const line of api.lines(c.doc)) {
      const i = low(line).indexOf(needle);
      if (i >= 0 && out.length < 40) out.push(`<button data-open="${p.id}|${c.id}" data-q="${esc(line.slice(i, i + q.length))}"><b>${esc(p.title || 'Sin título')} · ${esc(c.title)}</b><span>${esc(line.slice(Math.max(0, i - 34), i))}<mark>${esc(line.slice(i, i + q.length))}</mark>${esc(line.slice(i + q.length, i + q.length + 46))}</span></button>`);
    }
    root.querySelector('.found').innerHTML = out.join('') || (needle.length > 1 ? '<p>No aparece en ningún texto.</p>' : '');
  }
  function render() {
    const list = api.projects(), last = list.find(p => p.id === api.current()), log = api.log(), goal = api.goal();
    const done = Math.max(0, log[day(0).key] || 0);
    let streak = 0;
    for (let i = done > 0 ? 0 : 1; (log[day(i).key] || 0) > 0; i++) streak++;
    const week = [6, 5, 4, 3, 2, 1, 0].map(day);
    root.hidden = !list.length;
    if (!list.length) return;
    const c = last && (last.chapters.find(x => x.id === last.chapter) || last.chapters[0]);
    const candle = (d, k) => {
      const n = Math.max(0, log[d.key] || 0), h = n ? Math.round(14 + 46 * Math.min(1, n / goal)) : 8;
      return `<li class="${n ? 'on' : ''}${k === 6 ? ' today-c' : ''}" title="${n} palabras"><span class="flame" aria-hidden="true"></span><span class="wax" style="height:${h}px"></span><b>${d.letter}</b></li>`;
    };
    root.innerHTML = `${last ? `<div class="resume"><div class="bk" aria-hidden="true"><span class="plate"><span class="t">${esc(last.title || 'Sin título')}</span></span><span class="who">${esc(last.author || '')}</span></div><div class="rtext"><small>Sigue donde lo dejaste</small><h3>${esc(last.title || 'Sin título')}</h3><small>${esc(c.title)}, ${api.words(c.doc)} palabras</small><button data-open="${last.id}|${c.id}">Seguir escribiendo</button></div></div>` : ''}
      <div class="today"><h2>Tu semana</h2><span>Hoy ${done} de ${goal} palabras${streak > 1 ? `. ${streak} días seguidos` : ''}</span>
      <ol aria-label="Palabras escritas cada día">${week.map(candle).join('')}</ol></div>
      <div class="search"><input type="search" placeholder="Buscar en todos tus textos" aria-label="Buscar en todos tus textos" value="${esc(q)}"><div class="found"></div></div>`;
    if (last) { dress(root.querySelector('.bk'), last.cover); requestAnimationFrame(() => fit(root)); document.fonts.ready.then(() => fit(root)); }
    results();
  }
  root.addEventListener('input', e => { if (e.target.type === 'search') { q = e.target.value; results(); } });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    const [p, c] = b.dataset.open.split('|');
    api.open(p, c, b.dataset.q);
  });
  return { render };
}
