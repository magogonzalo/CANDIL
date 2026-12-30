# Panel de formato, disquete, pasos de «atrás», concentración limpia y exportación
import pathlib, zipfile, re
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
BRIDGE = "window.log=[];window.CandilAndroid={hideKeyboard(){log.push('oculta')},showKeyboard(){},keepAwake(){},backupFile(){},fullscreen(v){log.push('pantalla '+v)},exit(){log.push('salió')},saveFile(n,m,d){log.push('guarda '+n);window.last=d},openUrl(){},http(){}};"
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    c.add_init_script(BRIDGE); pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    back = lambda: (pg.evaluate('window.candilBack()'), pg.wait_for_timeout(250))[0]
    state = lambda: 'cartel' if pg.is_visible('#dlg') else 'biblioteca' if pg.is_visible('#library') else 'texto:' + pg.get_attribute('body', 'data-mode')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror')
    back(); print('sin escribir, atrás ->', state()); print('otra vez sale', back() is False)
    pg.locator('#library [data-lib]').first.click(); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror')
    pg.keyboard.type('Historia del After'); back(); print('escribiendo, atrás ->', state()); back()
    pg.click('#app header [data-act=quicksave]'); back(); print('tras disquete, atrás ->', state())
    pg.locator('#library [data-lib]').first.click(); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror'); pg.keyboard.press('Control+End')
    sheet = lambda cmd: (pg.click(f'#sheet [data-c="{cmd}"]'), pg.wait_for_timeout(80))
    pg.keyboard.press('Enter'); pg.keyboard.type('Salimos a bailar CUMBIA.'); pg.keyboard.press('Enter'); pg.keyboard.type('Primer punto')
    pg.click('#app header [data-act=format]'); pg.wait_for_timeout(300); pg.screenshot(path=out / 'F1-panel.png')
    sheet('list:num'); sheet('list:circle'); sheet('list:none')
    pg.evaluate("""()=>{const p=document.querySelectorAll('.ProseMirror p')[1];const r=document.createRange();r.selectNodeContents(p);getSelection().removeAllRanges();getSelection().addRange(r)}"""); pg.wait_for_timeout(200)
    for cmd in ['bold', 'vert:super', 'vert:super', 'color:#c00000', 'mark:#ffff00', 'size:1', 'align:center', 'view:fuentemas', 'caps:small', 'line:wavy', 'ink:#00b0f0']: sheet(cmd)
    pg.screenshot(path=out / 'F2-estilo-fuente.png'); sheet('view:'); sheet('view:estilo'); pg.screenshot(path=out / 'F3-estilos.png'); sheet('view:')
    sheet('view:color'); pg.screenshot(path=out / 'F4-colores.png'); sheet('view:')
    sheet('copy'); sheet('view:espacio'); sheet('lh:2'); sheet('view:'); sheet('view:parrafo'); sheet('indent:1'); sheet('view:'); sheet('cols:2'); sheet('cols:1')
    pg.click('.ProseMirror p >> nth=0'); pg.wait_for_timeout(150); sheet('style:h1')
    for t in ['insertar', 'ver', 'revisar']: sheet('tab:' + t); pg.screenshot(path=out / f'F5-{t}.png')
    print('atrás cierra panel ->', back() and None, pg.is_visible('#sheet'))
    html = pg.inner_html('.ProseMirror'); print('h1', '<h1' in html, 'sangría', 'data-ind="1"' in html, 'doble', 'data-lh="2"' in html, 'ondulado', 'data-line="wavy"' in html)
    pg.screenshot(path=out / 'F6-texto.png')
    def export(kind):
        pg.click('#app [data-act=export] >> visible=true'); pg.click(f'#dlg [data-f={kind}]'); pg.wait_for_function(f"log.some(l=>l.endsWith('.{kind}'))", timeout=60000); pg.wait_for_timeout(300)
        import base64; path = out / f'fmt.{kind}'; path.write_bytes(base64.b64decode(pg.evaluate('last'))); return path
    x = zipfile.ZipFile(export('docx')).read('word/document.xml').decode()
    print('docx', {k: (v in x) for k, v in {'color': 'C00000', 'resaltado': 'FFFF00', 'ondulado': 'w:val="wave"', 'versalitas': 'w:smallCaps', 'centrado': 'w:val="center"', 'doble': 'w:line="480"'}.items()})
    print('pdf', export('pdf').stat().st_size > 1000)
    e = zipfile.ZipFile(export('epub')).read('OEBPS/c1.xhtml').decode(); print('epub', 'color:#c00000' in e, 'small-caps' in e)
    back(); print('atrás con cambios ->', state()); back()
    # concentración: solo la máquina de escribir
    pg.click('[data-mode-btn=focus]:visible'); pg.wait_for_timeout(700); pg.screenshot(path=out / 'F7-foco.png')
    print('foco: barra', pg.is_visible('#fbar'), 'disquete', pg.is_visible('#quick .floppy'))
    back(); print('atrás en foco ->', state(), pg.evaluate("log.filter(l=>l.startsWith('pantalla')).slice(-2)"))
    pg.click('[data-mode-btn=manu]:visible'); pg.wait_for_timeout(700); pg.click('#quick [data-act=format]'); pg.wait_for_timeout(400); pg.screenshot(path=out / 'F8-manu-panel.png'); back()
    pg.screenshot(path=out / 'F9-manu.png')
    d = b.new_context(viewport={'width': 1280, 'height': 800}).new_page(); d.on('pageerror', lambda e: errors.append(str(e)))
    d.goto(url); d.wait_for_selector('#library [data-blank]'); d.click('#library [data-blank=libro] >> nth=0'); d.click('#cover .skip'); d.wait_for_timeout(300); d.click('.ProseMirror'); d.keyboard.type('En el ordenador.')
    d.click('#app header [data-act=format]'); d.wait_for_timeout(300); d.screenshot(path=out / 'F10-pc.png'); d.keyboard.press('Escape'); print('Esc cierra panel', not d.is_visible('#sheet'))
    b.close()
print('ERRORES:', errors or 'ninguno')
