# Tablero de hilos: añadir, atar, arrastrar, cambiar y cortar, sin retratos pisados al empezar
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').resolve().as_uri(); errors = []
OVER = """() => { const k = [...document.querySelectorAll('#pro .cork .who')].map(e => e.getBoundingClientRect()); let n = 0; k.forEach((a, i) => k.slice(i + 1).forEach(b => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) n++; })); const p = document.querySelector('#pro'); return n + (p.scrollWidth > p.clientWidth + 1 ? 100 : 0); }"""
def check(name, ok, extra=''):
    print(('ok   ' if ok else 'FALLA ') + name, extra); ok or errors.append(name)
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(360, 640), (390, 844), (1280, 800)]:
        c = b.new_context(viewport={'width': w, 'height': h}); pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.set_default_timeout(8000)
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(500)
        pg.locator('[data-act=menu]:visible').first.click(); pg.evaluate("document.querySelector('#menu [data-act=threads]').click()"); pg.wait_for_timeout(300)
        for n in ['Martina', 'Lucas', 'Elena de los Santos', 'El Conde', 'Ramona']:
            pg.fill('#pro [data-th-name]', n); pg.click('#pro [data-th=add]'); pg.wait_for_timeout(80)
        check(f'{w} cinco retratos sin pisarse', pg.locator('#pro .who').count() == 5 and pg.evaluate(OVER) == 0, pg.evaluate(OVER))
        who = lambda i: pg.locator('#pro .cork .who').nth(i)
        who(0).click(); who(1).click(); pg.click('#pro [data-th=type][data-t="es amigo de"]')
        who(1).click(); who(2).click(); pg.fill('#pro [data-th-own]', 'le debe dinero a'); pg.click('#pro [data-th=own]')
        check(f'{w} dos hilos', pg.locator('#pro .cork path').count() == 2 and pg.locator('#pro .cork .tag').count() == 2)
        box = who(3).bounding_box(); pg.mouse.move(box['x'] + 50, box['y'] + 30); pg.mouse.down(); pg.mouse.move(box['x'] + 90, box['y'] + 90, steps=6); pg.mouse.up(); pg.wait_for_timeout(150)
        moved = who(3).bounding_box(); check(f'{w} se arrastra', abs(moved['x'] - box['x'] - 40) < 4 and abs(moved['y'] - box['y'] - 60) < 4, (moved['x'] - box['x'], moved['y'] - box['y']))
        if w != 360: pg.screenshot(path=out / f'H-{w}.png')
        pg.locator('#pro .cork .tag').first.click(); pg.click('#pro [data-th=cut]'); check(f'{w} se corta', pg.locator('#pro .cork path').count() == 1)
        pg.wait_for_timeout(900); pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-act=closelib]'); pg.wait_for_timeout(300)
        if pg.locator('#cover').is_visible(): pg.click('#cover .skip')
        pg.locator('[data-act=menu]:visible').first.click(); pg.evaluate("document.querySelector('#menu [data-act=threads]').click()"); pg.wait_for_timeout(400)
        check(f'{w} se conserva', pg.locator('#pro .who').count() == 5 and pg.locator('#pro .cork path').count() == 1)
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
