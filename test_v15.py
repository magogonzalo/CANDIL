# Etapa 3: revisión
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
    pg.click('.ProseMirror')
    pg.keyboard.insert_text('Ayer vino Martina  con la caja ,y la caja caja fue abierta lentamente. Luego Martina dijo: realmente el 31 de febrero Martina no estaba.')
    pg.wait_for_timeout(400); ed = lambda: pg.inner_text('.ProseMirror')
    def menu(a): pg.click('#app [data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(200)
    menu('continuity'); print('nombres:', pg.locator('#pro [data-rv=card]').count(), '| fecha mala:', '31 de febrero' in pg.inner_text('#pro')); pg.screenshot(path=str(out / 'r1.png'))
    pg.click('#pro [data-rv=card]'); pg.click('#pro [data-close]')
    menu('rename'); pg.click('#pro [data-rv=pick]'); pg.fill('#pro [data-rin=to]', 'Lucía'); print('avisa:', pg.inner_text('#rlist .lead')); pg.screenshot(path=str(out / 'r2.png'))
    pg.click('#pro [data-rv=rename]'); pg.click('#dlg [data-ok]'); pg.wait_for_timeout(300); print('cambiado:', ed().count('Lucía')); pg.click('#pro [data-rv=undo]'); pg.wait_for_timeout(300); print('deshecho:', ed().count('Martina')); pg.click('#pro [data-close]')
    menu('health'); pg.screenshot(path=str(out / 'r3.png')); pg.click('#pro [data-rv=fix]'); pg.wait_for_timeout(300); print('arreglado:', ed()[:60]); print('tirada:', pg.inner_text('#runout').split('\n')[1]); pg.click('#pro [data-close]')
    menu('writing'); print('estilo:', pg.locator('#pro summary').all_inner_texts()); pg.click('#pro [data-close]')
    menu('rhymes'); pg.fill('#pro [data-rin=word]', 'candil'); pg.click('#pro [data-rv=rhyme]'); pg.wait_for_selector('.rhymes', timeout=30000); print('rimas:', pg.inner_text('.rhymes >> nth=0')[:90]); pg.screenshot(path=str(out / 'r4.png')); pg.click('#pro [data-close]')
    menu('bookindex'); pg.fill('#pro [data-rin=terms]', 'Martina\ncaja\ndragón'); pg.click('#pro [data-rv=index]'); pg.wait_for_function("!document.querySelector('#pro [data-rv=index]')?.textContent.includes('Calculando')", timeout=60000); pg.wait_for_timeout(800)
    pg.click('#pro [data-rv=newquote]'); pg.screenshot(path=str(out / 'r5.png')); pg.click('#pro [data-close]')
    menu('nav'); pg.click('#chapters li >> nth=1'); pg.wait_for_timeout(300); print('índice:', ed().replace('\n', ' | '))
    b.close()
print('ERRORES:', errors or 'ninguno')
