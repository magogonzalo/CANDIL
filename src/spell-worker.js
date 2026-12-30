// Corrector ortográfico (Hunspell) en un hilo aparte para no frenar la escritura
import Module from '../node_modules/hunspell-wasm/wasm/hunspell.js';
import { Hunspell } from '../node_modules/hunspell-wasm/dist/Hunspell.js';

const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const dicts = {};
let wasm;

async function load(lang, data) {
  if (dicts[lang]) return dicts[lang];
  wasm ||= await Module({ wasmBinary: bytes(data.wasm), locateFile: f => f });
  return dicts[lang] = new Hunspell(wasm, new TextDecoder().decode(bytes(data.aff)), new TextDecoder().decode(bytes(data.dic)));
}

// Voseo rioplatense: tenés, mirá, decís, ponele
function voseo(h, w) {
  const base = s => s.replace(/á/, 'a').replace(/é/, 'e').replace(/í/, 'i');
  let m = w.match(/^(.+)([áéí])s?$/);
  if (m) return h.testSpelling(m[1] + base(m[2]) + 'r');
  m = w.match(/^(.+[aeiáéí])(me|te|se|le|lo|la|nos|les|los|las|melo|mela|selo|sela)$/);
  return !!m && h.testSpelling(base(m[1]) + 'r');
}

onmessage = async ({ data: m }) => {
  try {
    const h = await load(m.lang, m.data);
    if (m.type === 'check') postMessage({ id: m.id, bad: m.words.filter(w => !h.testSpelling(w) && !(m.lang === 'es' && m.voseo && voseo(h, w.toLowerCase()))) });
    else postMessage({ id: m.id, list: h.getSpellingSuggestions(m.word).slice(0, 6) });
  } catch (e) { postMessage({ id: m.id, error: String(e) }); }
};
