# Biblioteca, editor de tapa e impresión
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'
url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
STUB = "window.printed=0;const d=Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype,'contentWindow');Object.defineProperty(HTMLIFrameElement.prototype,'contentWindow',{get(){return this.id==='printframe'?{focus(){},print(){window.printed++}}:d.get.call(this)}});"
with sync_playwright() as p:
    b = p.chromium.launch(channel='chromium')
    c = b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True); c.add_init_script(STUB); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    def new(kind, title, text, nth=0):
        pg.click(f'#library [data-blank={kind}] >> nth={nth}'); pg.click('#cover .skip'); pg.wait_for_timeout(300)
        pg.fill('#ptitle', title); pg.evaluate("document.querySelector('#app .ProseMirror').focus()")
        pg.click('.ProseMirror'); pg.keyboard.insert_text(text); pg.click('#app header [data-act=library]')
    long = 'El mago salió a escena sin saber que la noche iba a ser larga. ' * 40
    new('libro', 'El último truco', long, 0); new('libro', 'Cartas a Theo', long * 3, 1); new('guion', 'Función de Navidad', 'int. teatro', 0)
    new('cuaderno', 'Ideas de rutinas', 'Rutina del sobre lacrado.', 1); new('folios', 'Borrador del show', long, 0)
    pg.wait_for_timeout(400); pg.screenshot(path=out / 'L1-biblioteca.png')
    pg.click('#library [aria-label="Libro: El último truco"]'); pg.click('#cover [data-act=custom]')
    pg.fill('[data-v=subtitle]', 'Una novela de ilusiones'); pg.fill('[data-t=author]', 'Autor de prueba')
    pg.click('#dlg [data-color="#1d2b50"]'); pg.select_option('[data-v=finish]', 'cuero'); pg.select_option('[data-v=ink]', 'plata'); pg.select_option('[data-v=frame]', 'adorno'); pg.select_option('[data-v=font]', 'Playfair Display')
    pg.wait_for_timeout(400); pg.screenshot(path=out / 'L2-editor.png'); pg.click('#dlg [data-ok]'); pg.wait_for_timeout(300); pg.screenshot(path=out / 'L3-tapa.png')
    pg.click('#cover .skip'); pg.click('#app header [data-act=print]')
    def info():
        pg.wait_for_function("/hoja/.test(document.querySelector('#pinfo').textContent)", timeout=60000); return pg.inner_text('#pinfo')
    print('normal:', info()); pg.screenshot(path=out / 'L4-imprimir.png')
    for name, opts in [('folleto', {'layout': 'folleto', 'cover': 'color'}), ('dos', {'layout': 'dos', 'cover': 'titulo'}), ('una', {'layout': 'una', 'gutter': '12', 'spacing': '2.1', 'header': '1'})]:
        for k, v in opts.items():
            pg.evaluate("document.querySelector('#pinfo').textContent=''"); pg.select_option(f'[data-o={k}]', v)
        print(name, info())
        with pg.expect_download() as d: pg.click('#dlg [data-pdf]')
        d.value.save_as(out / f'print-{name}.pdf')
    pg.click('#dlg [data-print]'); pg.wait_for_timeout(1200); print('impresiones pedidas', pg.evaluate('window.printed'))
    pg.click('#dlg [data-x]')
    with pg.expect_download(timeout=60000) as d: pg.click('#app header [data-act=export]'); pg.click('#dlg [data-f=epub]')
    d.value.save_as(out / 'tapa.epub')
    pg.click('#app header [data-act=library]'); pg.click('#library [aria-label="Cuaderno: Ideas de rutinas"]'); pg.wait_for_timeout(200); pg.screenshot(path=out / 'L5-cuaderno-tapa.png')
    pg.click('#cover .front'); pg.wait_for_timeout(2300); pg.screenshot(path=out / 'L6-cuaderno.png')
    pg.click('[data-mode-btn=word]:visible'); pg.wait_for_timeout(400); pg.screenshot(path=out / 'L7-cuaderno-word.png')
    pg.click('#app header [data-act=library]'); pg.click('#library [data-lib].stack'); pg.wait_for_timeout(200); pg.screenshot(path=out / 'L8-folios.png')
    pg.click('#cover [data-act=remove]'); pg.click('#dlg [data-ok]'); print('pilas tras borrar', pg.locator('#library .stack[data-lib]').count())
    pg.reload(); pg.wait_for_selector('#library [data-lib]'); print('tras recargar', pg.locator('#library [data-lib]').count())
    m = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True).new_page(); m.on('pageerror', lambda e: errors.append(str(e)))
    m.goto(url); m.wait_for_selector('#library [data-blank]'); m.screenshot(path=out / 'L9-movil.png'); print('ancho móvil', m.evaluate('document.documentElement.scrollWidth'))
    b.close()
print('ERRORES:', errors or 'ninguno')
