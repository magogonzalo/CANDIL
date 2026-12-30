# Escritorio, búsqueda global, libro en 3D, informe, punto de vista, dividir capítulo y cabecera compacta
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, opts in [('movil', dict(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True)), ('pc', dict(viewport={'width': 1280, 'height': 800}))]:
        c = b.new_context(**opts); pg = c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]')
        print(name, 'escritorio vacío oculto:', not pg.is_visible('#desk'))
        pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror')
        pg.keyboard.type('La baraja estaba sobre la mesa y la baraja no se movía. El mago miró la mesa en silencio.'); pg.keyboard.press('Enter')
        pg.keyboard.type('Nadie dijo nada durante un rato muy largo. El mago miró la mesa en silencio.')
        pg.wait_for_timeout(500)
        print(name, 'ancho del título:', pg.evaluate("document.querySelector('#app header .title').getBoundingClientRect().width | 0"), 'alto cabecera:', pg.evaluate("document.querySelector('#app header').getBoundingClientRect().height | 0"))
        pg.screenshot(path=out / f'Y-{name}-cab.png')
        pg.click('#tools [data-act=insights]'); pg.wait_for_timeout(300); pg.screenshot(path=out / f'Y-{name}-informe.png')
        print(name, 'informe:', pg.inner_text('#insights .words >> nth=0').replace('\n', ' '))
        pg.click('#insights .words button >> nth=0'); pg.wait_for_timeout(300); print(name, 'salta a:', pg.evaluate('getSelection().toString()'))
        # dividir: cursor al principio del segundo párrafo
        pg.click('.ProseMirror p >> nth=1'); pg.keyboard.press('Home')
        pg.click('[data-act=format] >> visible=true'); pg.click('#sheet [data-c="tab:insertar"]')
        pg.click('#sheet button:has-text("Dividir aquí")'); pg.wait_for_timeout(500)
        print(name, 'texto tras dividir:', pg.inner_text('.ProseMirror').strip()[:60])
        pg.click('[data-act=format] >> visible=true'); pg.click('#sheet [data-c="tab:revisar"]'); pg.wait_for_timeout(200); pg.screenshot(path=out / f'Y-{name}-revisar.png')
        pg.click('#sheet button:has-text("Renglón siempre")'); pg.click('#sheet button:has-text("Nota rápida")'); pg.fill('#qnote', 'Revisar el final'); pg.click('dialog[open] [data-ok]'); pg.wait_for_timeout(200)
        pg.click('.ProseMirror'); pg.keyboard.press('Control+End')
        for i in range(14): pg.keyboard.press('Enter'); pg.keyboard.type(f'Renglón {i}')
        pg.wait_for_timeout(400)
        print(name, 'altura del renglón:', pg.evaluate("(()=>{const r=getSelection().getRangeAt(0).getBoundingClientRect(),b=document.querySelector('#scroll').getBoundingClientRect();return ((r.top-b.top)/b.height).toFixed(2)})()"))
        pg.wait_for_timeout(900); pg.evaluate('window.candilBack()'); pg.wait_for_timeout(400)
        if pg.locator('dialog[open]').count(): pg.click('dialog[open] button:has-text("Volver al menú")'); pg.wait_for_timeout(500)
        pg.screenshot(path=out / f'Y-{name}-escritorio.png')
        pg.fill('#desk input', 'silencio'); pg.wait_for_timeout(300); print(name, 'resultados:', pg.locator('#desk .found button').count())
        pg.click('#desk .found button >> nth=1'); pg.wait_for_timeout(400); print(name, 'abre en:', pg.evaluate('getSelection().toString()'), not pg.is_visible('#library'))
        pg.evaluate('window.candilBack()'); pg.wait_for_timeout(500)
        if pg.locator('dialog[open]').count(): pg.click('dialog[open] button:has-text("Volver al menú")'); pg.wait_for_timeout(500)
        pg.click('#desk .resume button'); pg.wait_for_timeout(400); print(name, 'seguir abre el texto:', not pg.is_visible('#library') and not pg.is_visible('#cover'))
        pg.click('[data-act=library] >> visible=true'); pg.wait_for_timeout(300); pg.click('#library button.spine >> nth=0') if pg.locator('#library button.spine').count() else pg.click('#shelf-books [data-open] >> nth=0')
        pg.wait_for_timeout(400); pg.click('#cover [data-act=spin]'); pg.wait_for_timeout(300)
        x = opts['viewport']['width'] // 2; y = opts['viewport']['height'] // 2
        pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 40, y, steps=5); pg.mouse.up(); pg.wait_for_timeout(200); pg.screenshot(path=out / f'Y-{name}-3d.png')
        pg.evaluate('window.candilBack()'); print(name, '3D cerrado:', not pg.is_visible('#book3d'))
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
