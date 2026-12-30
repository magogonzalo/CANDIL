// Carpeta para publicar en una web https (GitHub Pages): se instala y funciona sin conexión
import fs from 'node:fs';
const out = 'dist/web';
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const html = fs.readFileSync('dist/Candil.html', 'utf8');
const version = (await import('node:crypto')).createHash('sha1').update(html).digest('hex').slice(0, 10);
const extra = '<link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon.png"><meta name="theme-color" content="#7c2430">';
const register = "<script>if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js')</scr" + "ipt>";
const head = html.indexOf('</head>'), end = html.lastIndexOf('</body>');
fs.writeFileSync(out + '/index.html', html.slice(0, head) + extra + html.slice(head, end) + register + html.slice(end));
fs.copyFileSync('android/res/drawable-xxxhdpi/icon.png', out + '/icon.png');
const png = fs.readFileSync(out + '/icon.png'), size = png.readUInt32BE(16) + 'x' + png.readUInt32BE(20);
fs.writeFileSync(out + '/manifest.json', JSON.stringify({ name: 'Candil', short_name: 'Candil', lang: 'es', start_url: './', display: 'standalone', background_color: '#191410', theme_color: '#7c2430', icons: [{ src: 'icon.png', sizes: size, type: 'image/png' }] }));
fs.writeFileSync(out + '/sw.js', `const C='candil-${version}',F=['./','index.html','manifest.json','icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('candil-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
`);
