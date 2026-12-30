# Etapa 6: planificación y lugares
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True, accept_downloads=True); pg = c.new_page(); pg.set_default_timeout(12000)
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
    pg.click('.ProseMirror'); pg.keyboard.type('Una historia corta de prueba.'); pg.wait_for_timeout(500)
    def menu(a): pg.click('#app [data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(300)
    def drag(sel, pts):
        bx = pg.locator(sel).first.bounding_box(); pg.mouse.move(bx['x'] + pts[0][0], bx['y'] + pts[0][1]); pg.mouse.down()
        for x, y in pts[1:]: pg.mouse.move(bx['x'] + x, bx['y'] + y, steps=4)
        pg.mouse.up(); pg.wait_for_timeout(200)
    shot = lambda n: pg.screenshot(path=str(out / f'p{n}.png'))
    menu('goals'); pg.fill('#pro [data-pf=goal]', '5000'); pg.fill('#pro [data-pf=deadline]', '2027-03-01'); pg.wait_for_timeout(300); print('metas:', pg.locator('#pro .note').all_inner_texts()); shot(1); pg.click('#pro [data-close]')
    menu('stats'); pg.click('#pro [data-pl=range][data-id="84"]'); print('barras:', pg.locator('#pro .chart >> nth=0').locator('i').count()); pg.check('#pro [data-pf=nodelete]'); shot(2)
    pg.click('#pro [data-sprint="10"]'); pg.wait_for_timeout(400); pg.keyboard.type(' Sigo'); pg.keyboard.press('Backspace'); pg.keyboard.press('Backspace'); pg.wait_for_timeout(200); print('sin borrar:', pg.inner_text('.ProseMirror')); pg.click('#sprint'); pg.click('.ProseMirror'); pg.keyboard.press('Control+End'); pg.keyboard.press('Backspace'); pg.wait_for_timeout(200); print('tras sprint:', pg.inner_text('.ProseMirror'))
    menu('calendar'); pg.click('#pro [data-pl=newevent]'); pg.fill('#pro [data-cal] [data-pf=what]', 'Nace Ana'); pg.fill('#pro [data-cal] [data-pf=y]', '2'); pg.locator('#pro [data-cal] [data-pf=y]').dispatch_event('change'); pg.wait_for_timeout(200)
    print('fecha:', pg.inner_text('#pro [data-cal] b')); pg.click('#pro [data-pl=calview][data-id=month]'); pg.fill('#pro [data-pf=year]', '2'); pg.locator('#pro [data-pf=year]').dispatch_event('change'); pg.wait_for_timeout(200); print('en mes:', 'Nace Ana' in pg.inner_text('.calgrid')); shot(3)
    pg.click('#pro summary'); pg.fill('#pro [data-pf=months]', 'Brumario 20\nSolar 25'); pg.click('#pro [data-pl=apply]'); print('meses:', pg.locator('#pro [data-pf=month] option').all_inner_texts()); pg.click('#pro [data-close]')
    menu('moodboard'); pg.click('#pro [data-pl=newboard]'); pg.click('#pro [data-pl=note]'); pg.fill('#pro [data-pf=note]', 'Teatro viejo'); pg.click('#pro [data-pl=swatch]'); pg.set_input_files('#pro [data-pf=bimage]', str(out / 'cara.png')); pg.wait_for_timeout(600)
    drag('.bitem.image', [(100, 60), (180, 260)]); pg.click('#pro [data-pl=pen]'); drag('.canvas', [(30, 420), (200, 480), (260, 400)]); print('tablero:', pg.locator('.bitem').count(), 'trazos', pg.locator('.canvas polyline').count()); shot(4); pg.click('#pro [data-close]')
    menu('series'); pg.fill('#pro [data-pf=series]', 'Crónicas'); pg.click('#pro [data-pl=variant]'); pg.fill('#askname', 'Ana no nace'); pg.click('#dlg [data-a=ok]'); pg.wait_for_timeout(500); print('variante:', 'Sigo' in pg.inner_text('.ProseMirror'))
    pg.click('.ProseMirror'); pg.keyboard.press('Control+End'); pg.keyboard.type(' Otro final.'); pg.wait_for_timeout(500); menu('series'); pg.click('#pro [data-pl=compare] >> nth=0'); print('compara:', pg.locator('#compare summary').count()); shot(5); pg.click('#pro [data-close]')
    menu('alphabets'); pg.click('#pro [data-pl=newalpha]'); drag('.glyphpad', [(80, 80), (200, 200), (220, 90)]); pg.click('#pro [data-pl=letter][data-id=c]'); drag('.glyphpad', [(200, 80), (90, 150), (200, 220)]); print('letras:', pg.locator('#pro .letters .done').count()); shot(6)
    pg.click('#pro [data-pl=ainsert]'); pg.wait_for_timeout(800); print('alfabeto en texto:', pg.locator('.ProseMirror img').count())
    # los mapas se prueban en test_v21
    pg.click('#tools [data-act=board]') if pg.locator('#tools [data-act=board]:visible').count() else menu('board'); pg.wait_for_timeout(300); pg.fill('#board input.labels >> nth=0', 'acto 1, magia'); pg.locator('#board input.labels >> nth=0').dispatch_event('change'); print('etiquetas:', pg.locator('.labelbar button').all_inner_texts()); pg.click('#board [data-close]')
    menu('show'); pg.select_option('#show [data-f=add]', index=1); pg.click('#show [data-x=montage]'); print('montaje:', pg.inner_text('#show .showbody')[:120].replace('\n', ' ')); shot(8); pg.click('#show [data-x=close]')
    pg.wait_for_timeout(1200); pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(500)
    b.close()
print('ERRORES:', errors or 'ninguno')
