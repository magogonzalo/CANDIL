# Sinónimos, mapas y fuentes
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(1500); pg.click('.ProseMirror')
    pg.keyboard.type('La casa era Hermosa')
    def menu(a):
        pg.click('[data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(350)
    menu('synonyms'); pg.wait_for_selector('.syns button', timeout=15000); print('sinónimos:', pg.input_value('#synword'), pg.locator('.syns button').all_inner_texts()[:6]); pg.screenshot(path=out / 'V-sin.png')
    first = pg.inner_text('.syns button >> nth=0'); pg.click('.syns button >> nth=0'); pg.wait_for_timeout(300); print('queda:', pg.inner_text('.ProseMirror').strip())
    # los mapas se prueban en test_v21
    menu('sources'); pg.click('#pro [data-source]'); pg.fill('#pro [data-s=title]', 'La magia en el teatro'); pg.fill('#pro [data-s=author]', 'Pérez, Ana'); pg.fill('#pro [data-s=year]', '1998'); pg.screenshot(path=out / 'V-fuentes.png')
    pg.click('#pro [data-biblio]'); pg.wait_for_timeout(500); pg.click('#pro [data-close]'); menu('nav'); print('capítulos:', pg.inner_text('#side, #nav >> nth=0')[:200].replace('\n', ' | ') if pg.locator('#side, #nav').count() else '?')
    b.close()
print('ERRORES:', errors or 'ninguno')
