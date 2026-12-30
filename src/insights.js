// Informe del texto: largo de cada parte, repeticiones y ritmo de las frases. Todo se calcula en el dispositivo
import { seconds, clock, blankCues } from './cues.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const STOP = new Set('a al algo alguien ante antes aquel aquella aqui asi aun aunque bajo bien cada casi como con contra cual cuando cuanto de del desde donde dos el ella ellas ellos en entonces entre era eran eres es esa esas ese eso esos esta estaba estaban estamos estan estar estas este esto estos estoy fin fue fueron ha habia habian hace hacer hacia han has hasta hay he la las le les lo los mas me mi mientras mis mismo mucho muy nada ni no nos nosotros nuestra nuestro o otra otro para pero poco por porque pues que quien se sea ser si sido sin sobre solo son soy su sus tal tambien tan tanto te tenia tengo ti tiene tienen toda todas todo todos tu tus un una unas uno unos usted va vamos van vez voy y ya yo the of and to in is it that was for on with as he she they you i be at by this had not are but from or have an were her his'.split(' '));
const plain = s => s.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300\u0301\u0308]/g, '').normalize('NFC');
const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu;
const PALETTE = ['#a8442f', '#2f5a7a', '#5d7a3a', '#8a5a9a', '#b8862b', '#3f7f76'];

export function analyze(project, lines) {
  const script = project.type === 'guion', freq = new Map(), close = new Map(), grams = new Map(), sentences = [], chapters = [];
  for (const c of project.chapters) {
    const seen = new Map();
    let at = 0;
    for (const raw of lines(c.doc)) {
      const line = blankCues(raw);
      for (const s of line.match(/[^.!?…]+[.!?…]*/g) || []) {
        const words = (s.match(WORD) || []);
        if (!words.length) continue;
        sentences.push({ c: c.id, text: s.trim(), n: words.length });
        const flat = words.map(plain);
        for (let i = 0; i + 3 <= flat.length; i++) {
          const g = flat.slice(i, i + 3);
          if (g.filter(w => !STOP.has(plain(w))).length < 1) continue;
          const k = g.join(' '), v = grams.get(k) || { n: 0, c: c.id, q: words[i] };
          v.n++; grams.set(k, v);
        }
        for (const w of flat) {
          at++;
          if (w.length < 4 || STOP.has(w)) continue;
          const f = freq.get(w) || { n: 0, c: c.id }; f.n++; freq.set(w, f);
          if (seen.has(w) && at - seen.get(w) <= 30) { const v = close.get(w) || { n: 0, c: c.id }; v.n++; close.set(w, v); }
          seen.set(w, at);
        }
      }
    }
    chapters.push({ id: c.id, title: c.title, words: at, pov: (c.pov || '').trim(), goal: +c.goal || 0, doc: c.doc });
  }
  const top = (map, min, max) => [...map].filter(([, v]) => v.n >= min).sort((a, b) => b[1].n - a[1].n).slice(0, max).map(([w, v]) => ({ w, ...v }));
  const n = sentences.length, total = chapters.reduce((s, c) => s + c.words, 0);
  return {
    script, chapters, total, sentences: n, average: n ? sentences.reduce((s, x) => s + x.n, 0) / n : 0,
    rhythm: [['Cortas (hasta 8)', sentences.filter(x => x.n <= 8).length], ['Medias (9 a 20)', sentences.filter(x => x.n > 8 && x.n <= 20).length], ['Largas (21 a 35)', sentences.filter(x => x.n > 20 && x.n <= 35).length], ['Muy largas (más de 35)', sentences.filter(x => x.n > 35).length]],
    longest: sentences.filter(x => x.n > 25).sort((a, b) => b.n - a.n).slice(0, 6),
    often: top(freq, 3, 16), near: top(close, 1, 16).map(x => ({ ...x, n: x.n + 1 })), phrases: top(grams, 3, 10),
  };
}

export function createInsights(root, api) {
  function render() {
    const r = analyze(api.project(), api.lines), wpm = api.wpm();
    const povs = [...new Set(r.chapters.map(c => c.pov).filter(Boolean))], tint = c => c.pov ? PALETTE[povs.indexOf(c.pov) % PALETTE.length] : '#8d8791';
    const most = Math.max(1, ...r.chapters.map(c => Math.max(c.words, c.goal)));
    const chips = list => list.length ? `<div class="words">${list.map(x => `<button data-go="${x.c}" data-q="${esc(x.q || x.w)}">${esc(x.w)} <em>${x.n}</em></button>`).join('')}</div>` : '<p>Nada que señalar.</p>';
    const peak = Math.max(1, ...r.rhythm.map(x => x[1]));
    root.innerHTML = `<div class="showhead"><h2>Informe del texto</h2><button data-close>Cerrar</button></div><div class="showbody">
      <dl><div><dt>Palabras</dt><dd>${r.total.toLocaleString('es')}</dd></div><div><dt>Frases</dt><dd>${r.sentences}</dd></div><div><dt>Palabras por frase</dt><dd>${r.average.toFixed(1).replace('.', ',')}</dd></div><div><dt>Leído en voz alta</dt><dd>${clock(r.chapters.reduce((s, c) => s + seconds(c.doc, r.script, wpm), 0))}</dd></div></dl>
      <h3>Largo de cada parte</h3>${povs.length ? `<p class="legend">${povs.map((p, i) => `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(p)}</span>`).join('')}</p>` : '<p class="hint">Pon el punto de vista en Notas y fichas para ver quién narra cada parte.</p>'}
      <div class="bars">${r.chapters.map(c => `<button data-go="${c.id}"><span>${esc(c.title)}</span><i><u style="width:${c.words / most * 100}%;background:${tint(c)}"></u>${c.goal ? `<s style="left:${c.goal / most * 100}%"></s>` : ''}</i><em>${c.words}${c.goal ? `/${c.goal}` : ''}<small>${clock(seconds(c.doc, r.script, wpm))}</small></em></button>`).join('')}</div>
      <h3>Ritmo de las frases</h3><div class="bars rhythm">${r.rhythm.map(([label, n]) => `<div><span>${label}</span><i><u style="width:${n / peak * 100}%"></u></i><em>${n}</em></div>`).join('')}</div>
      <h3>Palabras repetidas muy juntas</h3>${chips(r.near)}
      <h3>Las que más usas</h3>${chips(r.often)}
      <h3>Frases hechas que repites</h3>${chips(r.phrases)}
      <h3>Frases más largas</h3>${r.longest.length ? r.longest.map(s => `<button class="long" data-go="${s.c}" data-q="${esc(s.text.slice(0, 30))}"><em>${s.n} palabras</em> ${esc(s.text.length > 150 ? s.text.slice(0, 150) + '…' : s.text)}</button>`).join('') : '<p>Ninguna pasa de 25 palabras.</p>'}
      </div>`;
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('close' in b.dataset) api.close();
    else if (b.dataset.go) api.go(b.dataset.go, b.dataset.q || '');
  });
  return { open() { root.hidden = false; render(); root.scrollTop = 0; } };
}
