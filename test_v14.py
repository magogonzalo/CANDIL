# Etapa 2: libro impreso, y disposición de tableta
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
PAR = 'El mago abrió la caja despacio y el público contuvo la respiración durante un instante que pareció no terminar nunca. '
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, w, h in [('phone', 390, 780), ('tabp', 800, 1280), ('tabl', 1280, 800)]:
        c = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': h}, has_touch=True, is_mobile=True, accept_downloads=True)
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]')
        print(name, pg.evaluate('document.body.className'))
        pg.screenshot(path=str(out / f'{name}-lib.png'))
        pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
        pg.click('.ProseMirror'); pg.keyboard.insert_text(PAR * 6)
        for i in range(12): pg.keyboard.press('Enter'); pg.keyboard.insert_text(PAR * 4)
        pg.wait_for_timeout(500); pg.screenshot(path=str(out / f'{name}-ed.png'))
        if name != 'phone':
            pg.click('#app [data-act=menu]'); pg.screenshot(path=str(out / f'{name}-menu.png')); pg.click('#menu [data-act=design]')
        else:
            pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=design]')
        print('  estilos:', pg.locator('#pro [data-preset]').count())
        pg.click('#pro [data-preset=fantasia]'); pg.locator('#pro [data-chap=odd]').check(); pg.screenshot(path=str(out / f'{name}-design.png'))
        pg.click('#pro [data-press=pages]'); pg.wait_for_selector('#press canvas[data-page]', timeout=60000); pg.wait_for_timeout(600)
        pg.click('#press [data-p=next]'); pg.wait_for_timeout(800); print('  vista:', pg.inner_text('#press output')); pg.screenshot(path=str(out / f'{name}-pages.png'))
        pg.click('#press [data-p=close]')
        pg.click('#pro [data-press=compare]'); pg.wait_for_function("[...document.querySelectorAll('#press .big')].every(e=>e.textContent.includes('páginas'))", timeout=90000)
        print('  comparar:', pg.locator('#press .big').all_inner_texts()); pg.screenshot(path=str(out / f'{name}-cmp.png')); pg.click('#press [data-use="1"]')
        pg.click('#pro [data-press=wrap]'); pg.fill('#press [data-w=blurb]', 'Una historia sobre la última función de un mago que ya no quería mentir.')
        pg.wait_for_function("document.querySelector('#press .dims').textContent.includes('lomo')", timeout=60000); pg.fill('#press [data-w=pages]', '220'); pg.wait_for_timeout(900)
        print('  tapa:', pg.inner_text('#press .dims')); pg.screenshot(path=str(out / f'{name}-wrap.png'))
        with pg.expect_download(timeout=90000) as d: pg.click('#press [data-p=pdf]')
        d.value.save_as(str(out / f'{name}-tapa.pdf')); pg.evaluate('window.candilBack()'); print('  atrás cierra:', not pg.is_visible('#press'))
        pg.evaluate('window.candilBack()')
        if name == 'phone':
            pg.click('#tools [data-act=print]'); pg.select_option('#dlg [data-o=large]', '1'); pg.select_option('#dlg [data-o=bleed]', '3.2'); pg.select_option('#dlg [data-o=blank]', '1'); pg.select_option('#dlg [data-o=header]', 'alt'); pg.select_option('#dlg [data-o=odd]', '1')
            pg.wait_for_function("document.querySelector('#pinfo').textContent.includes('hoja')", timeout=60000); print('  imprimir:', pg.inner_text('#pinfo')[:40])
            pg.click('#dlg [data-view]'); pg.wait_for_selector('#press canvas[data-page]', timeout=60000); pg.click('#press [data-p=close]')
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
