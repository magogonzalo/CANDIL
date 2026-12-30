# Barra de atajos en tableta, nada tapado, accesibilidad básica y muebles de mazmorra
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; errors = []
def check(name, ok):
    print(('ok    ' if ok else 'FALLA ') + name)
    if not ok: errors.append(name)
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(390, 780), (800, 1180), (1280, 800), (1024, 600)]:
        pg = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True).new_page(); pg.set_default_timeout(12000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto((root / 'dist/Candil.html').as_uri()); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(700)
        compact = pg.evaluate("document.body.classList.contains('compact')")
        shown = pg.locator('#dock').is_visible()
        check(f'{w}x{h}: barra solo fuera del móvil', shown != compact)
        if shown:
            dock = pg.locator('#dock').bounding_box()
            lefts = pg.evaluate("()=>[...document.querySelectorAll('#app>*:not(#dock), .ProseMirror')].filter(e=>e.offsetParent&&e.getBoundingClientRect().width).map(e=>e.getBoundingClientRect().left)")
            check(f'{w}x{h}: la barra no tapa nada', min(lefts) >= dock['width'] - .5)
            check(f'{w}x{h}: sin desbordar', pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
            pg.screenshot(path=str(out / f'dock-{w}.png'))
            for act in ['world', 'maps', 'board']:
                pg.click(f'#dock [data-act={act}]'); pg.wait_for_timeout(400)
                check(f'{w}x{h}: atajo {act} abre', pg.evaluate("!document.querySelector('#pro').hidden || document.querySelector('#dlg').open || !!document.querySelector('#board:not([hidden])')"))
                pg.evaluate('window.candilBack()'); pg.wait_for_timeout(300)
            pg.click('#app [data-mode-btn=focus]'); pg.wait_for_timeout(500)
            check(f'{w}x{h}: en concentración desaparece', not pg.locator('#dock').is_visible())
        pg.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
