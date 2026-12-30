# Mapas nuevos: mundo, mazmorra, investigación, escenario, gestos, deshacer y migración
import pathlib, time
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True, accept_downloads=True); pg = c.new_page(); pg.set_default_timeout(12000)
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:600])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
    pg.click('.ProseMirror'); pg.keyboard.type('Una historia.'); pg.wait_for_timeout(300)
    def mp(a, i=None): pg.click(f'#pro [data-mp={a}]' + (f'[data-id="{i}"]' if i is not None else '')); pg.wait_for_timeout(250)
    def drag(pts, wait=500):
        bx = pg.locator('canvas.mapview').bounding_box(); pg.mouse.move(bx['x'] + pts[0][0], bx['y'] + pts[0][1]); pg.mouse.down()
        for x, y in pts[1:]: pg.mouse.move(bx['x'] + x, bx['y'] + y, steps=6)
        pg.mouse.up(); pg.wait_for_timeout(wait)
    def tap(x, y): drag([(x, y)], 350)
    shot = lambda n: (pg.wait_for_timeout(700), pg.screenshot(path=str(out / f'map-{n}.png')))
    pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=maps]'); pg.wait_for_timeout(300); shot('lista')
    # crónica: generar
    mp('new', 'cronica'); mp('panel'); t = time.time(); mp('generate'); pg.wait_for_selector('canvas.mapview'); print('generar ms', int((time.time() - t) * 1000)); shot('cronica')
    mp('zoomin'); mp('zoomin'); shot('cronica-zoom'); mp('home')
    # a mano: tierra, montañas, río, nombre
    mp('undo'); mp('tool', 'land'); drag([(120, 200), (240, 220), (200, 330), (130, 300), (190, 260)], 900); mp('tool', 'relief'); drag([(130, 220), (200, 250), (240, 240)]); mp('stamp', 'pino'); drag([(140, 310), (200, 330)])
    mp('tool', 'line'); drag([(200, 260), (170, 290), (110, 330)]); mp('tool', 'label'); pg.fill('#pro [data-mf=label]', 'Tierras del Norte'); mp('labelkind', 'region'); drag([(90, 170), (190, 140), (290, 175)]); shot('mano')
    mp('tool', 'select'); tap(130, 220); print('elegir:', pg.locator('#pro [data-mp=remove]').count()); mp('tool', 'erase'); drag([(130, 220), (240, 240)]); mp('undo'); mp('redo'); shot('goma')
    pg.click('#pro [data-back]'); pg.wait_for_timeout(200)
    mp('new', 'mazmorra'); mp('panel'); mp('generate'); shot('mazmorra'); mp('tool', 'token'); tap(195, 300); tap(230, 300)
    mp('tool', 'fog'); mp('fogon'); drag([(80, 200), (200, 260)]); mp('play'); shot('niebla'); mp('play')
    pg.click('#pro [data-back]'); pg.wait_for_timeout(200)
    mp('new', 'archivo'); drag([(40, 150), (200, 260), (350, 230)]); drag([(90, 420), (180, 250), (300, 120)]); mp('tool', 'block'); drag([(60, 280), (140, 350)]); mp('tool', 'stamp'); mp('stamp', 'mansion'); tap(280, 320); mp('tool', 'clue'); tap(90, 190); mp('stamp', 'signo'); tap(300, 420)
    mp('tool', 'line'); mp('linekind', 'hilo'); drag([(90, 190), (300, 420)]); mp('tool', 'pin'); tap(200, 390); pg.keyboard.type('Muelle 7'); pg.click('#pro [data-back] >> nth=-1'); pg.wait_for_timeout(300); mp('tool', 'label'); pg.fill('#pro [data-mf=label]', 'Arkham'); mp('labelkind', 'titulo'); tap(195, 100); shot('archivo')
    pg.click('#pro [data-back]'); pg.wait_for_timeout(200)
    mp('new', 'escena'); tap(195, 130); mp('stamp', 'mesa'); tap(195, 200); mp('stamp', 'espectador'); [tap(x, 360) for x in (110, 195, 280)]; mp('tool', 'cone'); drag([(110, 360), (185, 160)]); drag([(280, 360), (205, 160)]); shot('escena')
    mp('panel'); mp('insert'); pg.wait_for_timeout(900); print('en texto:', pg.locator('.ProseMirror img').count())
    # pellizco con dos dedos y atrás
    pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=maps]'); pg.wait_for_timeout(600)
    cdp = c.new_cdp_session(pg)
    def touch(kind, pts): cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    touch('touchStart', [(150, 300), (240, 300)]); [touch('touchMove', [(150 - d, 300), (240 + d, 300)]) for d in range(10, 90, 10)]; touch('touchEnd', []); shot('pellizco')
    print('atrás 1:', pg.evaluate('candilBack()'), pg.locator('.maplist').count() > 0); print('atrás 2:', pg.evaluate('candilBack()'), pg.locator('#pro').is_hidden())
    b.close()
print('ERRORES:', errors or 'ninguno')
