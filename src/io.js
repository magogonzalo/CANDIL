// Exportar e importar: DOCX, PDF, Fountain, Final Draft, texto y copia de proyecto
import * as D from 'docx';
import pdfMake from 'pdfmake/build/pdfmake';
import mammoth from 'mammoth/mammoth.browser';
import JSZip from 'jszip';
import { FONTS, GROUPS, PAGES, slug, variant } from './fonts.js';
import { ORNAMENTS, designOf, splitStart, notesOf, alignOf } from './design.js';
import { SIZES } from './rich.js';

const frac = a => SIZES[a?.size] || 1;
// medidas reales de las imágenes que no las traen (por ejemplo, las importadas de Word)
async function measure(chapters) {
  const dims = new Map(), found = [];
  const walk = n => { if (n.type === 'image') found.push(n.attrs); n.content?.forEach(walk); };
  chapters.forEach(c => walk(c.doc));
  await Promise.all(found.map(a => new Promise(res => {
    if (a.w && a.h) { dims.set(a.src, [+a.w, +a.h]); return res(); }
    const i = new window.Image(); i.onload = () => { dims.set(a.src, [i.width, i.height]); res(); }; i.onerror = () => { dims.set(a.src, [800, 600]); res(); }; i.src = a.src;
  })));
  return dims;
}
const BOXSTYLE = {
  carta: { border: 1 }, correo: { border: 1, mono: true }, diario: { italic: true, left: 1 }, chat: {}, poema: { align: 'center' },
  cancion: {}, epigrafe: { align: 'right', italic: true }, noticia: { rules: true }, sueno: { italic: true, color: '#55555f' },
};

export { FONTS };

export const plain = n => n.text ?? (n.type === 'hardBreak' ? '\n' : (n.content || []).map(plain).join(''));
export const blocksText = doc => (doc.content || []).flatMap(b => b.content && b.content[0]?.type !== 'text' && b.type !== 'paragraph' && b.type !== 'heading' ? blocksText(b) : plain(b));
const fileName = (p, ext) => (p.title || 'Sin titulo').normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.' + ext;

export function save(name, blob) {
  if (window.CandilAndroid) {
    const r = new FileReader();
    r.onload = () => window.CandilAndroid.saveFile(name, blob.type || 'application/octet-stream', r.result.split(',')[1]);
    r.readAsDataURL(blob);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

/* ───── DOCX ───── */
// Letras equivalentes que ya trae Word, para que el archivo se vea igual en cualquier equipo
const NAMED = { 'EB Garamond': 'Garamond', 'Cormorant Garamond': 'Garamond', 'Libre Baskerville': 'Baskerville Old Face', 'Libre Caslon Text': 'Book Antiqua', Tinos: 'Times New Roman', 'PT Serif': 'Cambria', 'Courier Prime': 'Courier New', 'Special Elite': 'Courier New', Inter: 'Calibri', 'Atkinson Hyperlegible': 'Verdana', 'Libre Franklin': 'Franklin Gothic Book', Oswald: 'Arial Narrow' };
const wordFont = f => f && (NAMED[f] || (GROUPS.Manuscrita.includes(f) ? 'Segoe Script' : 'Georgia'));
// Medidas de la hoja elegida, en milímetros
const sheet = p => { const [, w, h] = PAGES[p.page] || PAGES.A4; return { w, h, margin: w < 160 ? 16 : 25.4 }; };
const twips = mm => Math.round(mm * 56.6929);
const pt = mm => mm * 2.83465;
const ALIGN = { left: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED };
const EL_DOCX = {
  scene: { keepNext: true, spacing: { before: 240 } },
  action: { spacing: { before: 240 } },
  character: { indent: { left: 3168 }, keepNext: true, spacing: { before: 240 } },
  parenthetical: { indent: { left: 2304, right: 2304 }, keepNext: true },
  dialogue: { indent: { left: 1440, right: 1900 } },
  transition: { alignment: D.AlignmentType.RIGHT, spacing: { before: 240 } },
};
const CAPS = ['scene', 'character', 'transition'];
const marksOf = t => Object.fromEntries((t.marks || []).map(k => [k.type, k.attrs || {}]));
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c.slice(1).toUpperCase() : undefined;
const HEAD_PT = [0, 18, 15, 13.5, 12.5, 12];

export async function toDocx(p, chapters, opt) {
  const script = p.type === 'guion';
  const style = designOf(p);
  const font = script ? 'Courier New' : wordFont(style.font || p.font);
  const size = Math.round((script ? 12 : style.size || p.size) * 2);
  let listId = 0;
  const design = designOf(p), notes = {};
  let noteId = 0;
  const runs = (node, extra = {}) => (node.content || []).map(t => {
    if (t.type === 'hardBreak') return new D.TextRun({ break: 1 });
    if (t.type === 'footnote') { notes[++noteId] = { children: [new D.Paragraph(t.attrs?.text || '')] }; return new D.FootnoteReferenceRun(noteId); }
    const m = marksOf(t), s = m.textStyle || {}, u = m.underline;
    return new D.TextRun({
      text: t.text, bold: !!m.bold || undefined, italics: !!m.italic || undefined, strike: !!m.strike,
      underline: u ? { type: u.line === 'dashed' ? D.UnderlineType.DASH : u.line === 'wavy' ? D.UnderlineType.WAVE : D.UnderlineType.SINGLE, color: hex(u.ink) } : undefined,
      font: wordFont(s.fontFamily?.replace(/"/g, '')), color: hex(s.color), size: s.fontSize ? Math.round(parseFloat(s.fontSize) * 2) : undefined,
      shading: hex(s.backgroundColor) ? { type: D.ShadingType.CLEAR, color: 'auto', fill: hex(s.backgroundColor) } : undefined,
      allCaps: s.caps === 'upper' || undefined, smallCaps: s.caps === 'small' || undefined,
      superScript: s.vert === 'super' || undefined, subScript: s.vert === 'sub' || undefined, ...extra,
    });
  });
  const out = [];
  const dims = await measure(chapters);
  const textPx = (sheet(p).w - 2 * sheet(p).margin) / 25.4 * 96;
  if (opt.titlePage) {
    out.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 4200 }, children: [new D.TextRun({ text: p.title, size: 56, bold: true })] }));
    if (p.author) out.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 480 }, children: [new D.TextRun({ text: p.author, size: 28 })] }));
  }
  chapters.forEach((c, i) => {
    let pageBreak = i > 0 ? !script : !!opt.titlePage;
    const para = o => { const x = new D.Paragraph({ ...o, pageBreakBefore: pageBreak }); pageBreak = false; return x; };
    const align = ALIGN[alignOf(design)], start = c.start || design.start;
    if (!script) {
      if (design.title === 'numero') out.push(para({ alignment: align, children: [new D.TextRun({ text: `CAPÍTULO ${i + 1}`, size: 20 })] }));
      out.push(para({ heading: D.HeadingLevel.HEADING_1, alignment: align, ...(design.title === 'bajo' ? { spacing: { before: 2600 } } : {}), children: [new D.TextRun(c.title)] }));
      if (design.ornament !== 'nada') out.push(para({ alignment: align, spacing: { after: 480 }, children: [new D.TextRun(ORNAMENTS[design.ornament].text)] }));
    }
    let prevText = false, first = !script;
    const walk = (n, ctx = {}) => {
      if (n.type === 'paragraph' || n.type === 'heading') {
        const a = n.attrs || {};
        const cut = first && n.type === 'paragraph' ? splitStart(n.content, start) : null;
        if (n.type === 'paragraph') first = false;
        const o = { children: cut ? [...runs({ content: [cut[0]] }, start === 'inicial' ? { size: size * 2.4 } : { allCaps: true }), ...runs({ content: cut[1] })] : runs(n, script && CAPS.includes(a.el) ? { allCaps: true, bold: a.el === 'scene' || undefined } : {}) };
        if (a.textAlign) o.alignment = ALIGN[a.textAlign];
        if (n.type === 'heading') o.heading = D.HeadingLevel['HEADING_' + (a.level || 1)];
        else if (script) Object.assign(o, EL_DOCX[a.el || 'action']);
        else if (ctx.list) Object.assign(o, ctx.list);
        else if (ctx.quote) o.style = 'Quote';
        else if (ctx.box) {
          const k = ctx.box, st = BOXSTYLE[k], side = { style: D.BorderStyle.SINGLE, size: 6, color: '888888', space: 6 };
          o.indent = { left: 567, right: 567 };
          if (st.align) o.alignment = ALIGN[st.align];
          if (k === 'chat') o.alignment = ctx.n++ % 2 ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT;
          if (st.border) o.border = { top: side, bottom: side, left: side, right: side };
          if (st.rules) o.border = { top: side, bottom: side };
          if (st.italic || st.color || st.mono) o.children = runs(n, { ...(st.italic ? { italics: true } : {}), ...(st.color ? { color: st.color.slice(1) } : {}), ...(st.mono ? { font: 'Courier New' } : {}) });
        }
        else if (p.indent && prevText && (!a.textAlign || a.textAlign === 'left' || a.textAlign === 'justify')) o.indent = { firstLine: 397 };
        if (a.lh || a.after) o.spacing = { ...o.spacing, ...(a.lh ? { line: Math.round(a.lh * 240) } : {}), ...(a.after ? { after: a.after * 20 } : {}) };
        if (a.ind || a.first) o.indent = { ...o.indent, ...(a.ind ? { left: (o.indent?.left || 0) + a.ind * 480 } : {}), ...(a.first ? { firstLine: 397 } : {}) };
        prevText = n.type === 'paragraph';
        out.push(para(o));
      } else if (n.type === 'image') {
        const [w, h] = dims.get(n.attrs.src), width = Math.min(textPx * frac(n.attrs), textPx), k = Math.min(width / w, textPx * 1.3 / h);
        const type = /^data:image\/png/.test(n.attrs.src) ? 'png' : 'jpg';
        out.push(para({ alignment: D.AlignmentType.CENTER, spacing: { before: 200, after: 200 }, children: [new D.ImageRun({ type, data: Uint8Array.from(atob(n.attrs.src.split(',')[1]), c => c.charCodeAt(0)), transformation: { width: Math.round(w * k), height: Math.round(h * k) } })] }));
        prevText = false;
      } else if (n.type === 'table') {
        if (pageBreak) out.push(para({}));
        out.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: (n.content || []).map(row => new D.TableRow({ children: (row.content || []).map(cell => new D.TableCell({ margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: (cell.content || []).map(x => new D.Paragraph({ children: runs(x, cell.type === 'tableHeader' ? { bold: true } : {}) })) })) })) }));
        prevText = false;
      } else if (n.type === 'box') {
        const inside = { box: n.attrs?.kind || 'carta', n: 0 };
        prevText = false; (n.content || []).forEach(x => { walk(x, inside); prevText = false; });
      } else if (n.type === 'horizontalRule') {
        out.push(para({ alignment: D.AlignmentType.CENTER, spacing: { before: 240, after: 240 }, children: [new D.TextRun(ORNAMENTS[design.ornament].text)] }));
        prevText = false;
      } else if (n.type === 'bulletList' || n.type === 'orderedList') {
        const list = n.type === 'bulletList' ? { bullet: { level: 0 } } : { numbering: { reference: 'num', level: 0, instance: ++listId } };
        (n.content || []).forEach(li => (li.content || []).forEach(x => walk(x, { list })));
        prevText = false;
      } else (n.content || []).forEach(x => walk(x, n.type === 'blockquote' ? { quote: true } : ctx));
    };
    (c.doc.content || []).forEach(n => walk(n));
  });
  const heading = (s) => ({ run: { font, size: s, bold: true, color: '000000' }, paragraph: { spacing: { before: 240, after: 240 } } });
  const doc = new D.Document({
    creator: p.author || 'Candil', title: p.title, footnotes: notes,
    styles: { default: { document: { run: { font, size }, paragraph: { spacing: { line: script ? 240 : 360 } } }, heading1: heading(32), heading2: heading(28), heading3: heading(26), heading4: heading(24), heading5: heading(22) }, paragraphStyles: [{ id: 'Quote', name: 'Quote', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { italics: true }, paragraph: { indent: { left: 720, right: 720 } } }] },
    numbering: { config: [{ reference: 'num', levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: '%1.', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
    sections: [{
      properties: { ...(chapters.every(c => c.columns === chapters[0].columns) && chapters[0].columns > 1 ? { column: { count: chapters[0].columns, space: 500 } } : {}), titlePage: !!opt.titlePage, page: { size: { width: twips(sheet(p).w), height: twips(sheet(p).h) }, margin: script ? { left: 2160, right: 1440, top: 1440, bottom: 1440 } : Object.fromEntries(['left', 'right', 'top', 'bottom'].map(k => [k, twips(sheet(p).margin)])) } },
      headers: { default: new D.Header({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({ children: [D.PageNumber.CURRENT] })] })] }), first: new D.Header({ children: [new D.Paragraph('')] }) },
      children: out,
    }],
  });
  save(fileName(p, 'docx'), await D.Packer.toBlob(doc));
}

/* ───── PDF ───── */
export async function toPdf(p, chapters, opt) {
  save(fileName(p, 'pdf'), await buildPdf(p, chapters, opt));
}
export async function buildPdf(p, chapters, opt) {
  const size_ = opt.sheet || sheet(p), margin = pt(opt.margin ?? size_.margin ?? sheet(p).margin);
  const script = p.type === 'guion';
  const style = designOf(p), vfs = {}, fonts = {};
  const large = !!opt.large;
  const bodyFont = script ? 'Courier Prime' : large ? 'Atkinson Hyperlegible' : style.font || p.font;
  const bodySize = large ? Math.max(16, opt.size || 0) : opt.size || (script ? 12 : style.size || p.size);
  // solo se cargan las fuentes que el documento usa
  const used = new Set([bodyFont]);
  for (const m of JSON.stringify(chapters.map(c => c.doc)).matchAll(/"fontFamily":"(.*?)(?<!\\)"/g)) { const f = m[1].replace(/\\?"/g, ''); if (FONTS.includes(f)) used.add(f); }
  for (const f of used) {
    const v = (w, st) => { const n = variant(f, w, st); vfs[n] = window.FONTDATA[n]; return n; };
    fonts[f] = { normal: v(400, 'normal'), bold: v(700, 'normal'), italics: v(400, 'italic'), bolditalics: v(700, 'italic') };
  }
  const design = designOf(p);
  const textW = pt(size_.w) - (script && !opt.sheet ? 180 : margin * 2), textH = pt(size_.h) - margin * 2;
  let noteNo = 0;
  const runs = (n, el) => {
    const r = (n.content || []).map(t => {
      if (t.type === 'hardBreak') return { text: '\n' };
      if (t.type === 'footnote') return { text: String(++noteNo), sup: true, fontSize: bodySize * .7 };
      const m = marksOf(t), s = m.textStyle || {}, u = m.underline;
      const deco = [u && 'underline', m.strike && 'lineThrough'].filter(Boolean);
      const f = s.fontFamily?.replace(/"/g, '');
      const size = large ? 0 : parseFloat(s.fontSize) || 0, base = size || bodySize;
      return {
        ...(hex(s.color) ? { color: s.color } : {}), ...(hex(s.backgroundColor) ? { background: s.backgroundColor } : {}),
        ...(size ? { fontSize: size } : {}), ...(s.vert ? { fontSize: base * 0.65, [s.vert === 'super' ? 'sup' : 'sub']: true } : {}),
        ...(u?.line ? { decorationStyle: u.line } : {}), ...(hex(u?.ink) ? { decorationColor: u.ink } : {}),
        text: (script && CAPS.includes(el)) || s.caps ? t.text.toLocaleUpperCase('es') : t.text,
        bold: !!m.bold || el === 'scene', italics: !!m.italic,
        ...(deco.length ? { decoration: deco.length > 1 ? deco : deco[0] } : {}), ...(FONTS.includes(f) && !large ? { font: f } : {}),
      };
    });
    return r.length ? r : ' ';
  };
  const EL = { scene: [0, 12, 0, 0], action: [0, 12, 0, 0], character: [158, 12, 0, 0], parenthetical: [115, 0, 100, 0], dialogue: [72, 0, 80, 0], transition: [0, 12, 0, 0] };
  const body = [];
  // márgenes del guion, reducidos cuando la página es más chica
  const k = Math.min(1, (pt(size_.w) - 144) / 415);
  if (k < 1) for (const key in EL) EL[key] = [EL[key][0] * k, EL[key][1], EL[key][2] * k, 0];
  const front = !!(opt.titlePage || opt.coverImage);
  if (opt.coverImage) body.push({ image: opt.coverImage, width: pt(size_.w), height: pt(size_.h), absolutePosition: { x: 0, y: 0 } });
  else if (opt.titlePage) body.push({ text: p.title, fontSize: 28, bold: true, alignment: 'center', margin: [0, pt(size_.h) * 0.25, 0, 24] }, { text: p.author || ' ', fontSize: 15, alignment: 'center' });
  chapters.forEach((c, i) => {
    const out = [];
    const align = alignOf(design), drop = design.title === 'bajo' ? pt(size_.h) * .16 : 30, start = c.start || design.start;
    if (c.banner) out.push({ image: c.banner, fit: [textW, textH * .3], alignment: 'center', margin: [0, 0, 0, 14] });
    const ornament = m => design.ornament === 'nada' ? { text: '* * *', alignment: 'center', margin: m } : { svg: ORNAMENTS[design.ornament].svg, width: 90, alignment: align, margin: m };
    if (!script) {
      const top = c.banner ? 6 : drop;
      if (design.title === 'numero') out.push({ text: `CAPÍTULO ${i + 1}`, fontSize: 10, characterSpacing: 2, alignment: 'center', margin: [0, top, 0, 6] });
      out.push({ text: c.title, fontSize: large ? 24 : 19, bold: true, alignment: align, margin: [0, design.title === 'numero' ? 0 : top, 0, design.ornament === 'nada' ? 30 : 8] });
      if (design.ornament !== 'nada') out.push(ornament([0, 0, 0, 26]));
    }
    noteNo = 0;
    let prevText = false, first = !script;
    const walk = (n, target) => {
      const a = n.attrs || {};
      if (n.type === 'paragraph') {
        const el = script ? a.el || 'action' : null;
        const cut = first ? splitStart(n.content, start) : null;
        first = false;
        const o = { text: cut ? [...[runs({ content: [cut[0]] })].flat().map(r => start === 'inicial' ? { ...r, fontSize: bodySize * 1.9 } : { ...r, text: r.text.toLocaleUpperCase('es') }), ...(cut[1].length ? runs({ content: cut[1] }) : [])] : runs(n, el), preserveLeadingSpaces: true };
        if (el) { o.margin = EL[el]; o.el = el; if (el === 'transition') o.alignment = 'right'; }
        if (a.textAlign) o.alignment = large && a.textAlign === 'justify' ? 'left' : a.textAlign;
        if (!script && p.indent && prevText && a.textAlign !== 'center' && a.textAlign !== 'right') o.leadingIndent = 20;
        if (a.lh) o.lineHeight = a.lh * 1.15;
        if (a.after || a.ind) { const [l, t, r] = o.margin || [0, 0, 0]; o.margin = [l + (+a.ind || 0) * 24, t, r, +a.after || 0]; }
        if (a.first) o.leadingIndent = 20;
        prevText = true; target.push(o);
      } else if (n.type === 'heading') {
        target.push({ text: runs(n), bold: true, fontSize: HEAD_PT[a.level] || 15, alignment: a.textAlign || (a.level === 1 ? 'center' : 'left'), margin: [0, 14, 0, 10] }); prevText = false;
      } else if (n.type === 'image') {
        target.push({ image: n.attrs.src, fit: [textW * frac(n.attrs), textH * .8], alignment: 'center', margin: [0, 10, 0, 10] }); prevText = false;
      } else if (n.type === 'table') {
        const rows = (n.content || []).map(row => (row.content || []).map(cell => { const s = []; (cell.content || []).forEach(x => { prevText = false; walk(x, s); }); return { stack: s, ...(cell.type === 'tableHeader' ? { bold: true } : {}) }; }));
        const cols = Math.max(1, ...rows.map(r => r.length));
        rows.forEach(r => { while (r.length < cols) r.push(''); });
        target.push({ table: { widths: Array(cols).fill('*'), body: rows }, margin: [0, 8, 0, 8] }); prevText = false;
      } else if (n.type === 'box') {
        const kind = n.attrs?.kind || 'carta', st = BOXSTYLE[kind], s = [];
        (n.content || []).forEach((x, k) => { prevText = false; walk(x, s); if (kind === 'chat' && s.length) s.at(-1).alignment = k % 2 ? 'right' : 'left'; });
        const line = st.border || st.rules;
        target.push({ table: { widths: ['*'], body: [[{ stack: s }]] }, margin: [st.left ? 24 : 6, 10, 6, 10],
          layout: { hLineWidth: () => line ? .7 : 0, vLineWidth: i => st.border || (st.left && i === 0) ? .7 : 0, hLineColor: () => '#888888', vLineColor: () => '#888888', paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 8, paddingBottom: () => 8 },
          ...(st.italic ? { italics: true } : {}), ...(st.align ? { alignment: st.align } : {}), ...(st.color ? { color: st.color } : {}) });
        prevText = false;
      } else if (n.type === 'horizontalRule') { target.push({ ...ornament([0, 14, 0, 14]), alignment: 'center' }); prevText = false; }
      else if (n.type === 'bulletList' || n.type === 'orderedList') {
        const items = (n.content || []).map(li => { const s = []; prevText = false; (li.content || []).forEach(x => { prevText = false; walk(x, s); }); return { stack: s }; });
        target.push({ [n.type === 'bulletList' ? 'ul' : 'ol']: items, margin: [0, 6, 0, 6] }); prevText = false;
      } else if (n.type === 'blockquote') { const s = []; (n.content || []).forEach(x => { prevText = false; walk(x, s); }); target.push({ stack: s, italics: true, margin: [30, 8, 30, 8] }); prevText = false; }
    };
    (c.doc.content || []).forEach(n => walk(n, out));
    // en PDF las notas van al final de cada capítulo
    const notes = notesOf(c.doc);
    if (notes.length) out.push({ text: 'Notas', bold: true, margin: [0, 24, 0, 6] }, ...notes.map((t, k) => ({ text: `${k + 1}. ${t}`, fontSize: bodySize * .85, margin: [0, 0, 0, 4] })));
    // En guiones, el personaje no se separa de su diálogo entre páginas
    if (script) for (let k = 0; k < out.length; k++) if (out[k].el === 'character') {
      let j = k + 1; while (out[j] && (out[j].el === 'dialogue' || out[j].el === 'parenthetical')) j++;
      const group = out.slice(k, j);
      if (JSON.stringify(group).length < 2500) out.splice(k, j - k, { stack: group, unbreakable: true });
    }
    // las páginas impares son las de la derecha
    if (out.length && ((i > 0 && !script) || (i === 0 && front))) out[0].pageBreak = !script && (opt.odd || c.odd) ? 'beforeOdd' : 'before';
    body.push(...out);
  });
  const def = {
    info: { title: p.title, author: p.author || '' },
    pageSize: { width: pt(size_.w), height: pt(size_.h) }, pageMargins: script && !opt.sheet ? [108, 72, 72, 72] : script ? [margin * 1.3, margin, margin, margin] : Array(4).fill(margin),
    defaultStyle: { font: bodyFont, fontSize: bodySize, lineHeight: large ? Math.max(1.5, opt.spacing || 0) : opt.spacing || (script ? 1 : style.spacing || 1.3) },
    header: n => {
      if (front && n === 1) return null;
      const num = opt.numbers !== 'none' && opt.numbers !== 'bottom' ? String(front ? n - 1 : n) : '';
      // «alternado»: autor en las páginas de la izquierda, título en las de la derecha
      const left = opt.header === 'alt' && n % 2 === 0;
      const title = !opt.header ? '' : left ? p.author || p.title : p.title;
      return num || title ? { columns: opt.header === 'alt' && !left ? [{ text: title, italics: true, alignment: 'right' }, { text: num, alignment: 'right', width: 50 }] : [{ text: title, italics: true }, { text: num, alignment: 'right', width: 50 }], margin: [margin, margin / 2.4, margin, 0], fontSize: 9 } : null;
    },
    footer: n => opt.numbers !== 'bottom' || (front && n === 1) ? null : { text: String(front ? n - 1 : n), alignment: 'center', margin: [0, margin / 3, 0, 0], fontSize: 9 },
    content: body,
  };
  return new Promise((res, rej) => {
    try { pdfMake.createPdf(def, null, fonts, vfs).getBlob(res); } catch (e) { rej(e); }
  });
}

/* ───── Guion: Fountain y Final Draft ───── */
const FDX = { scene: 'Scene Heading', action: 'Action', character: 'Character', parenthetical: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition' };
const scriptLines = chapters => chapters.flatMap(c => (c.doc.content || []).map(n => ({ el: n.attrs?.el || 'action', text: plain(n), content: n.content || [] })));
const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toFountain(p, chapters) {
  let s = `Title: ${p.title}\nAuthor: ${p.author || ''}\n`;
  for (const l of scriptLines(chapters)) {
    if (!l.text.trim()) continue;
    const up = l.text.toLocaleUpperCase('es');
    if (l.el === 'scene') s += `\n${/^(INT|EXT|I\/E)/.test(up) ? '' : '.'}${up}\n`;
    else if (l.el === 'character') s += `\n@${up}\n`;
    else if (l.el === 'parenthetical') s += `${l.text.startsWith('(') ? l.text : `(${l.text})`}\n`;
    else if (l.el === 'dialogue') s += `${l.text}\n`;
    else if (l.el === 'transition') s += `\n> ${up}\n`;
    else s += `\n${l.text}\n`;
  }
  save(fileName(p, 'fountain'), new Blob([s], { type: 'text/plain' }));
}

export function toFdx(p, chapters) {
  const body = scriptLines(chapters).map(l => {
    const t = l.content.filter(x => x.text).map(x => {
      const st = (x.marks || []).map(m => ({ bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikeout' })[m.type]).filter(Boolean).join('+');
      return `<Text${st ? ` Style="${st}"` : ''}>${xml(x.text)}</Text>`;
    }).join('');
    return `<Paragraph Type="${FDX[l.el]}">${t || '<Text></Text>'}</Paragraph>`;
  }).join('\n');
  save(fileName(p, 'fdx'), new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<FinalDraft DocumentType="Script" Template="No" Version="1">\n<Content>\n${body}\n</Content>\n</FinalDraft>\n`], { type: 'application/xml' }));
}

export function toTxt(p, chapters) {
  const s = chapters.map(c => (p.type === 'guion' ? '' : c.title + '\n\n') + blocksText(c.doc).join('\n')).join('\n\n\n');
  save(fileName(p, 'txt'), new Blob([s], { type: 'text/plain' }));
}

export const nameFor = fileName;
export const backup = p => save(fileName(p, 'candil'), new Blob([JSON.stringify({ candil: 1, project: p })], { type: 'application/json' }));

/* ───── EPUB 3 ───── */
const TAG = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' };
export function xhtmlNode(n, script, ctx = {}) {
  if (n.type === 'footnote') {
    const i = ctx.notes.push(n.attrs?.text || '');
    return `<a epub:type="noteref" href="#n${i}" class="ref"><sup>${i}</sup></a>`;
  }
  if (n.type === 'text') return (n.marks || []).reduce((h, m) => {
    const a = m.attrs || {};
    if (m.type === 'textStyle') {
      const css = [hex(a.color) && `color:${a.color}`, hex(a.backgroundColor) && `background-color:${a.backgroundColor}`, parseFloat(a.fontSize) && `font-size:${(parseFloat(a.fontSize) / 12).toFixed(2)}em`,
        a.caps === 'upper' && 'text-transform:uppercase', a.caps === 'small' && 'font-variant:small-caps'].filter(Boolean).join(';');
      const inner = a.vert ? `<${a.vert === 'super' ? 'sup' : 'sub'}>${h}</${a.vert === 'super' ? 'sup' : 'sub'}>` : h;
      return css ? `<span style="${css}">${inner}</span>` : inner;
    }
    return TAG[m.type] ? `<${TAG[m.type]}>${h}</${TAG[m.type]}>` : h;
  }, xml(n.text));
  if (n.type === 'hardBreak') return '<br/>';
  if (n.type === 'horizontalRule') return `<p class="sep">${ctx.ornament || '* * *'}</p>`;
  if (n.type === 'image') {
    const [head, data] = n.attrs.src.split(','), ext = head.includes('png') ? 'png' : 'jpg', name = `img/i${ctx.images.length + 1}.${ext}`;
    ctx.images.push({ name, data, type: ext === 'png' ? 'image/png' : 'image/jpeg' });
    return `<div class="img"><img src="${name}" alt="${xml(n.attrs.alt || '')}" style="width:${frac(n.attrs) * 100}%"/></div>`;
  }
  if (n.type === 'table') return `<table>${(n.content || []).map(r => `<tr>${(r.content || []).map(c => { const t = c.type === 'tableHeader' ? 'th' : 'td'; return `<${t}>${(c.content || []).map(x => xhtmlNode(x, script, ctx)).join('')}</${t}>`; }).join('')}</tr>`).join('')}</table>`;
  if (n.type === 'box') { ctx.first = false; return `<div class="box ${n.attrs?.kind || 'carta'}">${(n.content || []).map(x => xhtmlNode(x, script, ctx)).join('')}</div>`; }
  let cut = null;
  if (n.type === 'paragraph' && ctx.first) { ctx.first = false; cut = splitStart(n.content, ctx.start); }
  const inner = cut ? `<span class="${ctx.start}">${xhtmlNode(cut[0], script, ctx)}</span>` + cut[1].map(c => xhtmlNode(c, script, ctx)).join('') : (n.content || []).map(c => xhtmlNode(c, script, ctx)).join('');
  const a = n.attrs || {};
  const css = [a.textAlign && `text-align:${a.textAlign}`, a.lh && `line-height:${+a.lh * 1.3}`, a.after && `margin-bottom:${+a.after}pt`, a.ind && `margin-left:${a.ind * 2}em`, a.first && 'text-indent:1.4em'].filter(Boolean).join(';');
  const style = css ? ` style="${css}"` : '';
  if (n.type === 'paragraph') return `<p${script ? ` class="${a.el || 'action'}"` : ''}${style}>${inner || '&#160;'}</p>`;
  const tag = { heading: 'h' + Math.min(6, (a.level || 1) + 1), blockquote: 'blockquote', bulletList: 'ul', orderedList: 'ol', listItem: 'li' }[n.type] || 'div';
  return `<${tag}${style}>${inner}</${tag}>`;
}
const page = (lang, title, body) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}"><head><meta charset="UTF-8"/><title>${xml(title || 'Sin título')}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;

export async function toEpub(p, chapters, opt) {
  const script = p.type === 'guion', lang = p.lang || 'es', zip = new JSZip();
  const design = designOf(p), font = script ? 'Courier Prime' : design.font || p.font;
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const faces = [], fontItems = [];
  for (const [w, st] of [[400, 'normal'], [400, 'italic'], [700, 'normal'], [700, 'italic']]) {
    const n = variant(font, w, st);
    if (!fontItems.includes(n)) { fontItems.push(n); zip.file('OEBPS/fonts/' + n, window.FONTDATA[n], { base64: true }); }
    faces.push(`@font-face{font-family:"${font}";font-weight:${w};font-style:${st};src:url(fonts/${n})}`);
  }
  zip.file('OEBPS/style.css', `${faces.join('\n')}
body{font-family:"${font}",serif;line-height:1.5;margin:0 5%}h1{text-align:center;margin:2em 0 1.5em}p{margin:0;${p.indent ? '' : 'margin-bottom:.6em;'}}${p.indent && !script ? 'p+p{text-indent:1.4em}' : ''}
.sep{text-align:center;text-indent:0;margin:1.4em 0}blockquote{font-style:italic;margin:1em 2em}.portada{text-align:center;margin-top:30%}
${design.title === 'bajo' ? 'h1{margin-top:28%}' : alignOf(design) !== 'center' ? `h1,h1+.sep{text-align:${alignOf(design)}}` : ''}.num{text-align:center;text-indent:0;letter-spacing:.2em;font-size:.8em;margin-top:2em}.num+h1{margin-top:.3em}.cab{text-align:center}.cab img{max-width:100%}.inicial{float:left;font-size:3.1em;line-height:.9;padding-right:.08em}.versales{text-transform:uppercase;font-size:.9em;letter-spacing:.04em}aside{font-size:.85em;margin-top:1em}
.img{text-align:center;margin:1em 0}table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border:1px solid #999;padding:.3em .5em;text-align:left}p+p{}
.box{margin:1em .5em;padding:.6em 1em}.box p{text-indent:0}.carta,.correo{border:1px solid #888}.correo{font-family:monospace}.diario{border-left:2px solid #888;font-style:italic}.chat p:nth-child(even){text-align:right}.poema{text-align:center}.epigrafe{text-align:right;font-style:italic}.noticia{border-top:3px double #555;border-bottom:3px double #555}.sueno{font-style:italic;color:#55555f}
.scene,.action,.character,.transition{margin-top:1.2em}.scene{font-weight:bold;text-transform:uppercase}.character{margin-left:40%;text-transform:uppercase}.parenthetical{margin-left:30%}.dialogue{margin:0 15% 0 20%}.transition{text-align:right;text-transform:uppercase}`);
  const items = [], images = [];
  if (opt.coverImage) zip.file('OEBPS/cover.jpg', opt.coverImage.split(',')[1], { base64: true });
  if (opt.titlePage) { items.push({ id: 'portada', title: p.title }); zip.file('OEBPS/portada.xhtml', page(lang, p.title, `<div class="portada"><h1>${xml(p.title || 'Sin título')}</h1><p>${xml(p.author || '')}</p></div>`)); }
  chapters.forEach((c, i) => {
    const id = 'c' + (i + 1);
    items.push({ id, title: c.title || `Parte ${i + 1}`, toc: true });
    const ornament = ORNAMENTS[design.ornament].svg;
    const ctx = { notes: [], images, first: !script, start: c.start || design.start, ornament };
    let top = !script && design.title === 'numero' ? `<p class="num">CAPÍTULO ${i + 1}</p>` : '';
    if (c.banner) top = `<div class="cab">${xhtmlNode({ type: 'image', attrs: { src: c.banner, size: 'f' } }, script, ctx).replace(/^<div class="img">|<\/div>$/g, '')}</div>` + top;
    const body = c.doc.content.map(n => xhtmlNode(n, script, ctx)).join('\n');
    const notes = ctx.notes.map((t, k) => `<aside epub:type="footnote" id="n${k + 1}"><p>${k + 1}. ${xml(t)}</p></aside>`).join('');
    zip.file(`OEBPS/${id}.xhtml`, page(lang, c.title, top + (script ? '' : `<h1>${xml(c.title)}</h1>${ornament ? `<p class="sep">${ornament}</p>` : ''}`) + body + notes));
  });
  for (const i of images) zip.file('OEBPS/' + i.name, i.data, { base64: true });
  const uuid = 'urn:uuid:' + crypto.randomUUID();
  const toc = items.filter(x => x.toc);
  zip.file('OEBPS/nav.xhtml', page(lang, 'Índice', `<nav epub:type="toc"><h1>Índice</h1><ol>${toc.map(x => `<li><a href="${x.id}.xhtml">${xml(x.title)}</a></li>`).join('')}</ol></nav>`));
  zip.file('OEBPS/toc.ncx', `<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${uuid}"/></head><docTitle><text>${xml(p.title || 'Sin título')}</text></docTitle><navMap>${toc.map((x, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${xml(x.title)}</text></navLabel><content src="${x.id}.xhtml"/></navPoint>`).join('')}</navMap></ncx>`);
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${uuid}</dc:identifier><dc:title>${xml(p.title || 'Sin título')}</dc:title><dc:language>${lang}</dc:language><dc:creator>${xml(p.author || 'Anónimo')}</dc:creator><meta property="schema:accessMode">textual</meta>${images.length ? '<meta property="schema:accessMode">visual</meta>' : ''}<meta property="schema:accessModeSufficient">textual</meta><meta property="schema:accessibilityFeature">tableOfContents</meta><meta property="schema:accessibilityHazard">none</meta><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${opt.coverImage ? '<item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>' : ''}${images.map((x, i) => `<item id="img${i}" href="${x.name}" media-type="${x.type}"/>`).join('')}${fontItems.map((n, i) => `<item id="f${i}" href="fonts/${n}" media-type="font/woff"/>`).join('')}${items.map(x => `<item id="${x.id}" href="${x.id}.xhtml" media-type="application/xhtml+xml"${x.toc && !script && design.ornament !== 'nada' ? ' properties="svg"' : ''}/>`).join('')}</manifest><spine toc="ncx">${items.map(x => `<itemref idref="${x.id}"/>`).join('')}</spine></package>`);
  save(fileName(p, 'epub'), await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' }));
}

/* ───── Importar ───── */
const para = (text, el) => ({ type: 'paragraph', ...(el ? { attrs: { el } } : {}), ...(text ? { content: [{ type: 'text', text }] } : {}) });

export function parseFountain(src) {
  const out = []; let inDialogue = false, title = '';
  const lines = src.replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n');
  let i = 0;
  if (/^(title|credit|author|authors|source|draft date|contact):/i.test(lines[0] || '')) {
    for (; i < lines.length && lines[i].trim(); i++) { const m = lines[i].match(/^title:\s*(.+)/i); if (m) title = m[1]; }
  }
  for (; i < lines.length; i++) {
    const t = lines[i].trim(), prevBlank = i === 0 || !lines[i - 1].trim(), nextFull = !!lines[i + 1]?.trim();
    if (!t) { inDialogue = false; continue; }
    if (inDialogue) out.push(para(t, /^\(.*\)$/.test(t) ? 'parenthetical' : 'dialogue'));
    else if (/^(INT|EXT|EST|I\/E)[.\s\/]/i.test(t) || /^\.[^.]/.test(t)) out.push(para(t.replace(/^\./, ''), 'scene'));
    else if (/^>.*<$/.test(t)) out.push(para(t.slice(1, -1).trim(), 'action'));
    else if (t.startsWith('>') || (prevBlank && !nextFull && /(TO:|CORTE A:|FUNDIDO.*)$/.test(t))) out.push(para(t.replace(/^>\s*/, ''), 'transition'));
    else if (prevBlank && nextFull && (t.startsWith('@') || (t === t.toLocaleUpperCase('es') && /\p{L}/u.test(t)))) { out.push(para(t.replace(/^@/, '').replace(/\s*\^$/, ''), 'character')); inDialogue = true; }
    else out.push(para(t.replace(/^!/, ''), 'action'));
  }
  return { title, doc: { type: 'doc', content: out.length ? out : [para('', 'action')] } };
}

export function parseFdx(src) {
  const rev = Object.fromEntries(Object.entries(FDX).map(([k, v]) => [v, k]));
  const x = new DOMParser().parseFromString(src, 'application/xml');
  const content = [...x.querySelectorAll('FinalDraft > Content > Paragraph')].map(n => para([...n.querySelectorAll(':scope > Text')].map(t => t.textContent).join(''), rev[n.getAttribute('Type')] || 'action'));
  return { type: 'doc', content: content.length ? content : [para('', 'action')] };
}

export async function docxToHtml(buf) {
  const r = await mammoth.convertToHtml({ arrayBuffer: buf }, { styleMap: ['u => u', 'strike => s', ...['Quote', 'Intense Quote', 'Cita', 'Cita destacada'].map(n => `p[style-name='${n}'] => blockquote > p:fresh`)], convertImage: mammoth.images.imgElement(i => i.read('base64').then(d => ({ src: `data:${i.contentType};base64,${d}` }))) });
  return r.value;
}
