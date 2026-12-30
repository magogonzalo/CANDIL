import json, pathlib, re, subprocess, sys, threading, functools, http.server, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
import notour

root = pathlib.Path(__file__).parent
out = root / 'build' / 'test'; out.mkdir(parents=True, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root / 'dist'))
H.log_message = lambda *a: None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 47999), functools.partial(Q, directory=str(root / 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:47999/Candil.html'
errors = []

# Drive simulado
files, clock = {}, [0]
def stamp():
    clock[0] += 1; return f'2026-01-01T00:00:{clock[0]:05d}Z'
def drive(route):
    r = route.request; u = urlparse(r.url); q = parse_qs(u.query); fid = u.path.split('/files/')[-1] if '/files/' in u.path else None
    def reply(x): route.fulfill(status=200, body=x if isinstance(x, str) else json.dumps(x), content_type='application/json', headers={'Access-Control-Allow-Origin': '*'})
    if r.method == 'GET' and q.get('alt') == ['media']: return reply(files[fid]['content'])
    if r.method == 'GET':
        query = q['q'][0]
        if 'folder' in query: return reply({'files': [{'id': k} for k, f in files.items() if f.get('folder')]})
        return reply({'files': [{'id': k, 'modifiedTime': f['modifiedTime'], 'trashed': f['trashed'], 'appProperties': f['appProperties']} for k, f in files.items() if not f.get('folder')]})
    body = r.post_data
    if '/upload/' in u.path:
        b = r.headers['content-type'].split('boundary=')[1]
        parts = [p.split('\r\n\r\n', 1)[1].rstrip('\r\n') for p in body.split('--' + b)[1:-1]]
        meta, content = json.loads(parts[0]), parts[1]
        fid = fid or f'f{len(files)}'
        files[fid] = {**files.get(fid, {}), **meta, 'content': content, 'modifiedTime': stamp()}
        return reply({'id': fid, 'modifiedTime': files[fid]['modifiedTime']})
    meta = json.loads(body)
    if r.method == 'PATCH': files[fid].update(meta, modifiedTime=stamp()); return reply({})
    fid = f'f{len(files)}'; files[fid] = {**meta, 'folder': True, 'trashed': False}; return reply({'id': fid})
FAKE = "window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:()=>c.callback({access_token:'t',expires_in:3600})})}}};"

def shelf(pg, title=None):
    pg.click('#app header [data-act=library]'); pg.wait_for_selector('#library', state='visible')
    return pg.locator('#library [data-lib]').evaluate_all("e=>e.map(x=>x.getAttribute('aria-label'))")

def device(b, mobile=False):
    c = b.new_context(viewport={'width': 390, 'height': 780} if mobile else {'width': 1280, 'height': 800}, accept_downloads=True, is_mobile=mobile, has_touch=mobile)
    c.add_init_script(FAKE); c.route('https://www.googleapis.com/**', drive)
    pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('.ProseMirror')
    return pg

def export(pg, kind):
    pg.click('header [data-act=export]')
    with pg.expect_download(timeout=60000) as d: pg.click(f'#dlg [data-f={kind}]')
    path = out / d.value.suggested_filename; d.value.save_as(path); return path
mode = lambda pg, m: (pg.click(f'[data-mode-btn={m}]:visible'), pg.wait_for_timeout(900))
def sync(pg):
    pg.evaluate("document.querySelector('#cloud').textContent=''"); pg.click('#cloud'); pg.wait_for_function("document.querySelector('#cloud').textContent.includes('al día')"); pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--font-render-hinting=none'])
    pg = device(b)
    pg.wait_for_timeout(600); pg.screenshot(path=out / '1-tapa.png')
    pg.click('[data-act=closelib]'); pg.click('.ProseMirror'); pg.keyboard.type('Inicio.'); pg.keyboard.press('Enter'); shelf(pg)
    pg.click('#library [data-lib]'); pg.wait_for_timeout(300)
    pg.click('#cover .front'); pg.wait_for_timeout(1100); pg.screenshot(path=out / '2-abriendo.png'); pg.wait_for_timeout(1200)
    print('modo tras abrir', pg.get_attribute('body', 'data-mode'))
    text = 'Alguien había entrado otra vez en mi apartamento. Al menos esta vez dejó la luz encendida y una nota sobre la mesa. '
    for i in range(9): pg.keyboard.insert_text(text * 2); pg.keyboard.press('Enter')
    pg.wait_for_timeout(1500); pg.screenshot(path=out / '3-libro.png'); print(pg.inner_text('#pageinfo'))
    pg.click('#prev'); pg.wait_for_timeout(800); print('folio', pg.get_attribute('#paper', 'data-l'))
    for size in ['BOLSILLO', 'LEGAL', 'A5']:
        mode(pg, 'word'); pg.select_option('#page', size); mode(pg, 'book'); print(size, pg.inner_text('#pageinfo'))
    mode(pg, 'manu'); pg.keyboard.press('Control+End'); pg.keyboard.press('Enter'); pg.keyboard.type('Para Theo: si encuentras esta nota', delay=10); pg.wait_for_timeout(900)
    pg.screenshot(path=out / '4-manuscrito.png')
    mode(pg, 'focus'); pg.screenshot(path=out / '5-concentracion.png')
    pg.click('#quick [data-act=exit]'); pg.wait_for_timeout(700)
    pg.keyboard.press('Control+End'); pg.keyboard.press('Enter')
    pg.keyboard.type('Tenés que mirá esto , es una una prueva. ¿Ponele que sabés? Sí!  Decís'); pg.wait_for_timeout(5000)
    marks = pg.eval_on_selector_all('.iss', 'e=>e.map(x=>x.className.replace("iss ","")+":"+x.textContent)'); print('avisos', marks)
    pg.select_option('#papercolor', 'calido')
    pg.locator('.iss.spell', has_text='prueva').click(); pg.wait_for_selector('#suggest [data-fix]', timeout=20000); pg.screenshot(path=out / '6-corrector.png')
    print('sugerencias', pg.locator('#suggest [data-fix]').all_inner_texts()[:4])
    pg.click('#suggest [data-fix="prueba"]'); print('corregido', 'prueba' in pg.inner_text('.ProseMirror'))
    pg.click('#tools [data-act=dark]'); pg.screenshot(path=out / '7-oscuro.png'); pg.click('#tools [data-act=dark]')
    epub = export(pg, 'epub'); pdf = export(pg, 'pdf'); export(pg, 'docx')
    for font in ['Old Standard TT', 'Dancing Script', 'Special Elite', 'Cardo']:
        pg.select_option('#font', font); export(pg, 'pdf')
    print('fuente', pg.evaluate("document.fonts.check('16px \"Old Standard TT\"')"))
    pg.select_option('#font', 'EB Garamond')

    # sincronización entre dos equipos
    pg.click('#tools [data-act=panel]'); pg.click('[data-tab=ajustes]'); pg.fill('[data-s=gWeb]', 'prueba.apps.googleusercontent.com')
    sync(pg); print('en Drive', [f['name'] for f in files.values() if not f.get('folder')])
    other = device(b); other.click('[data-act=closelib]')
    other.evaluate("1"); other.click('#cloud'); other.wait_for_timeout(500)
    other.fill('#side [data-s=gWeb]', 'prueba.apps.googleusercontent.com') if other.is_visible('#side [data-s=gWeb]') else None
    sync(other)
    print('equipo 2 ve', shelf(other))
    other.locator('#library [data-lib]').last.click(); other.wait_for_selector('#cover', state='visible'); other.click('#cover .skip')
    other.click('.ProseMirror'); other.keyboard.press('Control+Home'); other.keyboard.type('DESDE EL EQUIPO 2. '); sync(other)
    pg.click('.ProseMirror'); sync(pg); print('equipo 1 recibe', 'DESDE EL EQUIPO 2' in pg.inner_text('.ProseMirror'))
    pg.click('.ProseMirror'); pg.keyboard.press('Control+Home'); pg.keyboard.type('CAMBIO UNO. '); other.click('.ProseMirror'); other.keyboard.press('Control+End'); other.keyboard.type(' CAMBIO DOS.')
    sync(pg); sync(other)
    print('tras conflicto', shelf(other)); other.click('[data-act=closelib]')
    both = ''.join(f.get('content', '') for f in files.values()); print('nada perdido', 'CAMBIO UNO' in both and 'CAMBIO DOS' in both)

    # guion y móvil
    m = device(b, mobile=True); m.wait_for_timeout(400); m.screenshot(path=out / '8-movil-tapa.png'); m.click('#library [data-blank=libro] >> nth=0'); m.click('#cover .front'); m.wait_for_timeout(2300)
    m.keyboard.type('Escribiendo desde el teléfono, en un libro de verdad.'); m.wait_for_timeout(600); m.screenshot(path=out / '9-movil-libro.png')
    mode(m, 'manu'); m.screenshot(path=out / '10-movil-manu.png')
    m.click('#fbar [data-act=keyboard]'); m.wait_for_timeout(300); print('inputmode', m.get_attribute('.ProseMirror', 'inputmode'))
    print('ancho móvil', m.evaluate('document.documentElement.scrollWidth'))
    mode(m, 'word'); m.screenshot(path=out / '11-movil-word.png')
    shelf(pg); pg.click('#library [data-blank=guion]'); pg.click('#cover .front'); pg.wait_for_timeout(2300)
    pg.keyboard.type('int. teatro - noche'); pg.keyboard.press('Enter'); pg.keyboard.type('Se abre el telón.'); pg.keyboard.press('Enter'); pg.keyboard.press('Tab'); pg.keyboard.type('Mago'); pg.keyboard.press('Enter'); pg.keyboard.type('Buenas noches.'); pg.wait_for_timeout(600)
    pg.screenshot(path=out / '12-guion-libro.png'); mode(pg, 'word'); export(pg, 'fdx')
    b.close()
srv.shutdown()
print('ERRORES:', errors or 'ninguno')
