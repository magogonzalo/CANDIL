# Presencia por capítulo y línea de tiempo: cuentan bien, saltan al capítulo y no se pisa nada
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').resolve().as_uri(); errors = []
CHECK = """(sel) => { const p = document.querySelector('#pro'), bad = [];
  if (p.scrollWidth > p.clientWidth + 1) bad.push('desborde');
  const k = [...p.querySelectorAll(sel)].map(e => e.getBoundingClientRect());
  k.forEach((a, i) => k.slice(i + 1).forEach((b, j) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 && bad.push(`${i}/${i + j + 1}`)));
  return bad.slice(0, 5); }"""
def check(name, ok, extra=''):
    print(('ok   ' if ok else 'FALLA ') + name, extra); ok or errors.append(name)
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(360, 640), (390, 844), (1280, 800)]:
        c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, screen={'width': w, 'height': h}); pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(500)
        pg.click('.ProseMirror'); pg.keyboard.type('Martina Salvatierra entra. Martina mira a Lucas. Lucasta no cuenta.'); pg.wait_for_timeout(500)
        pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=world]'); pg.wait_for_timeout(300)
        for name in ['Martina Salvatierra', 'Lucas', 'Elena de los Santos Montenegro']:
            pg.select_option('#pro [data-wd=new]', label='Secundario'); pg.wait_for_timeout(150); pg.fill('#pro details[open] [data-k=name]', name)
        pg.click('#pro [data-wd=presence]'); pg.wait_for_timeout(300)
        counts = pg.eval_on_selector_all('#pro .presence tbody tr', 'r => r.map(x => x.textContent.replace(/\\s+/g, " ").trim())')
        check(f'{w} cuenta apariciones', counts == ['Elena de los Santos Montenegro', 'Lucas1', 'Martina Salvatierra2'], counts)
        check(f'{w} presencia sin pisarse', not pg.evaluate(CHECK, '.presence tbody th, .presence td button'))
        if w == 390: pg.screenshot(path=out / 'P-presencia.png')
        pg.click('#pro [data-wd=world]'); pg.click('#pro [data-wd=timeline]'); pg.wait_for_timeout(200)
        for when in ['1998', 'Esa noche']:
            pg.click('#pro [data-event]'); pg.wait_for_timeout(150); ev = pg.locator('#pro .event').last
            ev.locator('[data-e=when]').fill(when); ev.locator('[data-e=what]').fill('Se apaga el faro'); ev.locator('[data-e=chapter]').select_option(index=1); pg.wait_for_timeout(150)
        check(f'{w} la línea muestra quién está', pg.locator('#pro .event .faces img').count() == 4)
        check(f'{w} línea sin pisarse', not pg.evaluate(CHECK, '.event'))
        if w == 390: pg.screenshot(path=out / 'P-linea.png')
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
