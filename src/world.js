// Personajes y mundo: fichas con plantilla, relaciones, quién sabe qué y libro complementario
import { readImage } from './rich.js';
import { artURL, refOf, isPortrait, choices, CREDITS } from './art.js';
import { save, nameFor } from './io.js';
import { createThreads } from './threads.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const low = s => String(s || '').toLocaleLowerCase('es');

export const KINDS = { Personaje: 'Personajes', Lugar: 'Lugares', Objeto: 'Objetos', Regla: 'Reglas', Grupo: 'Grupos', Idea: 'Ideas', Rutina: 'Rutinas de magia' };
const T = (kind, name, fields) => ({ kind, name, fields: fields.split('|') });
export const TEMPLATES = [
  T('Personaje', 'Protagonista', 'Edad|Aspecto|Qué quiere|Qué necesita|Qué teme|Secreto|Cómo habla|Cómo cambia'),
  T('Personaje', 'Antagonista', 'Edad|Aspecto|Qué quiere|Por qué cree tener razón|Punto débil|Cómo habla|Qué está dispuesto a hacer'),
  T('Personaje', 'Secundario', 'Edad|Aspecto|Relación con el protagonista|Para qué está en la historia|Manía o rasgo'),
  T('Personaje', 'Personaje rápido', 'Rasgo que se recuerda|Qué quiere'),
  T('Personaje', 'Animal o criatura', 'Especie|Aspecto|Costumbres|Peligro|Vínculo'),
  T('Personaje', 'Narrador', 'Desde dónde cuenta|Qué sabe|Qué oculta|Tono'),
  T('Lugar', 'Ciudad o pueblo', 'Habitantes|Gobierno|De qué vive|Sonidos y olores|Qué pasó aquí'),
  T('Lugar', 'Casa o habitación', 'Quién vive|Distribución|Objeto que llama la atención|Sonidos y olores'),
  T('Lugar', 'País o reino', 'Capital|Población|Gobierno|Idioma|Aliados y enemigos'),
  T('Lugar', 'Mundo o planeta', 'Geografía|Clima|Días y años|Quién lo habita'),
  T('Lugar', 'Paisaje', 'Clima|Qué crece|Peligros|Cómo se atraviesa'),
  T('Objeto', 'Objeto', 'Quién lo tiene|Para qué sirve|Cuándo aparece'),
  T('Objeto', 'Artefacto mágico', 'Poder|Coste|Límite|Origen|Quién lo busca'),
  T('Objeto', 'Vehículo', 'Capacidad|Velocidad|Alcance|Estado'),
  T('Objeto', 'Documento', 'Autor|Fecha|Qué dice|Quién lo ha leído'),
  T('Regla', 'Sistema de magia', 'Qué permite|Qué no permite|Coste|Límite (número)|Quién puede usarlo'),
  T('Regla', 'Ley o costumbre', 'Qué obliga|Castigo|Quién la incumple'),
  T('Regla', 'Tecnología', 'Qué hace|Qué no hace|Alcance (número)|Coste'),
  T('Regla', 'Economía o moneda', 'Moneda|Precio del pan|Sueldo de un día|Quién controla el dinero'),
  T('Grupo', 'Familia', 'Cabeza de familia|Apellido y lema|Secreto|Conflicto'),
  T('Grupo', 'Organización', 'Qué buscan|Jerarquía|Recursos|Enemigos'),
  T('Grupo', 'Religión', 'En qué creen|Ritos|Prohibiciones|Quién manda'),
  T('Grupo', 'Ejército o banda', 'Jefe|Número|Armas|Lealtad'),
  T('Idea', 'Suceso histórico', 'Cuándo|Quiénes|Qué cambió'),
  T('Idea', 'Tema', 'La pregunta|Escenas donde aparece|Cómo se responde'),
  T('Idea', 'Escena pendiente', 'Qué pasa|Quién está|Para qué sirve'),
  T('Rutina', 'Rutina de magia', 'Efecto|Material|Preparación|Reinicio|Ángulos|Duración|Música y luces|Método'),
];
const picture = k => k.art || !k.photo ? artURL(refOf(k)) : k.photo;
const niche = k => { const own = k.photo && !k.art; return `<span class="niche${own ? '' : isPortrait(refOf(k)) ? ' bust' : ' art'}" data-kind="${esc(k.kind)}"><img src="${picture(k)}" alt=""></span>`; };
const SECRET = new Set(['Método', 'Preparación', 'Reinicio', 'Ángulos', 'Secreto', 'Qué oculta', 'Qué esconde']);
export const RELATIONS = ['es padre o madre de', 'es pareja de', 'es hermano o hermana de', 'es amigo de', 'es enemigo de', 'trabaja para', 'ama a', 'conoce a'];

const P = text => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) });
const H = (level, text) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] });
const labelled = (label, text) => ({ type: 'paragraph', content: [{ type: 'text', text: label + ': ', marks: [{ type: 'bold' }] }, { type: 'text', text }] });

const TINT = ['#e0bd74', '#e2708a', '#7fc4c9', '#8fbf7a', '#d9584a', '#a99be0', '#f29b52', '#9fb4d8'];
const colour = type => TINT[RELATIONS.indexOf(type) >= 0 ? RELATIONS.indexOf(type) : [...type].reduce((a, c) => a + c.charCodeAt(0), 0) % TINT.length];
const TONE = { Personaje: '#233254', Lugar: '#1e4550', Objeto: '#4d3a1e', Regla: '#3b2f5e', Grupo: '#54262f', Idea: '#6a3b1c', Rutina: '#5a1f45' };
// con padres e hijos, por generaciones; si no, en círculo para que ninguna línea pase por encima de un retrato
export function layout(cards, relations) {
  const ids = [...new Set(relations.flatMap(r => [r.a, r.b]))].filter(id => cards.some(c => c.id === id)), pos = {};
  if (!relations.some(r => r.type === RELATIONS[0])) {
    const R = Math.max(110, ids.length * 152 / (2 * Math.PI)), w = 2 * R + 180, h = 2 * R + 170;
    ids.forEach((id, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / ids.length + (ids.length === 2 ? Math.PI / 2 : 0); pos[id] = { x: w / 2 + R * Math.cos(a), y: 62 + R + R * Math.sin(a) }; });
    if (ids.length === 2) return { pos, w, h: R + 190, circle: true };
    return { pos, w, h, circle: true };
  }
  const level = Object.fromEntries(ids.map(id => [id, 0]));
  for (let i = 0; i < ids.length; i++) for (const r of relations) {
    if (!(r.a in level) || !(r.b in level)) continue;
    if (r.type === RELATIONS[0]) level[r.b] = Math.min(ids.length, Math.max(level[r.b], level[r.a] + 1));
    else if (r.type === RELATIONS[1] || r.type === RELATIONS[2]) level[r.a] = level[r.b] = Math.max(level[r.a], level[r.b]);
  }
  const rows = [];
  ids.forEach(id => (rows[level[id]] ||= []).push(id));
  const full = rows.filter(Boolean), W = Math.max(2, ...full.map(r => r.length)) * 170;
  full.forEach((row, y) => row.forEach((id, x) => pos[id] = { x: W * (x + .5) / row.length, y: 62 + y * 190 }));
  return { pos, w: W, h: full.length * 190 + 20 };
}
const wrap = name => {
  const lines = [''];
  for (const word of name.split(/\s+/)) { const last = lines.length - 1; if (!lines[last]) lines[last] = word; else if ((lines[last] + ' ' + word).length <= 15) lines[last] += ' ' + word; else lines.push(word); }
  return lines.slice(0, 2).map((l, i) => l.length > 16 || (i === 1 && lines.length > 2) ? l.slice(0, 15) + '…' : l);
};
function drawing(cards, relations) {
  const { pos, w, h, circle } = layout(cards, relations), seen = {};
  const line = r => {
    const a = pos[r.a], b = pos[r.b];
    if (!a || !b) return '';
    const key = [r.a, r.b].sort().join(), n = seen[key] = (seen[key] ?? -1) + 1, same = !circle && a.y === b.y;
    // varias relaciones entre los mismos dos se abren en abanico
    const [p, q] = r.a < r.b ? [a, b] : [b, a], len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const off = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 34 + (same ? (Math.abs(q.x - p.x) > 200 ? 90 : 0) : 0);
    const mx = (a.x + b.x) / 2 - (same ? 0 : (q.y - p.y) / len * off), my = (a.y + b.y) / 2 + (same ? off * 2 : (q.x - p.x) / len * off);
    return `<path d="M${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}" fill="none" stroke="${colour(r.type)}" stroke-width="3" stroke-linecap="round" opacity=".9"${r.type === RELATIONS[4] ? ' stroke-dasharray="9 7"' : ''}/>`;
  };
  const node = (id, i) => {
    const c = cards.find(x => x.id === id), own = c.photo && !c.art, ref = refOf(c), face = !own && isPortrait(ref);
    const text = wrap(c.name || 'Sin nombre'), s = own || face ? 76 : 62;
    return `<g transform="translate(${pos[id].x} ${pos[id].y})"><clipPath id="n${i}"><circle r="37"/></clipPath><circle r="40" fill="${face ? '#efe6d2' : TONE[c.kind] || TONE.Idea}" stroke="#c8a25a" stroke-width="2.5"/>` +
      `<image href="${picture(c)}" x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice" clip-path="url(#n${i})"/>` +
      `<rect x="-66" y="45" width="132" height="${text.length * 17 + 6}" rx="9" fill="#0e1526" opacity=".92"/>` +
      text.map((l, k) => `<text y="${60 + k * 17}" text-anchor="middle" font-size="14" fill="#f1e8d4">${esc(l)}</text>`).join('') + '</g>';
  };
  const types = [...new Set(relations.filter(r => pos[r.a] && pos[r.b]).map(r => r.type))];
  return { w, h, types, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="min-width:${Math.round(w * .75)}px" font-family="Georgia,serif"><rect width="100%" height="100%" fill="#141e36"/>${relations.map(line).join('')}${Object.keys(pos).map(node).join('')}</svg>` };
}

// el PNG lleva la leyenda dentro, debajo del dibujo
function withLegend(d) {
  const w = Math.max(d.w, 320), h = d.h + d.types.length * 24 + 16;
  const legend = d.types.map((t, i) => `<g transform="translate(20 ${d.h + 18 + i * 24})"><rect y="-4" width="28" height="4" rx="2" fill="${colour(t)}"/><text x="38" y="3" font-size="14" fill="#f1e8d4">${esc(t)}</text></g>`).join('');
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Georgia,serif"><rect width="100%" height="100%" fill="#141e36"/><g transform="translate(${(w - d.w) / 2} 0)">${d.svg}</g>${legend}</svg>` };
}

export function createWorld(api) {
  let filter = '', query = '', openId = null, at = '', gallery = null, page = 0;
  const head = (t, cls) => `<div class="showhead"><h2>${t}</h2><button data-close>Cerrar</button></div><div class="showbody ${cls}">`;
  const named = (kind) => (api.project().cards || []).filter(c => c.name.trim() && (!kind || c.kind === kind));
  const options = (list, value, label = c => c.name, empty = '—') => `<option value="">${empty}</option>` + list.map(c => `<option value="${c.id}" ${c.id === value ? 'selected' : ''}>${esc(label(c))}</option>`).join('');

  function entry(k, chapters) {
    const name = low(k.name.trim()), found = name.length > 1 ? chapters.filter(([, t]) => t.includes(name)) : [];
    const tpl = TEMPLATES.find(t => t.name === k.tpl), labels = [...new Set([...(tpl?.fields || []), ...Object.keys(k.fields || {})])];
    return `<details class="entry" name="ficha" data-card="${k.id}" ${k.id === openId ? 'open' : ''}><summary>${niche(k)}<b>${esc(k.name || 'Sin nombre')}</b><small>${esc(k.tpl || k.kind)}</small></summary><div class="fbody">
      <div class="row foto"><label class="filebtn">${k.photo ? 'Cambiar foto' : '+ foto'}<input type="file" accept="image/*" data-photo hidden></label>${k.photo ? '<button data-wd="nophoto">Quitar foto</button>' : ''}<button data-wd="gallery">${gallery === k.id ? 'Cerrar ilustraciones' : 'Ilustraciones'}</button>${k.art && k.photo ? '<button data-wd="myphoto">Usar mi foto</button>' : ''}</div>
      ${gallery === k.id ? `<div class="gallery">${choices(k.kind, page).map(r => `<button data-wd="pick" data-art="${r}" class="${isPortrait(r) ? 'bust' : ''}${refOf(k) === r && (k.art || !k.photo) ? ' on' : ''}" aria-label="Ilustración"><img src="${artURL(r)}" alt="" loading="lazy"></button>`).join('')}
        ${k.kind === 'Personaje' ? '<button data-wd="more" class="more">Más retratos</button>' : ''}<p class="hint">${CREDITS}</p></div>` : ''}
      <input data-k="name" placeholder="Nombre" value="${esc(k.name)}">
      ${labels.map(l => `<label class="field">${esc(l)}<textarea data-field="${esc(l)}" rows="1">${esc(k.fields?.[l])}</textarea></label>`).join('')}
      <label class="field">Notas<textarea data-k="text" rows="3">${esc(k.text)}</textarea></label>
      ${k.table ? `<div class="wtable"><table>${k.table.map((r, i) => `<tr>${r.map((v, j) => `<td><input data-cell="${i},${j}" value="${esc(v)}"></td>`).join('')}</tr>`).join('')}</table></div>
        <div class="row"><button data-wd="row">+ fila</button><button data-wd="col">+ columna</button><button data-wd="notable">Quitar tabla</button></div>` : ''}
      <div class="row"><button data-wd="field">+ campo</button>${k.table ? '' : '<button data-wd="table">+ tabla</button>'}<button data-wd="del">Borrar ficha</button></div>
      <div class="appears">${found.length ? 'Aparece en ' + found.map(([c]) => `<button class="link" data-go="${c.id}" data-q="${esc(k.name.trim())}">${esc(c.title)}</button>`).join('') : name.length > 1 ? 'Todavía no aparece en el texto' : ''}</div></div></details>`;
  }

  // las fichas convertidas en libro: sirve de libro complementario y de biblia de la serie
  function compile(withSecrets) {
    const p = api.project(), cards = named(filter);
    const parts = Object.entries(KINDS).map(([kind, title]) => ({ title, content: cards.filter(c => c.kind === kind).flatMap(c => [
      H(2, c.name),
      ...(c.photo ? [{ type: 'image', attrs: { src: c.photo, size: 'm', w: c.pw, h: c.ph, alt: c.name } }] : []),
      ...Object.entries(c.fields || {}).filter(([l, v]) => v.trim() && (withSecrets || !SECRET.has(l))).map(([l, v]) => labelled(l, v)),
      ...String(c.text || '').split('\n').filter(Boolean).map(P),
      ...(c.table ? [{ type: 'table', content: c.table.map(r => ({ type: 'tableRow', content: r.map(v => ({ type: 'tableCell', content: [P(v)] })) })) }] : []),
      ...(p.relations || []).filter(r => r.a === c.id && named().some(x => x.id === r.b)).map(r => P(`${c.name} ${r.type} ${named().find(x => x.id === r.b).name}.`)),
    ]) })).filter(x => x.content.length);
    return parts;
  }

  // cuántas veces aparece cada personaje en cada capítulo: nombre completo o nombre de pila
  function presence(chapters) {
    const who = named('Personaje'), firsts = who.map(k => low(k.name.trim()).split(/\s+/)[0]);
    const texts = chapters.map(c => low(api.lines(c.doc).join('\n')));
    return who.map((k, i) => {
      const full = low(k.name.trim()), first = firsts[i], names = [full];
      if (first !== full && first.length > 3 && firsts.filter(f => f === first).length === 1) names.push(first);
      const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
      return { k, counts: texts.map(t => t.match(re)?.length || 0) };
    });
  }
  function faces(id) {
    const c = api.project().chapters.find(c => c.id === id);
    if (!c) return '';
    return presence([c]).filter(r => r.counts[0]).map(r => `<img src="${picture(r.k)}" alt="${esc(r.k.name)}" title="${esc(r.k.name)}">`).join('');
  }

  const board = createThreads({ project: () => api.project(), save: () => api.save(), picture, types: RELATIONS, colour });

  // portada del mundo: cada puerta enseña lo que ya hay dentro
  function cover() {
    const p = api.project(), who = named('Personaje'), maps = p.maps || [], events = p.events || [];
    const ties = (p.relations || []).length, facts = (p.facts || []).length;
    const seen = who.length ? presence(p.chapters).filter(r => r.counts.some(Boolean)).length : 0;
    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const door = (id, title, note, art = '') => `<button type="button" data-wd="${id}" class="door door-${id}"><span class="art">${art}</span><b>${title}</b><small>${note}</small></button>`;
    const faces = list => list.slice(0, 5).map(k => `<img src="${picture(k)}" alt="">`).join('');
    const last = maps[maps.length - 1];
    return `<div class="doors">
      ${door('maps', 'Mapas', maps.length ? count(maps.length, 'mapa', 'mapas') + ' · ' + esc(last.name) : 'Dibuja tu primer mapa', last ? `<img class="thumb" src="${api.mapThumb(last)}" alt="">` : '')}
      ${door('hilos', 'Personajes e hilos', who.length ? count(who.length, 'personaje', 'personajes') : 'Une a tus personajes', faces(who))}
      ${door('timeline', 'Línea de tiempo', events.length ? count(events.length, 'suceso', 'sucesos') : 'Ordena lo que pasa', events.slice(0, 3).map(v => `<em>${esc([v.when, v.what].filter(Boolean).join(' · ') || 'Suceso')}</em>`).join(''))}
      ${door('relations', 'Relaciones y árbol', ties ? count(ties, 'relación', 'relaciones') : 'Quién es quién')}
      ${door('knows', 'Quién sabe qué', facts ? count(facts, 'dato', 'datos') : 'Secretos y pistas')}
      ${door('presence', 'Presencia', who.length ? `${seen} de ${who.length} aparecen en el texto` : 'Quién sale en cada capítulo')}
    </div>`;
  }

  const views = {
    hilos() {
      board();
      return head('Personajes e hilos', 'world hilos') + `<div class="row"><button data-wd="world">← Fichas</button><input data-th-name placeholder="Nombre del personaje" aria-label="Nombre del personaje nuevo"><button class="primary" data-th="add">Añadir</button></div>
        <div class="threads"><div class="cork"></div></div><div class="tie" hidden></div>`;
    },
    presence() {
      const chs = api.project().chapters, rows = presence(chs), top = Math.max(1, ...rows.flatMap(r => r.counts));
      const back = `<div class="row"><button data-wd="world">← Fichas</button></div>`;
      if (!rows.length) return head('Presencia por capítulo', 'world') + back + '<p>Crea fichas de personaje con nombre y aquí verás en qué capítulos aparece cada uno.</p>';
      return head('Presencia por capítulo', 'world') + back + `<div class="presence" tabindex="0"><table><thead><tr><th>Personaje</th>${chs.map((c, i) => `<th title="${esc(c.title)}">${i + 1}</th>`).join('')}</tr></thead><tbody>
        ${rows.map(r => `<tr><th scope="row"><img src="${picture(r.k)}" alt=""><span>${esc(r.k.name)}</span></th>${r.counts.map((n, i) => `<td>${n ? `<button data-go="${chs[i].id}" data-q="${esc(r.k.name.split(/\s+/)[0])}" style="--n:${Math.sqrt(n / top).toFixed(2)}" aria-label="${esc(r.k.name)}: ${n} en ${esc(chs[i].title)}">${n}</button>` : ''}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div><ol class="chaplist">${chs.map(c => `<li>${esc(c.title)}</li>`).join('')}</ol><p class="hint">Toca un punto para ir a ese capítulo. Cuanto más grande, más veces se le nombra.</p>`;
    },
    world() {
      const p = api.project(), chapters = p.chapters.map(c => [c, low(api.lines(c.doc).join('\n'))]);
      const list = (p.cards || []).filter(k => (!filter || k.kind === filter) && (!query || low([k.name, k.text, ...Object.values(k.fields || {})].join(' ')).includes(low(query))));
      const others = api.projects().filter(x => x.id !== p.id && x.cards?.length);
      return head('Mundo del libro', 'world') + `<div class="row"><select data-wd="new" aria-label="Nueva ficha"><option value="">+ Nueva ficha…</option>${Object.entries(KINDS).map(([k, n]) => `<optgroup label="${n}">${TEMPLATES.map((t, i) => t.kind === k ? `<option value="${i}">${t.name}</option>` : '').join('')}</optgroup>`).join('')}</select></div>
        ${cover()}
        ${p.cards?.length ? `<div class="row"><select data-wd="filter" aria-label="Mostrar"><option value="">Todas</option>${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === filter ? 'selected' : ''}>${n}</option>`).join('')}</select><input data-wd="query" placeholder="Buscar en las fichas" value="${esc(query)}"></div>` : ''}
        <div id="wlist">${list.map(k => entry(k, chapters)).join('') || '<p>Elige una plantilla para tu primer personaje, lugar, regla o rutina. Escribe @ en el texto para enlazar una ficha.</p>'}</div>
        ${named().length ? `<h3>Libro a partir de las fichas</h3><p class="hint">Para un libro complementario o la biblia de la serie. Usa «Mostrar» para incluir solo un tipo.</p><label class="check"><input type="checkbox" id="wsecret"> Incluir secretos y métodos</label><div class="row"><button class="primary" data-wd="compile">Crear libro</button></div>` : ''}
        ${others.length ? `<h3>Traer fichas de otro texto</h3><div class="row"><select data-wd="bring" aria-label="Traer fichas"><option value="">Elegir texto…</option>${others.map(x => `<option value="${x.id}">${esc(x.title)} (${x.cards.length})</option>`).join('')}</select></div>` : ''}</div>`;
    },
    relations() {
      const p = api.project(), rel = p.relations ||= [], cards = named();
      const d = rel.length ? drawing(cards, rel) : null;
      return head('Relaciones y árbol', 'world') + `<div class="row"><button data-wd="world">← Fichas</button></div>
        ${cards.length < 2 ? '<p>Crea al menos dos fichas con nombre para relacionarlas.</p>' : `<div class="row rel"><select id="ra">${options(cards, '', undefined, 'Quién')}</select><select id="rt">${RELATIONS.map(r => `<option>${r}</option>`).join('')}<option value="*">otra…</option></select><select id="rb">${options(cards, '', undefined, 'De quién')}</select><button class="primary" data-wd="addrel">Añadir</button></div>`}
        ${d ? `<div class="tree">${d.svg}</div><ul class="legend">${d.types.map(x => `<li><i style="background:${colour(x)}"></i>${esc(x)}</li>`).join('')}</ul><div class="row"><button data-wd="png">Guardar dibujo</button></div>` : ''}
        ${rel.map((r, i) => `<div class="pinrow"><span>${esc(cards.find(c => c.id === r.a)?.name || '?')} ${esc(r.type)} ${esc(cards.find(c => c.id === r.b)?.name || '?')}</span><button data-wd="delrel" data-i="${i}">Quitar</button></div>`).join('')}</div>`;
    },
    knows() {
      const p = api.project(), facts = p.facts ||= [], who = named('Personaje'), chs = p.chapters;
      const here = chs.findIndex(c => c.id === at), when = id => chs.findIndex(c => c.id === id), known = id => when(id) >= 0 && when(id) <= here;
      const summary = here < 0 ? '' : facts.filter(f => f.text.trim()).map(f => {
        const yes = who.filter(c => known(f.knows?.[c.id])), no = who.filter(c => !known(f.knows?.[c.id]));
        return `<div class="note"><b>${esc(f.text)}</b><br>Lector: ${known(f.reader) ? 'ya lo sabe' : 'todavía no'}. Lo saben: ${esc(yes.map(c => c.name).join(', ') || 'nadie')}.${known(f.reader) && no.length ? ` <em>El lector sabe más que ${esc(no.map(c => c.name).join(', '))}.</em>` : ''}</div>`;
      }).join('');
      return head('Quién sabe qué', 'world') + `<div class="row"><button data-wd="world">← Fichas</button><button class="primary" data-wd="addfact">+ Dato o secreto</button></div>
        ${facts.map((f, i) => `<div class="event" data-fact="${i}"><textarea data-fk="text" rows="2" placeholder="Qué se sabe (p. ej. «El mayordomo tiene la llave»)">${esc(f.text)}</textarea>
          <label class="field">El lector lo descubre en<select data-fk="reader">${options(chs, f.reader, c => c.title, 'Todavía no')}</select></label>
          ${who.map(c => `<label class="field">${esc(c.name)} lo sabe desde<select data-fk="${c.id}">${options(chs, f.knows?.[c.id], x => x.title, 'No lo sabe')}</select></label>`).join('')}
          <button data-wd="delfact">Borrar</button></div>`).join('') || '<p>Anota secretos y pistas, y en qué capítulo se entera cada uno. Así no habla nadie de lo que aún no sabe.</p>'}
        ${facts.length ? `<h3>Cómo están las cosas al terminar…</h3><div class="row"><select data-wd="at" aria-label="Capítulo">${options(chs, at, c => c.title, 'Elegir capítulo')}</select></div>${summary}` : ''}</div>`;
    },
  };

  const cardOf = el => api.project().cards.find(k => k.id === el.closest('[data-card]').dataset.card);
  function click(b, render, go) {
    const p = api.project(), a = b.dataset.wd, done = () => { api.save(); render(); };
    if (['relations', 'knows', 'world', 'presence', 'timeline', 'hilos', 'maps'].includes(a)) return go(a);
    if (b.closest('[data-card]')) openId = cardOf(b).id;
    if (a === 'field') return api.ask('Nombre del campo', label => { const k = p.cards.find(x => x.id === openId); (k.fields ||= {})[label] ||= ''; done(); });
    if (a === 'table') cardOf(b).table = [['', ''], ['', '']];
    else if (a === 'row') { const t = cardOf(b).table; t.push(t[0].map(() => '')); }
    else if (a === 'col') cardOf(b).table.forEach(r => r.push(''));
    else if (a === 'notable') delete cardOf(b).table;
    else if (a === 'nophoto') delete cardOf(b).photo;
    else if (a === 'gallery') { gallery = gallery === openId ? null : openId; return render(); }
    else if (a === 'more') { page++; return render(); }
    else if (a === 'pick') { cardOf(b).art = b.dataset.art; gallery = null; }
    else if (a === 'myphoto') delete cardOf(b).art;
    else if (a === 'del') { const k = cardOf(b); return api.confirm('¿Borrar esta ficha?', 'Borrar', () => { p.cards = p.cards.filter(x => x !== k); p.relations = (p.relations || []).filter(r => r.a !== k.id && r.b !== k.id); done(); }); }
    else if (a === 'compile') { const secrets = document.querySelector('#wsecret').checked; return api.addBook(`El mundo de ${p.title}`, compile(secrets)); }
    else if (a === 'addrel') {
      const [x, type, y] = ['#ra', '#rt', '#rb'].map(s => document.querySelector(s).value);
      if (!x || !y || x === y) return api.toast('Elige dos fichas distintas');
      const add = t => { p.relations.push({ a: x, b: y, type: t }); done(); };
      return type === '*' ? api.ask('¿Qué relación es?', add) : add(type);
    } else if (a === 'delrel') p.relations.splice(+b.dataset.i, 1);
    else if (a === 'png') {
      const d = withLegend(drawing(named(), p.relations)), img = new Image(), s = Math.min(2, 4000 / Math.max(d.w, d.h));
      img.onload = () => { const c = document.createElement('canvas'); c.width = d.w * s; c.height = d.h * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(x => { save(nameFor(p, 'png').replace('.png', ' relaciones.png'), x); api.toast('Dibujo guardado'); }); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(d.svg);
      return;
    } else if (a === 'addfact') p.facts.push({ text: '', reader: '', knows: {} });
    else if (a === 'delfact') { const i = +b.closest('[data-fact]').dataset.fact; return api.confirm('¿Borrar este dato?', 'Borrar', () => { p.facts.splice(i, 1); done(); }); }
    done();
  }
  function input(t, render, event) {
    const p = api.project(), a = t.dataset.wd;
    if (a === 'new') {
      const tpl = TEMPLATES[t.value];
      if (!tpl) return true;
      const k = { id: uid(), kind: tpl.kind, tpl: tpl.name, name: '', text: '', fields: {} };
      (p.cards ||= []).unshift(k); openId = k.id; filter = ''; query = ''; api.save(); render();
      document.querySelector(`[data-card="${k.id}"] [data-k=name]`)?.focus();
    } else if (a === 'filter') { filter = t.value; render(); }
    else if (a === 'query') { query = t.value; render(); const i = document.querySelector('[data-wd=query]'); i.focus(); i.setSelectionRange(query.length, query.length); }
    else if (a === 'at') { at = t.value; render(); }
    else if (a === 'bring') {
      const from = api.projects().find(x => x.id === t.value), have = new Set((p.cards ||= []).map(k => low(k.name)));
      const news = (from?.cards || []).filter(k => !have.has(low(k.name)));
      p.cards.push(...structuredClone(news)); api.save(); render(); api.toast(`${news.length} fichas copiadas`);
    } else if (a) return true;
    else if (t.dataset.k) cardOf(t)[t.dataset.k] = t.value;
    else if (t.dataset.field) (cardOf(t).fields ||= {})[t.dataset.field] = t.value;
    else if (t.dataset.cell) { const [i, j] = t.dataset.cell.split(','); cardOf(t).table[i][j] = t.value; }
    else if ('photo' in t.dataset) { const k = cardOf(t); openId = k.id; if (t.files[0]) readImage(t.files[0], 700).then(i => { delete k.art; k.photo = i.src; k.pw = i.w; k.ph = i.h; api.save(); render(); }).catch(() => api.toast('No pude leer la foto')); }
    else if (t.dataset.fk) {
      const f = p.facts[+t.closest('[data-fact]').dataset.fact], key = t.dataset.fk;
      if (key === 'text' || key === 'reader') f[key] = t.value; else (f.knows ||= {})[key] = t.value;
      if (key !== 'text') { api.save(); render(); return true; }
    } else return false;
    api.save(); return true;
  }
  return { views, click, input, faces, open: id => { openId = id; filter = ''; query = ''; } };
}
