# Etapa 8: ordenador y web. Todas las pantallas, pasar un proyecto entre equipos y escaletas en Drive
import json, pathlib, subprocess, time, shutil, threading, functools, http.server, os
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; errors = []
# el mismo programa que va en Windows y Mac, compilado para este equipo
shutil.copy(root / 'dist/Candil.html', root / 'desktop/Candil.html')
subprocess.run(['go', 'build', '-o', str(out / 'candil-pc'), '.'], cwd=root / 'desktop', check=True, env={**os.environ, 'CGO_ENABLED': '0'})
os.remove(root / 'desktop/Candil.html')
server = subprocess.Popen([str(out / 'candil-pc')], env={**os.environ, 'HOME': str(out), 'LOCALAPPDATA': str(out)}, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL); time.sleep(1)
url = 'http://127.0.0.1:47821/'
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

def device(b, mobile=False):
    c = b.new_context(viewport={'width': 390, 'height': 780} if mobile else {'width': 1280, 'height': 800}, accept_downloads=True, is_mobile=mobile, has_touch=mobile)
    c.add_init_script(FAKE); c.route('https://www.googleapis.com/**', drive)
    pg = c.new_page(); pg.set_default_timeout(15000)
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:300])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    return pg
def menu(pg, a): pg.click('#app [data-act=menu]'); pg.click(f'#menu section [data-act={a}]'); pg.wait_for_timeout(350)
def sync(pg):
    pg.evaluate("document.querySelector('#cloud').textContent=''"); pg.click('#cloud'); pg.wait_for_function("document.querySelector('#cloud').textContent.includes('al día')"); pg.wait_for_timeout(300)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = device(b)
        pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600); pg.click('.ProseMirror'); pg.keyboard.type('Escrito en el ordenador.'); pg.wait_for_timeout(500)
        pages = 'insert goals stats calendar launch board drafts world timeline maps sources series moodboard alphabets health continuity rename writing rhymes bookindex insights design print export audio look show studio'.split()
        shots = []
        for a in pages:
            menu(pg, a); pg.screenshot(path=out / f'd-{a}.png'); shots.append(a)
            for sel in ['#pro [data-close]', '#show [data-x=close]', '#board [data-close]', '#studio [data-close]', '#press [data-close]']:
                if pg.locator(sel).count() and pg.locator(sel).first.is_visible(): pg.locator(sel).first.click(); break
            else: pg.keyboard.press('Escape')
            pg.wait_for_timeout(150)
        print('pantallas:', len(shots))
        print('ancho:', pg.evaluate('document.documentElement.scrollWidth'))
        for k in ['Control+k', 'Control+e']:
            pg.click('.ProseMirror'); pg.keyboard.press(k); pg.wait_for_timeout(300); print(k, pg.locator('#menu:not([hidden]), #dlg[open]').count()); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        # escaleta y proyecto a Drive, y recogidos desde un móvil
        menu(pg, 'show'); pg.fill('#show [data-f=name]', 'Gala'); pg.locator('#show [data-f=name]').dispatch_event('change'); pg.select_option('#show [data-f=add]', index=1); pg.click('#show [data-x=close]')
        pg.click('#app [data-act=panel] >> visible=true'); pg.click('[data-tab=ajustes]'); pg.fill('#side [data-s=gWeb]', 'prueba.apps.googleusercontent.com'); sync(pg)
        print('en Drive:', sorted(f['name'] for f in files.values() if not f.get('folder')))
        m = device(b, mobile=True); m.click('#library [data-blank=libro] >> nth=0'); m.click('#cover .skip'); m.wait_for_timeout(500)
        m.evaluate("window.__x=1"); m.click('#cloud') ; m.wait_for_timeout(600)
        if m.locator('#side [data-s=gWeb]').is_visible(): m.fill('#side [data-s=gWeb]', 'prueba.apps.googleusercontent.com')
        sync(m); menu(m, 'show'); print('show en el móvil:', m.input_value('#show [data-f=name]'), '| rutinas', m.locator('#show ol li').count())
        m.fill('#show [data-f=name]', 'Gala de Reyes'); m.locator('#show [data-f=name]').dispatch_event('change'); m.click('#show [data-x=close]'); sync(m)
        sync(pg); menu(pg, 'show'); print('vuelve al ordenador:', pg.input_value('#show [data-f=name]')); pg.click('#show [data-x=close]')
        # sin Drive: archivo .candil de un equipo a otro
        menu(pg, 'export')
        with pg.expect_download() as d: pg.click('#dlg [data-f=candil]')
        d.value.save_as(out / 'viaje.candil')
        o = device(b, mobile=True); o.set_input_files('#file', str(out / 'viaje.candil')); o.wait_for_timeout(1200); print('archivo llega:', 'Escrito en el ordenador' in o.inner_text('.ProseMirror'))
        # versión web
        files_web = sorted(x.name for x in (root / 'dist/web').iterdir()); print('web:', files_web)
        b.close()
finally:
    server.kill()
print('ERRORES:', errors or 'ninguno')
