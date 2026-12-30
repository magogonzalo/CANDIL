# Portada del mundo: puertas con contenido real, sin superposiciones
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; errors = []
def check(name, ok):
    print(('ok    ' if ok else 'FALLA ') + name)
    if not ok: errors.append(name)
OVER = """()=>{const r=[...document.querySelectorAll('#pro .door')].map(e=>e.getBoundingClientRect());let n=0;r.forEach((a,i)=>r.slice(i+1).forEach(b=>{if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)n++}));return n+r.filter(a=>a.right>innerWidth+1||a.left<0).length}"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(320, 640), (390, 780), (1180, 780)]:
        pg = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 600, is_mobile=w < 600).new_page(); pg.set_default_timeout(12000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto((root / 'dist/Candil.html').as_uri()); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
        def world():
            for _ in range(3):
                if pg.locator('#pro').is_visible(): pg.evaluate('window.candilBack()'); pg.wait_for_timeout(200)
            pg.evaluate("document.querySelector('#menu [data-act=world]').click()"); pg.wait_for_selector('#pro .doors')
        world()
        check(f'{w}: seis puertas', pg.locator('#pro .door').count() == 6)
        check(f'{w}: vacío sin datos inventados', pg.locator('#pro .door img').count() == 0)
        pg.click('#pro [data-wd=hilos]'); pg.fill('[data-th-name]', 'Ada Marlowe'); pg.click('[data-th=add]'); pg.wait_for_timeout(300)
        pg.fill('[data-th-name]', 'Bruno'); pg.click('[data-th=add]'); pg.wait_for_timeout(300)
        pg.click('#pro [data-wd=world]'); pg.click('#pro [data-wd=timeline]'); pg.click('#pro [data-event]'); pg.fill('#pro [data-e=when]', '1924'); pg.wait_for_timeout(300)
        world(); pg.click('#pro [data-wd=maps]'); pg.click('[data-mp=new][data-id=archivo]'); pg.wait_for_timeout(500); pg.click('[data-mp=panel]'); pg.click('[data-mp=generate]'); pg.wait_for_timeout(1500)
        world(); pg.wait_for_timeout(1200)
        check(f'{w}: caras, mapa y suceso', pg.locator('.door-hilos img').count() == 2 and pg.locator('.door-maps .thumb').count() == 1 and '1924' in pg.locator('.door-timeline').inner_text())
        check(f'{w}: nada superpuesto ni fuera', pg.evaluate(OVER) == 0)
        pg.screenshot(path=str(out / f'portada-{w}.png'))
        sizes = pg.evaluate("()=>[...document.querySelectorAll('#wlist .niche')].map(n=>[n.querySelector('img').offsetWidth,n.clientWidth,n.querySelector('img').offsetHeight,n.clientHeight])"); print(sizes)
        check(f'{w}: el retrato llena la ficha', all(a >= b * .8 and c >= d * .8 for a, b, c, d in sizes) and len(sizes) == 2)
        pg.locator('#wlist').screenshot(path=str(out / f'fichas-{w}.png'))
        pg.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
