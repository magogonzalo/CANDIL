# Integridad: un fallo de lectura o una transacción abortada no pueden destruir ni ocultar nada
import pathlib
from playwright.sync_api import sync_playwright
import notour
url = pathlib.Path('dist/Candil.html').resolve().as_uri(); errors = []
READ = """() => new Promise(res => { const q = indexedDB.open('candil', 1); q.onsuccess = () => { const s = q.result.transaction('kv').objectStore('kv'); const a = s.getAll(IDBKeyRange.bound('p:', 'p:\\uffff')), b = s.get('state.prev'); s.transaction.oncomplete = () => res({ titles: a.result.map(p => p.title), prev: (b.result?.projects || []).map(p => p.title) }); }; })"""
def check(name, ok, extra=''):
    print(('ok   ' if ok else 'FALLA ') + name, extra); ok or errors.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}); pg = c.new_page()
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover [data-act=custom]'); pg.fill('#dlg [data-t=title]', 'Manuscrito valioso'); pg.click('#dlg [data-ok]'); pg.click('#cover .skip'); pg.wait_for_timeout(500); pg.click('.ProseMirror'); pg.keyboard.type('Años de trabajo.'); pg.wait_for_timeout(1200)
    before = pg.evaluate(READ)['titles']
    # 1. la primera lectura falla (almacenamiento ocupado, disco con error…)
    pg.add_init_script("""if (sessionStorage.getItem('rompe')) { const get = IDBObjectStore.prototype.get; IDBObjectStore.prototype.get = function (k) { if (k === 'meta') throw new DOMException('fallo simulado', 'UnknownError'); return get.call(this, k); }; }""")
    pg.evaluate("sessionStorage.setItem('rompe', '1')"); pg.reload(); pg.wait_for_timeout(5000)
    body = pg.inner_text('body')
    pg.evaluate("dispatchEvent(new Event('pagehide'))"); pg.wait_for_timeout(800)
    pg.evaluate("sessionStorage.removeItem('rompe')"); pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(1500)
    after = pg.evaluate(READ)
    check('el fallo de lectura no borra los textos', 'Manuscrito valioso' in after['titles'], after['titles'])
    check('el fallo se avisa', 'No pude leer' in body)
    check('hay copia de la versión anterior', 'Manuscrito valioso' in after['prev'], after['prev'])
    # 3. migración reversible y un texto dañado no arrastra a los demás
    pg.evaluate("""() => new Promise(res => { const q = indexedDB.open('candil', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      const a = s.getAll(IDBKeyRange.bound('p:', 'p:\\uffff')); a.onsuccess = () => { s.put({ projects: a.result, current: a.result[0].id, log: {}, settings: {} }, 'state'); s.delete(IDBKeyRange.bound('p:', 'p:\\uffff')); s.delete('meta'); }; t.oncomplete = () => res(); }; })""")
    pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(1500)
    pg.evaluate("dispatchEvent(new Event('pagehide'))"); pg.wait_for_timeout(800)
    keys = pg.evaluate("() => new Promise(res => { const q = indexedDB.open('candil', 1); q.onsuccess = () => { const a = q.result.transaction('kv').objectStore('kv').getAllKeys(); a.onsuccess = () => res(a.result); }; })")
    check('migra a un registro por texto y conserva el antiguo', 'meta' in keys and 'state' in keys and any(k.startswith('p:') for k in keys), keys)
    check('tras migrar siguen los textos', 'Manuscrito valioso' in pg.evaluate(READ)['titles'])
    pg.evaluate("""() => new Promise(res => { const q = indexedDB.open('candil', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      const m = s.get('meta'); m.onsuccess = () => { s.put({ ...m.result, order: [...m.result.order, 'roto'] }, 'meta'); s.put({ id: 'roto', title: 'Dañado' }, 'p:roto'); }; t.oncomplete = () => res(); }; })""")
    pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(2000)
    pg.evaluate("dispatchEvent(new Event('pagehide'))"); pg.wait_for_timeout(800)
    t2 = pg.evaluate(READ)['titles']
    check('un texto dañado no oculta a los demás ni se borra', 'Manuscrito valioso' in t2 and 'Dañado' in t2 and 'No pude leer' not in pg.inner_text('body'), t2)
    # 2. transacción abortada sin error de petición (así se comporta el disco lleno al confirmar)
    pg.click('#library [data-act=closelib]'); pg.wait_for_timeout(500)
    if pg.locator('#cover').is_visible(): pg.click('#cover .skip')
    pg.evaluate("() => { const t = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (...a) { const x = t.apply(this, a); if (a[1] === 'readwrite') queueMicrotask(() => x.abort()); return x; }; }")
    pg.click('.ProseMirror'); pg.keyboard.type(' Más.'); pg.wait_for_timeout(2000)
    check('el guardado abortado se avisa', 'No se pudo' in pg.inner_text('#saved'), repr(pg.inner_text('#saved')))
    b.close()
print('ERRORES:', errors or 'ninguno')
