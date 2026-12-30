# Menú lateral, salud, borradores, estadísticas, mundo y exportar en modo Libro
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.screenshot(path=out / 'Z-biblio.png')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(1500); pg.click('.ProseMirror')
    pg.keyboard.type('Marta miró la  la mesa , y dijo "hola" sin más.'); pg.wait_for_timeout(500); pg.screenshot(path=out / 'Z-word.png')
    def menu(a):
        pg.click('[data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(350)
    pg.click('[data-act=menu]'); pg.screenshot(path=out / 'Z-menu.png'); pg.click('#menu [data-act=closemenu]')
    menu('health'); print('salud:', pg.inner_text('#pro .lead'), pg.locator('#pro summary').all_inner_texts()); pg.click('#pro summary >> nth=0'); pg.screenshot(path=out / 'Z-salud.png')
    pg.click('#pro [data-rv=fix]'); pg.wait_for_timeout(300); print('tras corregir:', pg.locator('#pro summary').all_inner_texts()); pg.evaluate('window.candilBack()')
    menu('drafts'); pg.click('#pro [data-new]'); pg.click('#pro [data-close]')
    pg.click('.ProseMirror'); pg.keyboard.press('Control+End'); pg.keyboard.type(' Luego se fue al teatro.'); pg.wait_for_timeout(700)
    menu('drafts'); pg.click('#pro [data-cmp="0"]'); print('añadido:', pg.locator('#pro .diff ins').all_inner_texts()); pg.screenshot(path=out / 'Z-borradores.png')
    pg.click('#pro [data-use="0"]'); pg.click('dialog[open] button:has-text("Recuperar")'); pg.wait_for_timeout(300); pg.click('#pro [data-close]'); print('recuperado:', pg.inner_text('.ProseMirror').strip())
    menu('world'); pg.select_option('#pro [data-wd=new]', label='Protagonista'); pg.wait_for_timeout(300); pg.keyboard.type('Marta'); pg.click('#pro [data-close]'); menu('world')
    print('mundo:', pg.inner_text('#pro .appears').replace('\n', ' ')); pg.screenshot(path=out / 'Z-mundo.png'); pg.click('#pro .appears button'); pg.wait_for_timeout(300); print('salta:', pg.evaluate('getSelection().toString()'))
    menu('stats'); pg.screenshot(path=out / 'Z-stats.png'); pg.click('#pro [data-sprint="10"]'); pg.wait_for_timeout(1200); pg.keyboard.type(' Uno dos tres.'); pg.wait_for_timeout(1300); print('sprint:', pg.inner_text('#sprint')); pg.click('#sprint')
    for m in ['book', 'manu']:
        pg.click(f'[data-mode-btn={m}]:visible'); pg.wait_for_timeout(1300); print(m, 'exportar visible:', pg.is_visible('#quick .q-export')); pg.screenshot(path=out / f'Z-{m}.png')
        pg.click('#quick .q-export'); pg.wait_for_timeout(300); print(' diálogo:', pg.locator('dialog[open]').count() == 1); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    pg.click('[data-mode-btn=focus]:visible'); pg.wait_for_timeout(700); print('en concentración oculto:', not pg.is_visible('#quick .q-export'))
    b.close()
print('ERRORES:', errors or 'ninguno')
