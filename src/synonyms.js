// Sinónimos sin conexión (tesauro libre de LibreOffice, LGPL)
let index = null;
const flat = s => s.toLocaleLowerCase('es').normalize('NFC');

async function load() {
  if (index) return index;
  const bytes = Uint8Array.from(atob(window.THES), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const lines = new TextDecoder('iso-8859-1').decode(await new Response(stream).arrayBuffer()).split(/\r?\n/);
  index = new Map();
  for (let i = 1; i < lines.length; i++) {
    const [word, n] = lines[i].split('|');
    if (!word || !+n) continue;
    index.set(flat(word), lines.slice(i + 1, i + 1 + +n).map(l => l.split('|').slice(1).filter(Boolean)));
    i += +n;
  }
  return index;
}

// si buscamos por el masculino o el singular, devolvemos con el género y número de la palabra original
function agree(x, word, base) {
  if (word === base || x.includes(' ')) return x;
  let out = x;
  if (/as?$/.test(word) && base.endsWith('o')) out = out.replace(/o$/, 'a').replace(/(d)or$/, '$1ora');
  if (word.endsWith('s') && !base.endsWith('s')) out += /[aeiouáéó]$/.test(out) ? 's' : out.endsWith('s') ? '' : out.endsWith('z') ? '' : 'es';
  return out;
}

// la palabra tal cual, y si no, en singular o en masculino
export async function synonyms(word) {
  const map = await load(), w = flat(word);
  const tries = [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ces$/, 'z'), w.replace(/a$/, 'o'), w.replace(/as$/, 'o'), w.replace(/os$/, 'o')];
  for (const t of tries) if (map.has(t)) {
    const groups = map.get(t).map(g => [...new Set(g.filter(x => flat(x) !== t))]).filter(g => g.length);
    if (groups.length) return { base: t, groups: groups.map(g => [...new Set(g.map(x => agree(x, w, t)))]) };
  }
  return { base: w, groups: [] };
}
export const sameCase = (from, to) => from === from.toLocaleUpperCase('es') && from.length > 1 ? to.toLocaleUpperCase('es') : from[0] !== from[0].toLocaleLowerCase('es') ? to[0].toLocaleUpperCase('es') + to.slice(1) : to;
