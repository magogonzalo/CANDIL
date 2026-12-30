# Plano generado de los años 20 y vista en 3D (mundo, ciudad y mazmorra)
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent
out = root / 'build/test'; out.mkdir(parents=True, exist_ok=True)
errors = []
def check(name, ok):
    print(('ok    ' if ok else 'FALLA ') + name)
    if not ok: errors.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True).new_page(); pg.set_default_timeout(15000)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto((root / 'dist/Candil.html').as_uri()); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
    for kind, gen in [('archivo', 'Generar una ciudad'), ('cronica', 'Generar un mundo'), ('mazmorra', 'Generar')]:
        for _ in range(3):
            if pg.locator('#pro').is_visible(): pg.evaluate('window.candilBack()'); pg.wait_for_timeout(300)
        pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=maps]'); pg.wait_for_timeout(500)
        if pg.locator('[data-mp=list]').count(): pg.locator('[data-mp=list]').first.click(); pg.wait_for_timeout(300)
        pg.locator(f'[data-mp=new][data-id={kind}]').click(); pg.wait_for_timeout(700)
        pg.click('[data-mp=panel]'); pg.click('[data-mp=generate]'); pg.wait_for_timeout(2500)
        if pg.locator('canvas.mapview').count() and pg.locator('[data-mp=generate]').is_visible(): pg.click('[data-mp=panel]'); pg.wait_for_timeout(500)
        pg.screenshot(path=str(out / f'3d-{kind}-plano.png'))
        pg.locator('[data-mp=three]').click(); pg.wait_for_timeout(3000)
        check(kind + ': abre el 3D', pg.locator('#map3d canvas').count() == 1)
        pg.screenshot(path=str(out / f'3d-{kind}.png'))
        boxes = [pg.locator('#map3d button').nth(i).bounding_box() for i in range(3)]
        check(kind + ': botones sin superponerse', all(a['x'] + a['width'] <= c['x'] + .5 or a['y'] + a['height'] <= c['y'] + .5 for i, a in enumerate(boxes) for c in boxes[i + 1:]))
        c = pg.locator('#map3d canvas')
        before = c.screenshot()
        pg.mouse.move(100, 400); pg.mouse.down(); pg.mouse.move(280, 470, steps=6); pg.mouse.up(); pg.wait_for_timeout(1200)
        check(kind + ': gira con el dedo', c.screenshot() != before)
        pg.screenshot(path=str(out / f'3d-{kind}-giro.png'))
        check(kind + ': atrás lo cierra', pg.evaluate("window.candilBack()") is not None and pg.locator('#map3d').count() == 0)
        check(kind + ': el editor sigue abierto', pg.locator('canvas.mapview').count() == 1)
    b.close()
print('ERRORES:', errors or 'ninguno')
