// Audiolibro, notas de voz y plan de lanzamiento
import JSZip from 'jszip';
import { save, nameFor } from './io.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLAN = [[-12, 'Cerrar el texto y pedir correcciones'], [-10, 'Encargar o diseñar la tapa'], [-8, 'Maquetar y revisar la prueba impresa'], [-6, 'Escribir la sinopsis y la biografía'], [-4, 'Anunciar la fecha y enseñar la tapa'], [-2, 'Subir los archivos a la tienda'], [-1, 'Preparar publicaciones y correos'], [0, 'Publicar'], [1, 'Agradecer y pedir reseñas'], [4, 'Contar cómo fue y planear la siguiente tanda']];

export function createStudio2(api) {
  let recorder = null, recording = '', lists = {}, urls = [];
  const head = t => `<div class="showhead"><h2>${t}</h2><button data-close>Cerrar</button></div><div class="showbody">`;
  const keyOf = c => `audio:${api.project().id}:${c}`;
  const load = async c => (await api.idb('readonly', s => s.get(keyOf(c)))) || [];
  const store = (c, list) => api.idb('readwrite', s => s.put(list, keyOf(c)));
  async function refresh(render) {
    const next = {};
    for (const c of api.project().chapters) next[c.id] = await load(c.id);
    urls.forEach(URL.revokeObjectURL); urls = [];
    lists = next; render();
  }
  async function add(chapter, name, blob) { await store(chapter, [...await load(chapter), { name, blob, t: Date.now() }]); }
  const dateOf = w => { const p = api.project(); if (!p.launch?.date) return ''; const d = new Date(p.launch.date + 'T12:00'); d.setDate(d.getDate() + w * 7); return d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const script = () => {
    const p = api.project(), say = (p.pronunciation || []).filter(x => x.word && x.say);
    const mark = line => say.reduce((t, x) => t.replace(new RegExp(`(?<![\\p{L}])(${escRe(x.word)})(?![\\p{L}])`, 'giu'), `$1 [di: ${x.say}]`), line);
    return `GUION DE AUDIOLIBRO\n${p.title}${p.author ? ' — ' + p.author : ''}\n\n${say.length ? 'PRONUNCIACIÓN\n' + say.map(x => `${x.word}: ${x.say}`).join('\n') + '\n\n' : ''}` +
      p.chapters.map((c, i) => `=== ${i + 1}. ${c.title} ===\n\n` + api.lines(c.doc).filter(l => l.trim()).map((l, k) => `[${k + 1}] ${mark(l)}`).join('\n\n')).join('\n\n\n');
  };

  const views = {
    audio() {
      const p = api.project(), say = p.pronunciation ||= [];
      return head('Audiolibro y notas de voz') + `<h3>Grabaciones</h3>${p.chapters.map(c => `<div class="event" data-au="${c.id}"><b>${esc(c.title)}</b>
          ${(lists[c.id] || []).map((a, i) => { const u = URL.createObjectURL(a.blob); urls.push(u); return `<div class="row"><audio controls src="${u}"></audio><small>${esc(a.name)}</small><button data-st="delaudio" data-i="${i}">Borrar</button></div>`; }).join('')}
          <div class="row"><button data-st="rec" class="${recording === c.id ? 'primary' : ''}">${recording === c.id ? '■ Parar' : '● Grabar'}</button><label class="filebtn">Añadir archivo<input type="file" accept="audio/*" data-stf="audio" hidden></label></div></div>`).join('')}
        <h3>Pronunciación</h3>${say.map((x, i) => `<div class="row" data-say="${i}"><input data-sy="word" placeholder="Palabra" value="${esc(x.word)}"><input data-sy="say" placeholder="Se dice…" value="${esc(x.say)}"><button data-st="delsay">✕</button></div>`).join('')}<button data-st="addsay">Añadir palabra</button>
        <h3>Para llevar</h3><div class="row"><button class="primary" data-st="script">Guardar guion</button><button data-st="pack">Guion y audios (ZIP)</button></div>
        <p class="hint">Las grabaciones se quedan en este dispositivo: no van en las copias ni en Drive. Guárdalas con el ZIP.</p></div>`;
    },
    launch() {
      const p = api.project(), l = p.launch ||= { date: '', tasks: PLAN.map(([w, text]) => ({ w, text, done: false })) };
      const done = l.tasks.filter(t => t.done).length;
      return head('Plan de lanzamiento') + `<label class="field">Día de publicación<input type="date" data-st="date" value="${l.date}"></label><p class="lead">${done} de ${l.tasks.length} hechas</p>
        ${l.tasks.map((t, i) => `<div class="row" data-task="${i}"><input type="checkbox" data-lt="done" ${t.done ? 'checked' : ''} aria-label="Hecha"><input data-lt="text" value="${esc(t.text)}"><small>${dateOf(t.w) || (t.w ? `${Math.abs(t.w)} sem. ${t.w < 0 ? 'antes' : 'después'}` : 'El día')}</small><button data-st="deltask">✕</button></div>`).join('')}
        <div class="row"><button data-st="addtask">Añadir tarea</button><button data-st="saveplan">Guardar como texto</button></div></div>`;
    },
  };

  async function click(b, render) {
    const p = api.project(), a = b.dataset.st;
    if (a === 'rec') {
      const c = b.closest('[data-au]').dataset.au;
      if (recorder) { const same = recording === c; recorder.stop(); if (same) return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), chunks = [], r = new MediaRecorder(stream);
        r.ondataavailable = e => chunks.push(e.data);
        r.onstop = async () => {
          stream.getTracks().forEach(t => t.stop()); if (recorder === r) { recorder = null; recording = ''; }
          await add(c, `Grabación ${new Date().toLocaleString('es')}`, new Blob(chunks, { type: r.mimeType })); refresh(render);
        };
        r.start(); recorder = r; recording = c; render();
      } catch { api.toast('No pude usar el micrófono. Revisa el permiso.'); }
    } else if (a === 'delaudio') {
      const c = b.closest('[data-au]').dataset.au;
      api.confirm('¿Borrar esta grabación?', 'Borrar', async () => { const l = await load(c); l.splice(+b.dataset.i, 1); await store(c, l); refresh(render); });
    } else if (a === 'script') { save(nameFor(p, 'txt').replace('.txt', ' audiolibro.txt'), new Blob([script()], { type: 'text/plain' })); api.toast('Guion guardado'); }
    else if (a === 'pack') {
      const zip = new JSZip(); zip.file('guion.txt', script());
      for (const [i, c] of p.chapters.entries()) for (const [k, x] of (await load(c.id)).entries()) zip.file(`audios/${i + 1}-${k + 1}.${/mp4|aac|m4a/.test(x.blob.type) ? 'm4a' : /mpeg|mp3/.test(x.blob.type) ? 'mp3' : /wav/.test(x.blob.type) ? 'wav' : 'webm'}`, await x.blob.arrayBuffer());
      save(nameFor(p, 'zip').replace('.zip', ' audiolibro.zip'), await zip.generateAsync({ type: 'blob' })); api.toast('ZIP guardado');
    } else if (a === 'saveplan') save(nameFor(p, 'txt').replace('.txt', ' lanzamiento.txt'), new Blob([p.launch.tasks.map(t => `${t.done ? '[x]' : '[ ]'} ${dateOf(t.w)} ${t.text}`).join('\n')], { type: 'text/plain' }));
    else {
      if (a === 'addsay') p.pronunciation.push({ word: '', say: '' });
      else if (a === 'delsay') p.pronunciation.splice(+b.closest('[data-say]').dataset.say, 1);
      else if (a === 'addtask') p.launch.tasks.push({ w: 0, text: '', done: false });
      else if (a === 'deltask') p.launch.tasks.splice(+b.closest('[data-task]').dataset.task, 1);
      api.save(); render();
    }
  }
  function input(t, render) {
    const p = api.project();
    if (t.dataset.sy) p.pronunciation[+t.closest('[data-say]').dataset.say][t.dataset.sy] = t.value;
    else if (t.dataset.lt) p.launch.tasks[+t.closest('[data-task]').dataset.task][t.dataset.lt] = t.type === 'checkbox' ? t.checked : t.value;
    else if (t.dataset.st === 'date') { p.launch.date = t.value; api.save(); render(); return true; }
    else if (t.dataset.stf) { const f = t.files[0]; if (f) add(t.closest('[data-au]').dataset.au, f.name, f).then(() => refresh(render)); return true; }
    else return false;
    api.save(); return true;
  }
  return { views, click, input, refresh, stop: () => recorder?.stop() };
}
