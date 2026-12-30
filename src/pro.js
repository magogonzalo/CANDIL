import { ORNAMENTS, PRESETS, TITLES, STARTS, designOf, cleanDesign } from './design.js';
import { saveStyle, loadStyle } from './press.js';
import { readImage } from './rich.js';
import { FONTS } from './fonts.js';
import { createReview } from './review.js';
import { createStudio2 } from './studio2.js';
import { createWorld } from './world.js';
import { createMaps } from './maps.js';
import { createPlan } from './plan.js';
import { createLook } from './look.js';
import { parseSources, saveSources } from './exchange.js';
// Salud del libro, borradores, estadísticas y mundo: pantallas completas, todo en el dispositivo
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const count = s => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;


const uid = () => Math.random().toString(36).slice(2, 10);

// cada revisión devuelve el trozo exacto para poder saltar hasta él
const CHECKS = [
  ['Espacios dobles', /\S {2,}\S/gu],
  ['Espacio antes de un signo', /\p{L} +[,.;:!?](?!\.)/gu],
  ['Signos repetidos', /([,;:])\1|!{2,}|\?{2,}|(?<!\.)\.\.(?!\.)/gu],
  ['Falta el espacio después del signo', /\p{Ll}[,;:!?]\p{L}|\p{Ll}\.\p{Lu}/gu],
  ['Palabra repetida', /(?<!\p{L})(\p{L}{2,}) \1(?!\p{L})/giu],
  ['Comillas rectas', /"[^"]{0,30}"?/gu],
];
const PAIRS = [['«', '»'], ['“', '”'], ['(', ')'], ['¿', '?'], ['¡', '!']];

export function health(project, lines) {
  const found = [], script = project.type === 'guion';
  let total = 0;
  for (const c of project.chapters) {
    const all = lines(c.doc);
    if (!all.join('').trim()) found.push({ kind: 'Parte vacía', c: c.id, text: c.title, q: '' });
    for (const line of all) {
      const n = count(line); total += n;
      for (const [kind, re] of CHECKS) for (const m of line.matchAll(re)) found.push({ kind, c: c.id, q: m[0], text: line.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25) });
      for (const [a, b] of PAIRS) if (line.split(a).length !== line.split(b).length && !(script && a === '(')) found.push({ kind: `Sin cerrar: ${a} ${b}`, c: c.id, q: line.slice(0, 30), text: line.slice(0, 70) });
      if (n > 180) found.push({ kind: 'Párrafo muy largo', c: c.id, q: line.slice(0, 30), text: `${n} palabras: ${line.slice(0, 50)}…` });
    }
  }
  return { found, total };
}

// comparación palabra a palabra (subsecuencia común más larga)
export function diff(a, b) {
  const x = a.split(/(\s+)/).filter(Boolean), y = b.split(/(\s+)/).filter(Boolean);
  let s = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const p = x.slice(s, x.length - e), q = y.slice(s, y.length - e), out = [];
  const push = (t, v) => { const last = out[out.length - 1]; if (last && last[0] === t) last[1] += v; else out.push([t, v]); };
  if (s) push(0, x.slice(0, s).join(''));
  if (p.length * q.length > 4e6) { push(-1, p.join('')); push(1, q.join('')); }
  else {
    const w = q.length + 1, t = new Uint16Array((p.length + 1) * w);
    for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) t[i * w + j] = p[i] === q[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    for (let i = 0, j = 0; i < p.length || j < q.length;) {
      if (i < p.length && j < q.length && p[i] === q[j]) { push(0, p[i]); i++; j++; }
      else if (j >= q.length || (i < p.length && t[(i + 1) * w + j] >= t[i * w + j + 1])) push(-1, p[i++]);
      else push(1, q[j++]);
    }
  }
  if (e) push(0, x.slice(x.length - e).join(''));
  return out;
}

export function createPro(root, api) {
  let part = '';
  let view = 'health', open = null, paper = 'crema';
  const option = (map, value) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${v.name || v}</option>`).join('');
  const head = title => `<div class="showhead"><h2>${title}</h2><button data-close>Cerrar</button></div>`;
  const text = doc => api.lines(doc).join('\n');
  const jump = (c, q, label) => `<button class="hit" data-go="${c}" data-q="${esc(q)}">${label}</button>`;

  const review = createReview(api), media = createStudio2(api), lore = createWorld(api);
  const atlas = createMaps(root, api, head, () => render()), plan = createPlan(root, api, head, () => render()), looks = createLook(root, api, head, () => { if (view === 'look') render(); });
  const views = {
    ...review.views, ...media.views, ...lore.views, ...plan.views, maps: atlas.view, look: looks.view,
    sources() {
      const list = api.project().sources ||= [];
      return head('Fuentes de consulta') + `<div class="showbody"><div class="row"><button class="primary" data-source>Añadir fuente</button>${list.length ? '<button data-biblio>Poner bibliografía al final del libro</button>' : ''}</div>
        <div class="row"><label class="filebtn">Importar BibTeX, RIS o CSL<input type="file" data-srcfile hidden></label>${list.length ? ['bib', 'ris', 'json'].map(f => `<button data-srcout="${f}">Guardar .${f}</button>`).join('') : ''}</div>
        ${list.map((s, i) => `<div class="event" data-src="${s.id}">${[['title', 'Título'], ['author', 'Autor'], ['year', 'Año'], ['url', 'Enlace o dónde está']].map(([k, n]) => `<input data-s="${k}" placeholder="${n}" value="${esc(s[k])}">`).join('')}<textarea data-s="note" rows="2" placeholder="Qué sacaste de aquí (no sale en la bibliografía)">${esc(s.note)}</textarea><button data-unsource="${i}">Borrar</button></div>`).join('') || '<p>Guarda los libros, webs y entrevistas en los que te apoyas.</p>'}</div>`;
    },
    design() {
      const p = api.project(), d = designOf(p);
      if (p.type === 'guion') return head('Estilo del libro') + '<div class="showbody"><p>Los guiones usan su formato estándar.</p></div>';
      const sample = 'Aquella noche el teatro estaba lleno y nadie sabía todavía que la baraja no iba a volver a su caja.';
      const m = d.start === 'nada' ? null : sample.match(d.start === 'inicial' ? /^\S/ : /^\S+\s+\S+\s+\S+/)[0];
      const orn = d.ornament === 'nada' ? '' : ORNAMENTS[d.ornament].svg;
      const same = v => ['title', 'ornament', 'start', 'font', 'size', 'spacing'].every(k => String(cleanDesign(v)[k]) === String(cleanDesign(d)[k]));
      const ch = p.chapters.find(c => c.id === part) || p.chapters.find(c => c.id === p.chapter) || p.chapters[0];
      const num = t => Object.fromEntries(t.map(n => [n, { name: n ? String(n).replace('.', ',') : 'La del libro' }]));
      return head('Estilo del libro') + `<div class="showbody"><div class="row styles">${Object.entries(PRESETS).map(([k, v]) => `<button data-preset="${k}" class="${same(v) ? 'on' : ''}">${v.name}</button>`).join('')}</div>
        <div class="leaf ${d.title}" style="font-family:'${d.font || p.font}'">${d.title === 'numero' ? '<small>CAPÍTULO 1</small>' : ''}<h4>${esc(api.chapterTitle())}</h4>${orn}<p>${m ? `<span class="${d.start}">${m}</span>${sample.slice(m.length)}` : sample}</p><p class="next">La sala quedó en silencio. Ella esperó un segundo más antes de levantar la primera carta.</p></div>
        <div class="row"><button class="primary" data-press="pages">Ver páginas</button><button data-press="compare">Comparar estilos</button><button data-press="wrap">Tapa para imprenta</button></div>
        <div class="cols"><label class="field">Letra<select data-design="font"><option value="">La del libro</option>${FONTS.map(f => `<option ${f === d.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <label class="field">Tamaño<select data-design="size">${option(num([0, 9, 10, 10.5, 11, 11.5, 12, 13, 14, 15, 16, 18]), d.size)}</select></label>
        <label class="field">Interlineado<select data-design="spacing">${option(num([0, 1, 1.15, 1.25, 1.3, 1.35, 1.4, 1.5, 1.55, 1.8, 2]), d.spacing)}</select></label>
        <label class="field">Título del capítulo<select data-design="title">${option(TITLES, d.title)}</select></label>
        <label class="field">Adorno (también separa escenas)<select data-design="ornament">${option(ORNAMENTS, d.ornament)}</select></label>
        <label class="field">Primer párrafo<select data-design="start">${option(STARTS, d.start)}</select></label></div>
        <h3>Ajustes por capítulo</h3>
        <label class="field">Capítulo<select data-part>${p.chapters.map(c => `<option value="${c.id}" ${c === ch ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>
        <div class="cols"><label class="field">Primer párrafo<select data-chap="start"><option value="">Como el libro</option>${Object.entries(STARTS).map(([k, v]) => `<option value="${k}" ${ch.start === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" data-chap="odd" ${ch.odd ? 'checked' : ''}> Empieza en página derecha</label>
        <label class="field">Imagen de cabecera<input type="file" accept="image/*" data-banner></label></div>
        ${ch.banner ? `<img class="banner" src="${ch.banner}" alt=""><button data-nobanner>Quitar cabecera</button>` : ''}
        <h3>Paquetes de estilo</h3><div class="row"><button data-savestyle>Guardar este estilo</button><label class="filebtn">Cargar un estilo<input type="file" accept=".candilestilo,.json" data-loadstyle hidden></label></div>
        <p class="hint">El estilo se aplica al imprimir y al exportar a PDF, EPUB y Word; no cambia la pantalla de escritura.</p></div>`;
    },
    timeline() {
      const p = api.project(), list = p.events ||= [];
      return head('Línea de tiempo') + `<div class="showbody timeline"><button class="primary" data-event>Añadir un suceso</button>
        ${list.map((v, i) => `<div class="event" data-ev="${v.id}"><input data-e="when" placeholder="Cuándo: «1998», «esa noche»…" value="${esc(v.when)}">${v.chapter && lore.faces(v.chapter) ? `<div class="faces">${lore.faces(v.chapter)}</div>` : ''}<textarea data-e="what" rows="2" placeholder="Qué pasa">${esc(v.what)}</textarea>
          <select data-e="chapter"><option value="">Sin capítulo</option>${p.chapters.map(c => `<option value="${c.id}" ${c.id === v.chapter ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select>
          <div class="row"><button data-up="${i}" ${i ? '' : 'disabled'}>Subir</button><button data-down="${i}" ${i < list.length - 1 ? '' : 'disabled'}>Bajar</button>${v.chapter ? `<button data-go="${v.chapter}">Ir al capítulo</button>` : ''}<button data-gone="${i}">Borrar</button></div></div>`).join('') || '<p>Ordena lo que pasa en tu historia, aunque lo cuentes en otro orden.</p>'}</div>`;
    },
    health() {
      const p = api.project(), r = health(p, api.lines), pages = Math.max(1, Math.ceil(r.total / 280) + 4);
      const groups = {};
      for (const f of r.found) (groups[f.kind] ||= []).push(f);
      const meta = [!p.title || /sin título/i.test(p.title) ? 'Falta el título' : '', !p.author ? 'Falta el nombre del autor (Ajustes)' : '', pages < 24 ? 'Para imprimir en KDP hacen falta al menos 24 páginas' : ''].filter(Boolean);
      return head('Salud del libro') + `<div class="showbody">
        <p class="lead">${r.found.length + meta.length ? `${r.found.length + meta.length} cosas para mirar` : 'No encontré nada que corregir'}</p>
        ${meta.map(m => `<div class="note">${m}</div>`).join('')}
        ${Object.entries(groups).map(([k, list]) => `<details><summary>${esc(k)} <em>${list.length}</em></summary>${list.slice(0, 60).map(f => jump(f.c, f.q, esc(f.text))).join('')}</details>`).join('')}
        ${(root.pages = pages, review.extra(pages))}
        <h3>Para imprimirlo en papel</h3>
        <label class="field">Papel<select data-paper><option value="crema" ${paper === 'crema' ? 'selected' : ''}>Crema</option><option value="blanco" ${paper === 'blanco' ? 'selected' : ''}>Blanco</option></select></label>
        <dl><div><dt>Páginas, aprox. (6 × 9)</dt><dd>${pages}</dd></div><div><dt>Grosor del lomo</dt><dd>${(pages * (paper === 'crema' ? .0635 : .0572)).toFixed(1).replace('.', ',')} mm</dd></div><div><dt>Margen interior mínimo</dt><dd>${pages <= 150 ? '9,6' : pages <= 300 ? '12,7' : pages <= 500 ? '15,9' : '19,1'} mm</dd></div></dl>
        <p class="hint">Medidas orientativas según las fórmulas de KDP. Compruébalas con la calculadora de tu imprenta antes de encargar.</p></div>`;
    },
    drafts() {
      const p = api.project(), list = p.drafts || [];
      let h = head('Borradores') + `<div class="showbody"><p class="hint">Un borrador es una foto de todo el libro. Guarda uno antes de una reescritura y compáralo cuando quieras.</p><button class="primary" data-new>Guardar borrador ahora</button>`;
      h += list.map((d, i) => `<div class="draft"><div><b>${esc(d.name)}</b><small>${new Date(d.t).toLocaleString('es')}. ${d.chapters.reduce((n, c) => n + count(text(c.doc)), 0)} palabras</small></div><button data-cmp="${i}">${open === i ? 'Ocultar' : 'Comparar'}</button><button data-use="${i}">Recuperar</button><button data-drop="${i}">Borrar</button></div>`).join('') || '<p>Todavía no hay borradores.</p>';
      const d = list[open];
      if (d) {
        const ids = [...new Set([...p.chapters.map(c => c.id), ...d.chapters.map(c => c.id)])];
        const blocks = ids.map(id => {
          const now = p.chapters.find(c => c.id === id), old = d.chapters.find(c => c.id === id);
          const a = old ? text(old.doc) : '', b = now ? text(now.doc) : '';
          if (a === b) return '';
          return `<h3>${esc((now || old).title)}</h3><div class="diff">${diff(a, b).map(([t, v]) => t < 0 ? `<del>${esc(v)}</del>` : t > 0 ? `<ins>${esc(v)}</ins>` : esc(v.length > 240 ? v.slice(0, 100) + ' […] ' + v.slice(-100) : v)).join('')}</div>`;
        }).join('');
        h += blocks ? '<p class="legend"><del>Estaba en el borrador</del> <ins>Está ahora</ins></p>' + blocks : '<p>El texto es igual que en ese borrador.</p>';
      }
      return h + '</div>';
    },

  };

  function render() { const y = root.scrollTop; root.innerHTML = views[view](); root.scrollTop = y; }

  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, p = api.project();
    if ('close' in d) return api.close();
    if (d.rv) return review.click(b, render);
    if (d.st) return media.click(b, render);
    if (d.wd) return b.tagName === 'BUTTON' && lore.click(b, render, name => { view = name; render(); root.scrollTop = 0; });
    if (d.srcout) return saveSources(api.project(), d.srcout);
    if (d.mp) return b.tagName === 'BUTTON' && atlas.click(b);
    if (d.pl) return plan.click(b);
    if (d.lk) return b.tagName === 'BUTTON' && looks.click(b);
    if (d.go) return api.go(d.go, d.q || '');
    if ('fix' in d) api.fixSpaces();
    else if ('new' in d) api.saveDraft();
    else if (d.cmp) open = open === +d.cmp ? null : +d.cmp;
    else if (d.use) return api.confirm('¿Recuperar este borrador? Antes guardo otro con lo que tienes ahora.', 'Recuperar', () => { api.useDraft(+d.use); open = null; render(); });
    else if (d.drop) return api.confirm('¿Borrar este borrador?', 'Borrar', () => { p.drafts.splice(+d.drop, 1); open = null; api.save(); render(); });
    else if (d.sprint) return api.sprint(+d.sprint);
    else if ('source' in d) { (p.sources ||= []).unshift({ id: uid(), title: '', author: '', year: '', url: '', note: '' }); api.save(); }
    else if (d.unsource) return api.confirm('¿Borrar esta fuente?', 'Borrar', () => { p.sources.splice(+d.unsource, 1); api.save(); render(); });
    else if ('biblio' in d) return api.bibliography();
    else if (d.preset) { p.design = cleanDesign(PRESETS[d.preset]); api.save(); }
    else if (d.press) return api.press(d.press);
    else if ('savestyle' in d) { saveStyle(p); return api.toast('Estilo guardado'); }
    else if ('nobanner' in d) { delete (p.chapters.find(c => c.id === part) || p.chapters.find(c => c.id === p.chapter) || p.chapters[0]).banner; api.save(); }
    else if ('event' in d) { (p.events ||= []).push({ id: uid(), when: '', what: '', chapter: '' }); api.save(); }
    else if (d.up || d.down) { const i = +(d.up || d.down), j = d.up ? i - 1 : i + 1; [p.events[i], p.events[j]] = [p.events[j], p.events[i]]; api.save(); }
    else if (d.gone) return api.confirm('¿Borrar este suceso?', 'Borrar', () => { p.events.splice(+d.gone, 1); api.save(); render(); });
    render();
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (review.input(t, root)) return;
    if (media.input(t, render)) return;
    if (lore.input(t, render)) return;
    if (atlas.input(t) || plan.input(t) || looks.input(t)) return;
    if ('srcfile' in t.dataset) { if (t.files[0]) t.files[0].text().then(x => { const list = parseSources(x); (api.project().sources ||= []).push(...list); api.save(); render(); api.toast(`${list.length} fuentes importadas`); }).catch(() => api.toast('No pude leer ese archivo de fuentes')); return; }
    if ('paper' in t.dataset) { paper = t.value; return render(); }
    const current = () => { const p = api.project(); return p.chapters.find(c => c.id === part) || p.chapters.find(c => c.id === p.chapter) || p.chapters[0]; };
    if ('part' in t.dataset) { part = t.value; return render(); }
    if (t.dataset.chap) { current()[t.dataset.chap] = t.type === 'checkbox' ? t.checked : t.value; api.save(); return; }
    if ('banner' in t.dataset) { if (t.files[0]) readImage(t.files[0]).then(i => { current().banner = i.src; api.save(); render(); }).catch(e => api.toast(e.message)); return; }
    if ('loadstyle' in t.dataset) { if (t.files[0]) loadStyle(t.files[0]).then(d => { api.project().design = d; api.save(); render(); api.toast('Estilo cargado'); }).catch(() => api.toast('No se pudo cargar ese estilo')); return; }
    if (t.dataset.design) { const p = api.project(); p.design = { ...designOf(p), [t.dataset.design]: t.value }; delete p.design.name; api.save(); return render(); }
    if (t.dataset.s) { api.project().sources.find(s => s.id === t.closest('[data-src]').dataset.src)[t.dataset.s] = t.value; api.save(); return; }
    if (t.dataset.e) { api.project().events.find(v => v.id === t.closest('[data-ev]').dataset.ev)[t.dataset.e] = t.value; api.save(); if (t.dataset.e === 'chapter') render(); return; }
  });
  api.mapThumb = m => atlas.thumb(m);
  api.card = id => { lore.open(id); view = 'world'; render(); root.scrollTop = 0; };
  return { card(id) { lore.open(id); this.open('world'); }, open(name) { view = name; open = null; root.hidden = false; render(); root.scrollTop = 0; } };
}
