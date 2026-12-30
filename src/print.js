// Impresión: compone el PDF según las opciones y lo manda a la impresora
import { PDFDocument, degrees } from 'pdf-lib';
import { buildPdf, save } from './io.js';
import { PAGES } from './fonts.js';

const pt = mm => mm * 2.83465;
export const PRINT_DEFAULTS = { paper: 'A4', layout: 'una', margin: 'normal', size: 12, spacing: 1.3, numbers: 'bottom', header: '', cover: 'titulo', gutter: 0, scope: 'all', bleed: 0, blank: 0, odd: '', large: '' };
const MARGINS = { estrecho: 12, normal: 20, ancho: 30 };

export async function compose(p, chapters, o, coverData) {
  const [, w, h] = PAGES[o.paper];
  const half = o.layout !== 'una';
  // en dos por hoja y folleto cada página mide media hoja
  const page = half ? { w: h / 2, h: w } : { w, h };
  const margin = Math.min(MARGINS[o.margin], page.w * 0.14);
  const blob = await buildPdf(p, chapters, { sheet: page, margin, size: +o.size, spacing: +o.spacing, odd: !!o.odd, large: !!o.large, numbers: o.numbers, header: o.header === 'alt' ? 'alt' : !!o.header, titlePage: o.cover === 'titulo', coverImage: o.cover === 'color' ? coverData : null });
  const src = await PDFDocument.load(await blob.arrayBuffer());
  const total = src.getPageCount(), gutter = pt(+o.gutter || 0);
  if (!half) {
    // margen extra hacia el lado que se encuaderna, alternando en páginas pares
    if (gutter) src.getPages().forEach((pg, i) => pg.translateContent(i % 2 ? -gutter / 2 : gutter / 2, 0));
    for (let i = 0; i < +o.blank; i++) { src.insertPage(0, [pt(page.w), pt(page.h)]); src.addPage([pt(page.w), pt(page.h)]); }
    const b = pt(+o.bleed || 0);
    if (b) for (const pg of src.getPages()) {
      const { width, height } = pg.getSize();
      pg.setMediaBox(-b, -b, width + b * 2, height + b * 2); pg.setBleedBox(-b, -b, width + b * 2, height + b * 2); pg.setTrimBox(0, 0, width, height);
    }
    return { bytes: await src.save(), pages: src.getPageCount(), sheets: src.getPageCount() };
  }
  const out = await PDFDocument.create();
  const n = o.layout === 'folleto' ? Math.ceil(total / 4) * 4 : Math.ceil(total / 2) * 2;
  const order = [];
  if (o.layout === 'folleto') for (let s = 0; s < n / 4; s++) order.push([n - 1 - 2 * s, 2 * s], [2 * s + 1, n - 2 - 2 * s]);
  else for (let i = 0; i < n; i += 2) order.push([i, i + 1]);
  const pages = await out.embedPdf(src, [...Array(total).keys()]);
  for (const pair of order) {
    const sheet = out.addPage([pt(h), pt(w)]);
    pair.forEach((i, side) => { if (i < total) sheet.drawPage(pages[i], { x: side * pt(h) / 2, y: 0, width: pt(h) / 2, height: pt(w), rotate: degrees(0) }); });
  }
  return { bytes: await out.save(), pages: total, sheets: o.layout === 'folleto' ? n / 4 : n / 2 };
}

const base64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

export function send(bytes, name) {
  if (window.CandilAndroid) return window.CandilAndroid.printPdf(name, base64(bytes));
  document.getElementById('printframe')?.remove();
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const f = document.createElement('iframe');
  f.id = 'printframe'; f.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;border:0';
  f.onload = () => setTimeout(() => {
    try { f.contentWindow.focus(); f.contentWindow.print(); }
    catch { if (!window.open(url)) save(name, new Blob([bytes], { type: 'application/pdf' })); }
  }, 300);
  f.src = url;
  document.body.append(f);
}
