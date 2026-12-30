# Etapa 5: fichas, relaciones, quién sabe qué, enlaces @ y libro de fichas
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True, accept_downloads=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
    def menu(a): pg.click('#app [data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(300)
    menu('world'); print('plantillas:', pg.locator('#pro [data-wd=new] option').count() - 1)
    def new(tpl, name):
        pg.select_option('#pro [data-wd=new]', label=tpl); pg.wait_for_timeout(200); pg.fill('#pro details[open] [data-k=name]', name)
    new('Protagonista', 'Martina'); pg.fill('#pro details[open] [data-field=Secreto]', 'No sabe nadar')
    pg.set_input_files('#pro details[open] [data-photo]', str(out / 'cara.png')); pg.wait_for_timeout(600)
    pg.click('#pro details[open] [data-wd=table]'); pg.fill('#pro details[open] [data-cell="0,0"]', 'Fuerza'); pg.fill('#pro details[open] [data-cell="0,1"]', '3')
    pg.click('#pro details[open] [data-wd=field]'); pg.fill('#askname', 'Color favorito'); pg.click('#dlg [data-a=ok]'); pg.wait_for_timeout(200); print('campo:', pg.locator('#pro [data-field="Color favorito"]').count())
    pg.screenshot(path=str(out / 'w1.png'))
    new('Secundario', 'Lucas'); new('Secundario', 'Elena'); new('Rutina de magia', 'La carta viajera'); pg.fill('#pro details[open] [data-field=Método]', 'doble lift')
    pg.click('#pro [data-wd=relations]')
    def rel(a, t, b_): pg.select_option('#ra', label=a); pg.select_option('#rt', label=t); pg.select_option('#rb', label=b_); pg.click('#pro [data-wd=addrel]'); pg.wait_for_timeout(200)
    rel('Elena', 'es padre o madre de', 'Martina'); rel('Elena', 'es padre o madre de', 'Lucas'); rel('Martina', 'es enemigo de', 'Lucas'); pg.screenshot(path=str(out / 'w2.png'))
    with pg.expect_download() as d: pg.click('#pro [data-wd=png]')
    d.value.save_as(out / 'arbol.png'); print('dibujo:', (out / 'arbol.png').stat().st_size)
    pg.click('#pro [data-wd=world]'); pg.click('#pro [data-wd=knows]'); pg.click('#pro [data-wd=addfact]'); pg.fill('#pro [data-fk=text]', 'La llave está en el piano')
    pg.select_option('#pro [data-fk=reader]', index=1); pg.wait_for_timeout(200); pg.select_option('#pro [data-wd=at]', index=1); pg.wait_for_timeout(200)
    print('saber:', pg.inner_text('#pro .note').replace('\n', ' ')); pg.screenshot(path=str(out / 'w3.png')); pg.click('#pro [data-close]')
    pg.click('.ProseMirror'); pg.keyboard.type('Entró @Mar'); pg.wait_for_timeout(300); print('ofrece:', pg.inner_text('#suggest')); pg.click('#suggest button'); pg.wait_for_timeout(300)
    print('texto:', pg.inner_text('.ProseMirror'), '| enlace:', pg.locator('.cardlink').count()); pg.click('.cardlink'); pg.wait_for_selector('#suggest [data-card-open]'); pg.click('#suggest [data-card-open]'); pg.wait_for_timeout(300)
    print('abre:', pg.input_value('#pro details[open] [data-k=name]'), '| aparece:', 'Aparece en' in pg.inner_text('#pro details[open]'))
    pg.click('#pro [data-wd=compile]'); pg.wait_for_timeout(500); t = pg.inner_text('.ProseMirror'); print('libro:', 'Martina' in t, 'No sabe nadar' in t, '| img', pg.locator('.ProseMirror img').count()); pg.screenshot(path=str(out / 'w4.png'))
    pg.wait_for_timeout(800); pg.reload(); pg.wait_for_selector('#library [data-blank]')
    b.close()
print('ERRORES:', errors or 'ninguno')
