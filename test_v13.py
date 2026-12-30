# Etapa 1: insertar, comentarios, vista de página, ayudas, apertura y exportaciones
import pathlib, zipfile, base64, io
from playwright.sync_api import sync_playwright
from PIL import Image
root = pathlib.Path(__file__).parent; out = root / 'build/test'
Image.new('RGB', (900, 600), (90, 120, 160)).save(out / 'foto.jpg')
url = (root / 'dist/Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    # apertura y ayudas, como un usuario nuevo
    c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True)
    c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e) + ' | ' + (e.stack or '')[:600]))
    pg.goto(url); pg.wait_for_selector('#boot.play', timeout=60000); pg.wait_for_timeout(300); pg.screenshot(path=str(out / 'a1.png'))
    pg.wait_for_selector('#boot.set'); pg.screenshot(path=str(out / 'a2.png'))
    pg.wait_for_selector('#boot', state='detached'); pg.wait_for_selector('#hint'); print('bienvenida, sin recorrido:', pg.is_visible('#hint'), not pg.is_visible('#tour'))
    pg.click('#hint [data-h=ok]')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(500)
    pg.click('#tools [data-act=insert]'); pg.wait_for_selector('#dlg #hint'); print('explica al primer toque:', pg.inner_text('#hint h3'))
    pg.screenshot(path=str(out / 'a3.png'))
    pg.click('#hint [data-h=ok]'); pg.click('#dlg [data-i=close]'); pg.click('#tools [data-act=insert]'); pg.wait_for_timeout(500); print('no repite:', not pg.is_visible('#hint'))
    pg.click('#dlg [data-i=close]')
    pg.click('#quick [data-act=help]'); pg.wait_for_selector('#dlg details'); pg.click('#dlg summary >> nth=0'); pg.screenshot(path=str(out / 'a4.png'))
    pg.click('#dlg [data-h=tour]'); print('recorrido desde la guía:', pg.is_visible('#tour .tip')); c.close()
    # funciones
    c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, accept_downloads=True)
    c.add_init_script("try { localStorage.candilTour = 'off' } catch {}")
    pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e) + ' | ' + (e.stack or '')[:600]))
    pg.goto(url); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(400)
    ed = pg.locator('.ProseMirror')
    def ins(k):
        pg.click('#tools [data-act=insert]'); pg.click(f'#dlg [data-i="{k}"]')
    ed.click(); pg.keyboard.type('La carta llegó tarde.'); 
    pg.keyboard.press('Home'); pg.keyboard.press('Shift+End'); ins('comment'); pg.fill('#asktext', 'Revisar el arranque'); pg.click('#dlg [data-a=ok]')
    pg.keyboard.press('End'); pg.keyboard.press('Enter')
    ins('box:cancion'); pg.keyboard.type('[Do]Luz de [Sol]candil'); pg.click('#ctx [data-x=up]'); print('tono subido:', '[Do#]' in ed.inner_text() and '[Sol#]' in ed.inner_text(), pg.locator('.chord').count())
    pg.screenshot(path=str(out / 'b1.png'))
    pg.keyboard.press('Enter'); pg.keyboard.press('Enter'); print('salió del bloque:', pg.locator('#ctx').is_hidden())
    with pg.expect_file_chooser() as fc: ins('image')
    fc.value.set_files(str(out / 'foto.jpg')); pg.wait_for_selector('.ProseMirror img'); pg.click('.ProseMirror img'); pg.click('#ctx [data-x="size:m"]')
    print('imagen media:', pg.get_attribute('.ProseMirror img', 'data-size'))
    ed.locator(':scope > p').last.click(); ins('table'); pg.keyboard.type('Objeto'); pg.click('#ctx [data-x=row]'); print('tabla:', pg.locator('.ProseMirror tr').count())
    pg.screenshot(path=str(out / 'b2.png'))
    pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=comments]'); print('comentarios:', pg.locator('#dlg .comentario').count()); pg.click('#dlg [data-g=close]')
    pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=resume]'); pg.fill('#asktext', 'El mago abre la caja'); pg.click('#dlg [data-a=ok]'); print('nota:', pg.is_visible('#resume'))
    pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=find]'); pg.fill('#q', 'carta'); print('marcadas:', pg.locator('.found').count()); pg.click('#side [data-tab=""]'); print('  al cerrar:', pg.locator('.found').count())
    pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=pageview]'); pg.screenshot(path=str(out / 'b3.png'))
    print('vista de página:', not pg.is_visible('#tools'), ed.get_attribute('contenteditable')); pg.evaluate('window.candilBack()'); print('  atrás vuelve:', pg.is_visible('#tools'), ed.get_attribute('contenteditable'))
    for fmt in ['docx', 'pdf', 'epub']:
        pg.click('#tools [data-act=export]'); 
        with pg.expect_download(timeout=60000) as d: pg.click(f'#dlg [data-f={fmt}]') if pg.locator(f'#dlg [data-f={fmt}]').count() else pg.click(f'#dlg button:has-text("{fmt.upper()}")')
        d.value.save_as(str(out / f'e1.{fmt}')); pg.wait_for_timeout(300)
        if pg.locator('#dlg[open]').count(): pg.keyboard.press('Escape')
    for mode in ['book']:
        pg.click(f'#modes [data-mode-btn={mode}]'); pg.wait_for_timeout(900); pg.screenshot(path=str(out / 'b4.png'))
    c.close(); b.close()
for f in ['docx', 'epub']:
    z = zipfile.ZipFile(out / f'e1.{f}'); names = z.namelist(); print(f, 'imagen:', [n for n in names if 'jpg' in n or 'media/' in n][:2])
print('ERRORES:', errors or 'ninguno')
