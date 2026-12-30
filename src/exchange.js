// Entrar y salir: ODT, RTF, Markdown, Scrivener, carpetas en ZIP, web, fuentes y copia cifrada
import JSZip from 'jszip';
import { save, nameFor, plain, xhtmlNode } from './io.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const wrap = (t, f) => (f.b ? '<strong>' : '') + (f.i ? '<em>' : '') + (f.u ? '<u>' : '') + (f.s ? '<s>' : '') + esc(t) + (f.s ? '</s>' : '') + (f.u ? '</u>' : '') + (f.i ? '</em>' : '') + (f.b ? '</strong>' : '');

export function mdToHtml(src) {
  const inline = s => { const kept = []; return esc(s.replace(/\\([\\*_~`#>+\-.<])/g, (_, c) => `\u0001${kept.push(c) - 1}\u0001`)).replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/g, '<u>$1</u>').replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>').replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a, b) => `<strong>${a || b}</strong>`).replace(/(?<![\p{L}\\])\*(?!\s)(.+?)\*|(?<![\p{L}\\])_(?!\s)(.+?)_(?!\p{L})/gu, (_, a, b) => `<em>${a || b}</em>`).replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/\u0001(\d+)\u0001/g, (_, i) => esc(kept[i])); };
  const out = []; let list = '';
  const end = () => { if (list) out.push(`</${list}>`); list = ''; };
  for (const line of src.replace(/\r/g, '').split('\n')) {
    let m;
    if ((m = line.match(/^\s*([-*+]|\d+\.)\s+(.*)/))) {
      const t = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (list !== t) { end(); out.push(`<${t}>`); list = t; }
      out.push(`<li><p>${inline(m[2])}</p></li>`); continue;
    }
    end();
    if (!line.trim()) continue;
    if ((m = line.match(/^(#{1,5})\s+(.*)/))) out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    else if (/^(\*\s*){3,}$|^-{3,}$/.test(line.trim())) out.push('<hr>');
    else if ((m = line.match(/^>\s?(.*)/))) out.push(`<blockquote><p>${inline(m[1])}</p></blockquote>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  end();
  return out.join('');
}

// RTF: se recorren los grupos y se ignoran los que no son texto
export function rtfToHtml(src) {
  const skip = /^(fonttbl|colortbl|stylesheet|info|pict|header|footer|footnote|listtable|listoverridetable|generator|themedata|latentstyles|datastore|xmlnstbl|fldinst)$/;
  const paras = []; let runs = [], f = { b: 0, i: 0, u: 0, s: 0, skip: false, uc: 1 }, pending = 0, bytes = [];
  const stack = [], cp = new TextDecoder('windows-1252');
  const put = t => { if (f.skip) return; const last = runs.at(-1), k = `${f.b}${f.i}${f.u}${f.s}`; if (last && last.k === k) last.t += t; else runs.push({ k, t, f: { ...f } }); };
  const flush = () => { if (bytes.length) { put(cp.decode(new Uint8Array(bytes))); bytes = []; } };
  const par = () => { paras.push(`<p>${runs.map(r => wrap(r.t, r.f)).join('')}</p>`); runs = []; };
  const re = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi;
  for (const [, word, num, hx, sym, brace, text] of src.matchAll(re)) {
    if (hx) { if (pending) pending--; else if (!f.skip) bytes.push(parseInt(hx, 16)); continue; }
    flush();
    if (brace === '{') stack.push({ ...f });
    else if (brace === '}') f = stack.pop() || f;
    else if (sym) { if (sym === '*') f.skip = true; else if ('\\{}'.includes(sym)) put(sym); else if (sym === '~') put('\u00a0'); }
    else if (text) { const t = text.slice(pending); pending = Math.max(0, pending - text.length); if (t) put(t); }
    else if (word) {
      const on = num === '0' ? 0 : 1;
      if (skip.test(word)) f.skip = true;
      else if (word === 'par') { if (!f.skip) par(); }
      else if (word === 'line') put(' ');
      else if (word === 'tab') put('\t');
      else if (word === 'b' || word === 'i') f[word] = on;
      else if (word === 'ul') f.u = on; else if (word === 'ulnone') f.u = 0;
      else if (word === 'strike') f.s = on;
      else if (word === 'plain') f.b = f.i = f.u = f.s = 0;
      else if (word === 'uc') f.uc = +num;
      else if (word === 'u') { put(String.fromCharCode(num < 0 ? +num + 65536 : +num)); pending = f.uc; }
      else if (word === 'emdash') put('—'); else if (word === 'endash') put('–');
      else if (word === 'lquote') put('‘'); else if (word === 'rquote') put('’');
      else if (word === 'ldblquote') put('“'); else if (word === 'rdblquote') put('”');
    }
  }
  flush(); if (runs.length) par();
  return paras.join('');
}

export async function odtToHtml(buf) {
  const zip = await JSZip.loadAsync(buf), xml = await zip.file('content.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml'), styles = {};
  for (const s of doc.getElementsByTagName('style:style')) {
    const t = s.getElementsByTagName('style:text-properties')[0];
    if (t) styles[s.getAttribute('style:name')] = { b: t.getAttribute('fo:font-weight') === 'bold', i: t.getAttribute('fo:font-style') === 'italic', u: ![null, 'none'].includes(t.getAttribute('style:text-underline-style')), s: ![null, 'none'].includes(t.getAttribute('style:text-line-through-style')) };
  }
  const inline = (node, f) => [...node.childNodes].map(n => {
    if (n.nodeType === 3) return wrap(n.nodeValue, f);
    if (n.nodeName === 'text:s') return ' '.repeat(+n.getAttribute('text:c') || 1);
    if (n.nodeName === 'text:tab') return '\t';
    if (n.nodeName === 'text:line-break') return '<br>';
    if (n.nodeName === 'text:note' || n.nodeName === 'office:annotation') return '';
    return inline(n, { ...f, ...styles[n.getAttribute?.('text:style-name')] });
  }).join('');
  const block = n => {
    if (n.nodeName === 'text:h') { const l = Math.min(5, +n.getAttribute('text:outline-level') || 1); return `<h${l}>${inline(n, {})}</h${l}>`; }
    if (n.nodeName === 'text:p') return `<p>${inline(n, styles[n.getAttribute('text:style-name')] || {})}</p>`;
    if (n.nodeName === 'text:list') return `<ul>${[...n.children].map(li => `<li>${[...li.children].map(block).join('')}</li>`).join('')}</ul>`;
    return [...n.children].map(block).join('');
  };
  return [...doc.getElementsByTagName('office:text')[0].children].map(block).join('');
}

const toHtml = async (name, file) => {
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'rtf') return rtfToHtml(await file.async('string'));
  if (ext === 'odt') return odtToHtml(await file.async('arraybuffer'));
  const text = await file.async('string');
  return ext === 'md' ? mdToHtml(text) : text.split(/\r?\n/).map(l => `<p>${esc(l)}</p>`).join('');
};

// Un ZIP puede ser un proyecto de Scrivener o una carpeta de capítulos
export async function zipToChapters(buf) {
  const zip = await JSZip.loadAsync(buf), names = Object.keys(zip.files).filter(n => !zip.files[n].dir && !n.includes('__MACOSX'));
  const scrivx = names.find(n => n.toLowerCase().endsWith('.scrivx'));
  if (scrivx) {
    const x = new DOMParser().parseFromString(await zip.file(scrivx).async('string'), 'application/xml'), base = scrivx.slice(0, scrivx.lastIndexOf('/') + 1), out = [];
    const walk = async item => {
      const id = item.getAttribute('UUID') || item.getAttribute('ID'), title = item.querySelector(':scope > Title')?.textContent || 'Sin título';
      const file = zip.file(`${base}Files/Data/${id}/content.rtf`) || zip.file(`${base}Files/Docs/${id}.rtf`);
      if (file) out.push({ title, html: rtfToHtml(await file.async('string')) });
      for (const c of item.querySelectorAll(':scope > Children > BinderItem')) await walk(c);
    };
    const root = x.querySelector('BinderItem[Type="DraftFolder"]');
    for (const c of root?.querySelectorAll(':scope > Children > BinderItem') || []) await walk(c);
    return out;
  }
  const files = names.filter(n => /\.(md|txt|rtf|odt)$/i.test(n)).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  return Promise.all(files.map(async n => ({ title: n.split('/').pop().replace(/\.[^.]+$/, ''), html: await toHtml(n, zip.file(n)) })));
}

/* ── Salida ── */
// los signos del texto se protegen para que no se conviertan en formato al volver a importar
const mdEscape = t => t.replace(/[\\*_~`]|<(?=\/?u>)/g, '\\$&');
const mdText = n => {
  if (n.type === 'hardBreak') return '  \n';
  if (n.type === 'footnote') return ` (${mdEscape(n.attrs?.text || '')})`;
  const [, before, inner, after] = (n.text || '').match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!inner) return n.text || '';
  return before + (n.marks || []).reduce((t, m) => m.type === 'bold' ? `**${t}**` : m.type === 'italic' ? `*${t}*` : m.type === 'strike' ? `~~${t}~~` : m.type === 'underline' ? `<u>${t}</u>` : t, mdEscape(inner)) + after;
};
// un párrafo que empieza como lista, título o cita no debe leerse como tal
const mdLine = s => s.replace(/^(\s*)([#>+-])/, '$1\\$2').replace(/^(\s*\d+)\./, '$1\\.');
export function toMd(node, images) {
  const kids = () => (node.content || []).map(c => toMd(c, images));
  const line = () => (node.content || []).map(mdText).join('');
  if (node.type === 'paragraph') return mdLine(line());
  if (node.type === 'heading') return '#'.repeat(Math.min(6, (node.attrs?.level || 1) + 1)) + ' ' + line();
  if (node.type === 'horizontalRule') return '* * *';
  if (node.type === 'blockquote') return kids().join('\n\n').replace(/^/gm, '> ');
  if (node.type === 'bulletList') return kids().map(t => '- ' + t).join('\n');
  if (node.type === 'orderedList') return kids().map((t, i) => `${i + 1}. ${t}`).join('\n');
  if (node.type === 'image') { const name = `imagenes/${images.length + 1}.jpg`; images.push({ name, data: node.attrs.src.split(',')[1] }); return `![${node.attrs.alt || ''}](${name})`; }
  if (node.type === 'table') return (node.content || []).map((r, i) => { const cells = (r.content || []).map(c => (c.content || []).map(x => toMd(x, images)).join(' ')); return `| ${cells.join(' | ')} |` + (i ? '' : `\n|${cells.map(() => ' --- ').join('|')}|`); }).join('\n');
  return kids().join('\n\n');
}
const book = (p, chapters, images) => `# ${p.title}\n\n${p.author ? p.author + '\n\n' : ''}` + chapters.map(c => `## ${c.title}\n\n${toMd(c.doc, images)}`).join('\n\n');
const blob = (text, type) => new Blob([text], { type });

export const saveMd = (p, chapters) => save(nameFor(p, 'md'), blob(book(p, chapters, []), 'text/markdown'));
export function saveHtml(p, chapters) {
  const body = chapters.map(c => {
    const ctx = { notes: [], images: [], first: false, start: 'nada', ornament: '* * *' };
    let h = (c.doc.content || []).map(n => xhtmlNode(n, p.type === 'guion', ctx)).join('\n');
    for (const i of ctx.images) h = h.replace(`src="${i.name}"`, `src="data:${i.type};base64,${i.data}"`);
    return `<section><h2>${esc(c.title)}</h2>${h}${ctx.notes.map((t, k) => `<aside id="n${k + 1}">${k + 1}. ${esc(t)}</aside>`).join('')}</section>`;
  }).join('\n');
  save(nameFor(p, 'html'), blob(`<!doctype html><html lang="${p.lang || 'es'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.title)}</title><style>body{max-width:40em;margin:2em auto;padding:0 1em;font:18px/1.6 Georgia,serif;background:#fffdf8;color:#26201a}h1,h2{text-align:center}img{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:.3em}.box{border:1px solid #bbb;padding:.5em 1em;margin:1em 0}aside{font-size:.85em}</style></head><body><h1>${esc(p.title)}</h1><p style="text-align:center">${esc(p.author)}</p>${body}</body></html>`, 'text/html'));
}
export async function saveFolder(p, chapters) {
  const zip = new JSZip(), images = [];
  chapters.forEach((c, i) => zip.file(`capitulos/${String(i + 1).padStart(2, '0')} ${c.title.replace(/[\\/:*?"<>|]/g, ' ')}.md`, `# ${c.title}\n\n${toMd(c.doc, images).replaceAll('](imagenes/', '](../imagenes/')}`));
  for (const i of images) zip.file(i.name, i.data, { base64: true });
  const world = [...(p.cards || []).map(k => `## ${k.name} (${k.tpl || k.kind})\n\n${Object.entries(k.fields || {}).filter(([, v]) => v).map(([l, v]) => `**${l}:** ${v}\n\n`).join('')}${k.text || ''}`), ...(p.events || []).map(e => `- ${e.when}: ${e.what}`), ...(p.sources || []).map(s => `- ${[s.author, s.title, s.year, s.url].filter(Boolean).join('. ')}`)];
  zip.file('mundo.md', `# Mundo de ${p.title}\n\n${world.join('\n\n')}`);
  zip.file('proyecto.candil', JSON.stringify({ candil: 1, project: p }));
  save(nameFor(p, 'zip'), await zip.generateAsync({ type: 'blob' }));
}

/* ── Copia cifrada (AES-256, la contraseña no se guarda en ningún sitio) ── */
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const key = async (pass, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
export async function encrypt(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), new TextEncoder().encode(text));
  return JSON.stringify({ candilEnc: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) });
}
export const decrypt = async (o, pass) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(o.iv) }, await key(pass, un64(o.salt)), un64(o.data)));
export const saveEncrypted = async (p, pass) => save(nameFor(p, 'candil'), blob(await encrypt(JSON.stringify({ candil: 1, project: p }), pass), 'application/json'));

/* ── Fuentes: BibTeX, RIS y CSL-JSON ── */
const src = o => ({ id: Math.random().toString(36).slice(2, 10), title: '', author: '', year: '', url: '', note: '', ...o });
export function parseSources(text) {
  const t = text.trim();
  if (t[0] === '[' || t[0] === '{') return [].concat(JSON.parse(t)).map(x => src({ title: x.title || '', author: (x.author || []).map(a => a.literal || [a.given, a.family].filter(Boolean).join(' ')).join('; '), year: String(x.issued?.['date-parts']?.[0]?.[0] || ''), url: x.URL || '' }));
  if (t.startsWith('@')) return t.split(/^@/m).filter(Boolean).map(e => {
    const f = name => e.match(new RegExp(`\\b${name}\\s*=\\s*(?:\\{((?:[^{}]|\\{[^{}]*\\})*)\\}|"([^"]*)"|(\\d+))`, 'i'))?.slice(1).find(Boolean)?.replace(/[{}]/g, '') || '';
    return src({ title: f('title'), author: f('author').replace(/ and /g, '; '), year: f('year'), url: f('url') });
  }).filter(s => s.title || s.author);
  return t.split(/^ER\s+-.*$/m).map(e => {
    const all = tag => [...e.matchAll(new RegExp(`^(?:${tag})\\s+- (.*)$`, 'gm'))].map(m => m[1].trim());
    return src({ title: all('TI|T1')[0] || '', author: all('AU|A1').join('; '), year: (all('PY|Y1')[0] || '').slice(0, 4), url: all('UR')[0] || '' });
  }).filter(s => s.title || s.author);
}
export function saveSources(p, format) {
  const list = p.sources || [], authors = s => String(s.author || '').split(';').map(a => a.trim()).filter(Boolean);
  const text = format === 'bib' ? list.map((s, i) => `@misc{fuente${i + 1},\n  title = {${s.title}},\n  author = {${authors(s).join(' and ')}},\n  year = {${s.year}},\n  url = {${s.url}}\n}`).join('\n\n')
    : format === 'ris' ? list.map(s => ['TY  - GEN', `TI  - ${s.title}`, ...authors(s).map(a => `AU  - ${a}`), `PY  - ${s.year}`, `UR  - ${s.url}`, 'ER  - '].join('\n')).join('\n\n')
    : JSON.stringify(list.map(s => ({ id: s.id, type: 'document', title: s.title, author: authors(s).map(literal => ({ literal })), issued: s.year ? { 'date-parts': [[+s.year || s.year]] } : undefined, URL: s.url })), null, 1);
  save(nameFor(p, format).replace(`.${format}`, ` fuentes.${format}`), blob(text, 'text/plain'));
}
export const blockLines = doc => (doc.content || []).map(plain).filter(s => s.trim());
