// El libro impreso: vista de páginas, tapa completa para imprenta, comparación de estilos y paquetes
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { PDFDocument } from 'pdf-lib';
import { buildPdf, save, nameFor } from './io.js';
import { coverImage, normalize, INKS } from './cover.js';
import { PRESETS, designOf, cleanDesign } from './design.js';
import { PAGES } from './fonts.js';

globalThis.pdfjsWorker = worker;
const pt = mm => mm * 2.83465;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const PAPERS = { crema: ['Crema', .0635], blanco: ['Blanco', .0572] };
export const BLEED = 3.2;
export const spineWidth = (pages, paper) => pages * PAPERS[paper][1];
const trimOf = p => p.trim && PAGES[p.trim] ? p.trim : p.page && p.page !== 'A4' ? p.page : '6x9';
const options = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
const trims = sel => options(Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, v[0]])), sel);

export async function pageCount(p, trim, design = designOf(p)) {
  const [, w, h] = PAGES[trim];
  const blob = await buildPdf({ ...p, design }, p.chapters, { sheet: { w, h }, margin: w < 130 ? 14 : 18, numbers: 'bottom', titlePage: true });
  return (await PDFDocument.load(await blob.arrayBuffer())).getPageCount();
}

export function createPress(root, api) {
  let run = 0;
  const open = html => { run++; root.innerHTML = html; root.hidden = false; root.scrollTop = 0; root.onclick = root.oninput = root.onchange = null; };
  const close = () => { run++; root.hidden = true; root.innerHTML = ''; };
  const head = title => `<header class="presshead"><button data-p="close">‹ Volver</button><h2>${title}</h2></header>`;

  /* ── Vista de imprenta página a página ── */
  async function preview(bytes) {
    open(`${head('Así se imprime')}<div class="sheets"><p>Preparando las páginas…</p></div><div class="pager"><button data-p="prev" aria-label="Anterior">‹</button><input type="range" min="1" value="1" aria-label="Página"><output></output><button data-p="next" aria-label="Siguiente">›</button></div>`);
    const mine = run, doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    if (mine !== run) return;
    const range = root.querySelector('input[type=range]'), box = root.querySelector('.sheets');
    const spread = document.body.classList.contains('tablet') || document.body.classList.contains('desktop');
    let at = 1, drawing = 0;
    range.max = doc.numPages;
    // en pantallas grandes se ven dos páginas enfrentadas: las pares a la izquierda
    const pair = n => !spread ? [n] : n === 1 ? [0, 1] : [n - n % 2, n - n % 2 + 1].filter(x => x <= doc.numPages);
    async function draw() {
      const turn = ++drawing, list = pair(at), canvases = [];
      for (const n of list) {
        const c = document.createElement('canvas');
        if (n) {
          const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
          const k = Math.min((box.clientWidth - 30) / list.length / base.width, (box.clientHeight - 20) / base.height);
          const view = page.getViewport({ scale: k * Math.min(2, devicePixelRatio) });
          c.width = view.width; c.height = view.height; c.style.width = base.width * k + 'px';
          await page.render({ canvasContext: c.getContext('2d'), viewport: view }).promise;
          c.dataset.page = n;
        } else c.className = 'none';
        canvases.push(c);
      }
      if (turn !== drawing || mine !== run) return;
      box.replaceChildren(...canvases);
      range.value = at;
      root.querySelector('output').textContent = `${list.filter(Boolean).join('–')} de ${doc.numPages}`;
    }
    const move = d => { const step = spread ? 2 : 1; at = Math.max(1, Math.min(doc.numPages, (spread && at > 1 ? at - at % 2 : at) + d * step)); draw(); };
    root.oninput = e => { if (e.target === range) { at = +range.value; draw(); } };
    root.onclick = e => { const a = e.target.closest('button')?.dataset.p; if (a === 'close') close(); else if (a) move(a === 'next' ? 1 : -1); };
    draw();
  }

  /* ── Tapa completa: contraportada, lomo y portada ── */
  function wrap() {
    const p = api.project(), o = p.wrap ||= { paper: 'crema', bleed: true, barcode: true, spineText: true };
    let trim = trimOf(p), pages = 0;
    open(`${head('Tapa para imprenta')}<div class="pressbody"><canvas class="wrapview"></canvas><p class="dims">Contando las páginas…</p>
      <div class="cols"><label class="field">Tamaño del libro<select data-w="trim">${trims(trim)}</select></label>
      <label class="field">Papel interior<select data-w="paper">${options(Object.fromEntries(Object.entries(PAPERS).map(([k, v]) => [k, v[0]])), o.paper)}</select></label>
      <label class="field">Páginas del interior<input type="number" min="1" data-w="pages"></label>
      <label class="check"><input type="checkbox" data-w="bleed" ${o.bleed ? 'checked' : ''}> Sangrado de 3,2 mm</label>
      <label class="check"><input type="checkbox" data-w="barcode" ${o.barcode ? 'checked' : ''}> Hueco para el código de barras</label>
      <label class="check"><input type="checkbox" data-w="spineText" ${o.spineText ? 'checked' : ''}> Título en el lomo (desde 80 páginas)</label></div>
      <label class="field">Texto de contraportada<textarea rows="5" data-w="blurb">${esc(p.blurb)}</textarea></label>
      <div class="row"><button class="primary" data-p="pdf">Guardar PDF para imprenta</button><button data-p="png">Guardar como imagen</button></div>
      <p class="hint">Los colores, la foto y la letra salen de «Tapa». Antes de encargar, comprueba las medidas con la plantilla de tu imprenta.</p></div>`);
    const view = root.querySelector('.wrapview');
    const measures = () => {
      const [, w, h] = PAGES[trim], spine = spineWidth(pages, o.paper), b = o.bleed ? BLEED : 0;
      return { w, h, spine, b, W: w * 2 + spine + b * 2, H: h + b * 2 };
    };
    async function paint(canvas, dpi) {
      const m = measures(), k = dpi / 25.4, c = normalize(p.cover);
      canvas.width = Math.round(m.W * k); canvas.height = Math.round(m.H * k);
      const g = canvas.getContext('2d');
      await document.fonts.load(`40px "${c.font}"`).catch(() => {});
      const img = new Image(); img.src = await coverImage(p, Math.round((m.w + m.b) * k), Math.round(m.H * k)); await img.decode();
      g.fillStyle = c.color; g.fillRect(0, 0, canvas.width, canvas.height);
      const frontX = (m.b + m.w + m.spine) * k;
      g.drawImage(img, frontX, 0);
      const stops = INKS[c.ink][1], ink = g.createLinearGradient(0, 0, canvas.width, canvas.height * .3);
      stops.forEach((s, i) => ink.addColorStop(i / (stops.length - 1), s));
      g.fillStyle = g.strokeStyle = ink;
      // contraportada
      const left = (m.b + m.w * .13) * k, width = m.w * .74 * k, size = m.w * .032 * k;
      if (c.frame !== 'ninguno') { g.lineWidth = m.w * .004 * k; g.strokeRect((m.b + m.w * .07) * k, (m.b + m.w * .07) * k, m.w * .86 * k, (m.h - m.w * .14) * k); }
      g.font = `${size}px "${c.font}"`; g.textAlign = 'left';
      let y = (m.b + m.h * .16) * k;
      for (const para of String(p.blurb || '').split('\n')) {
        let line = '';
        for (const word of para.split(/\s+/)) { const t = (line + ' ' + word).trim(); if (g.measureText(t).width > width && line) { g.fillText(line, left, y); y += size * 1.45; line = word; } else line = t; }
        g.fillText(line, left, y); y += size * 1.45;
        if (y > (m.b + m.h * .74) * k) break;
      }
      if (o.barcode) { g.fillStyle = '#ffffff'; g.fillRect((m.b + m.w - 62) * k, (m.b + m.h - 42) * k, 50 * k, 30 * k); g.fillStyle = ink; }
      if (o.spineText && pages >= 80) {
        g.save(); g.translate((m.b + m.w + m.spine / 2) * k, canvas.height / 2); g.rotate(Math.PI / 2);
        const s = Math.min(m.spine * .55, 8) * k;
        g.font = `${s}px "${c.font}"`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText([p.title || 'Sin título', p.author].filter(Boolean).join('   ·   '), 0, 0, (m.h - 24) * k);
        g.restore();
      }
    }
    let token = 0;
    async function refresh() {
      const mine = run, t = ++token;
      if (!pages) return;
      const m = measures(), tmp = document.createElement('canvas');
      await paint(tmp, 70);
      if (mine !== run || t !== token) return;
      view.width = tmp.width; view.height = tmp.height;
      const g = view.getContext('2d'), k = 70 / 25.4;
      g.drawImage(tmp, 0, 0);
      // guías de corte y pliegue, solo en pantalla
      g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,60,60,.9)'; g.strokeRect(m.b * k, m.b * k, (m.W - m.b * 2) * k, m.h * k);
      for (const x of [m.b + m.w, m.b + m.w + m.spine]) { g.beginPath(); g.moveTo(x * k, 0); g.lineTo(x * k, view.height); g.stroke(); }
      const n = v => v.toFixed(1).replace('.', ',');
      root.querySelector('.dims').textContent = `${n(m.W)} × ${n(m.H)} mm en total · lomo ${n(m.spine)} mm · ${pages} páginas. Las líneas rojas son guías y no se imprimen.`;
    }
    async function count() {
      const mine = run;
      pages = 0;
      const n = await pageCount(p, trim);
      if (mine !== run) return;
      // los libros impresos tienen un número par de páginas
      pages = n + n % 2;
      root.querySelector('[data-w=pages]').value = pages;
      refresh();
    }
    root.oninput = e => {
      const k = e.target.dataset.w;
      if (!k) return;
      if (k === 'trim') { trim = p.trim = e.target.value; api.save(); return count(); }
      if (k === 'pages') pages = Math.max(1, +e.target.value || 1);
      else if (k === 'blurb') p.blurb = e.target.value;
      else o[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      api.save(); refresh();
    };
    root.onclick = async e => {
      const a = e.target.closest('button')?.dataset.p;
      if (a === 'close') return close();
      if (!a) return;
      if (!pages) return api.toast('Todavía estoy contando las páginas');
      api.toast('Preparando la tapa…');
      const big = document.createElement('canvas'), m = measures();
      await paint(big, 300);
      const jpg = big.toDataURL('image/jpeg', .93);
      if (a === 'png') { const blob = await (await fetch(jpg)).blob(); save(nameFor(p, 'jpg').replace('.jpg', ' tapa.jpg'), blob); }
      else {
        const pdf = await PDFDocument.create(), page = pdf.addPage([pt(m.W), pt(m.H)]);
        page.drawImage(await pdf.embedJpg(jpg), { x: 0, y: 0, width: pt(m.W), height: pt(m.H) });
        page.setTrimBox(pt(m.b), pt(m.b), pt(m.W - m.b * 2), pt(m.h));
        save(nameFor(p, 'pdf').replace('.pdf', ' tapa.pdf'), new Blob([await pdf.save()], { type: 'application/pdf' }));
      }
      api.toast('Tapa guardada');
    };
    count();
  }

  /* ── Comparar estilos ── */
  function compare(apply) {
    const p = api.project(), cost = api.settings.cost ||= { fixed: 1, page: .012 };
    let trim = trimOf(p);
    const picks = ['clasico', 'novela', 'moderno'];
    const styles = Object.fromEntries([['actual', 'El actual'], ...Object.entries(PRESETS).map(([k, v]) => [k, v.name])]);
    const designFor = k => k === 'actual' ? designOf(p) : cleanDesign(PRESETS[k]);
    open(`${head('Comparar estilos')}<div class="pressbody"><div class="cols"><label class="field">Tamaño del libro<select data-c="trim">${trims(trim)}</select></label>
      <label class="field">Coste fijo por ejemplar (€)<input type="number" step="0.1" data-c="fixed" value="${cost.fixed}"></label>
      <label class="field">Coste por página (€)<input type="number" step="0.001" data-c="page" value="${cost.page}"></label></div>
      <div class="versus">${picks.map((k, i) => `<div><select data-c="s${i}" aria-label="Estilo ${i + 1}">${options(styles, k)}</select><p class="big">…</p><p class="money"></p><button data-use="${i}">Usar este</button></div>`).join('')}</div>
      <p class="hint">El coste es una cuenta tuya con los precios de arriba; cámbialos por los de tu imprenta.</p></div>`);
    const counts = [];
    const money = () => counts.forEach((n, i) => { if (n) root.querySelectorAll('.money')[i].textContent = `≈ ${(+cost.fixed + n * cost.page).toFixed(2).replace('.', ',')} € por ejemplar`; });
    async function count(i) {
      const mine = run, k = picks[i], col = root.querySelectorAll('.versus>div')[i];
      col.querySelector('.big').textContent = '…';
      const n = await pageCount(p, trim, designFor(k));
      if (mine !== run || picks[i] !== k) return;
      counts[i] = n; col.querySelector('.big').textContent = `${n} páginas`; money();
    }
    const all = async () => { for (let i = 0; i < 3; i++) await count(i); };
    root.oninput = e => {
      const k = e.target.dataset.c;
      if (!k) return;
      if (k === 'trim') { trim = e.target.value; all(); }
      else if (k === 'fixed' || k === 'page') { cost[k] = +e.target.value || 0; api.save(); money(); }
      else { picks[+k[1]] = e.target.value; count(+k[1]); }
    };
    root.onclick = e => {
      const b = e.target.closest('button');
      if (b?.dataset.p === 'close') close();
      else if (b?.dataset.use) { const d = designFor(picks[+b.dataset.use]); close(); apply(d); }
    };
    all();
  }

  return { preview, wrap, compare, close, get open() { return !root.hidden; } };
}

// en qué páginas impresas cae cada término
export async function indexPages(p, terms) {
  const [, w, h] = PAGES[trimOf(p)];
  const blob = await buildPdf(p, p.chapters, { sheet: { w, h }, margin: w < 130 ? 14 : 18, numbers: 'bottom', titlePage: true });
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
  const low = s => s.toLocaleLowerCase('es').replace(/\s+/g, ' '), pages = [];
  for (let n = 2; n <= doc.numPages; n++) pages.push(low((await (await doc.getPage(n)).getTextContent()).items.map(i => i.str + (i.hasEOL ? ' ' : '')).join('')));
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return terms.map(t => { const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(low(t))}(?![\\p{L}\\p{N}])`, 'u'); return [t, pages.flatMap((s, i) => re.test(s) ? [i + 1] : [])]; })
    .filter(x => x[1].length).sort((a, b) => a[0].localeCompare(b[0], 'es'));
}
export const saveStyle = p => save(nameFor(p, 'estilo').replace('.estilo', '.candilestilo'), new Blob([JSON.stringify({ candilStyle: 1, design: designOf(p) })], { type: 'application/json' }));
export async function loadStyle(file) {
  const data = JSON.parse(await file.text());
  if (!data.candilStyle || !data.design) throw new Error('Ese archivo no es un estilo de Candil');
  return cleanDesign(data.design);
}
