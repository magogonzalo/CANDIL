// Genera un único HTML autónomo: dist/Candil.html
import * as esbuild from 'esbuild';
import fs from 'node:fs';

const { FONTS, slug } = await import('./src/fonts.js');
const data = {}, faces = [];
for (const name of [...FONTS, 'Marcellus', 'Figtree']) for (const w of [400, 700]) for (const s of ['normal', 'italic']) {
  const k = slug(name), file = `node_modules/@fontsource/${k}/files/${k}-latin-${w}-${s}.woff`;
  if (!fs.existsSync(file)) continue;  // no todas las fuentes traen negrita o itálica
  data[`${k}-${w}-${s}.woff`] = fs.readFileSync(file).toString('base64');
  faces.push([name, w, s, `${k}-${w}-${s}.woff`]);
}
// las fuentes se declaran en CSS para que solo se decodifiquen al usarse
const boot = `window.FONTDATA=${JSON.stringify(data)};
{const s=document.createElement('style');s.textContent=${JSON.stringify(faces)}.map(([f,w,t,n])=>'@font-face{font-family:"'+f+'";font-weight:'+w+';font-style:'+t+';src:url(data:font/woff;base64,'+FONTDATA[n]+')}').join('');document.head.append(s)}`;

// corrector ortográfico: motor Hunspell y diccionarios dentro del archivo
const b64 = f => fs.readFileSync(f).toString('base64');
const worker = await esbuild.build({ entryPoints: ['src/spell-worker.js'], bundle: true, minify: true, write: false, format: 'iife', platform: 'browser', target: 'es2020', external: ['fs', 'path', 'module', 'url', 'crypto'], define: { 'import.meta.url': '"file:///"' }, logLevel: 'error' });
const dict = l => ({ aff: b64(`node_modules/dictionary-${l}/index.aff`), dic: b64(`node_modules/dictionary-${l}/index.dic`) });
const spell = `window.SPELL=${JSON.stringify({ worker: worker.outputFiles[0].text, wasm: b64('node_modules/hunspell-wasm/wasm/hunspell.wasm'), es: dict('es'), en: dict('en') })};`;
const google = fs.existsSync('google.json') ? `window.GOOGLE=${fs.readFileSync('google.json', 'utf8')};` : '';
const r = await esbuild.build({ entryPoints: ['src/app.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', define: { global: 'window' } });
const thes = `window.THES="${b64('vendor/th_es.dat.gz')}";`;
const js = (boot + spell + thes + google + r.outputFiles[0].text).replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8')
  .replace('/*CSS*/', () => fs.readFileSync('src/style.css', 'utf8'))
  .replace('/*JS*/', () => js)
  .replace('</title>', () => `</title>\n<link rel="icon" href="data:image/png;base64,${fs.readFileSync('build/icon-64.png').toString('base64')}">`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/Candil.html', html);
console.log((html.length / 1e6).toFixed(2), 'MB');
