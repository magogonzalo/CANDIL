# Interruptor de modo oscuro, ayuda flotante y «Continuar con Google»
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
BRIDGE = """window.log=[];window.fail='';window.CandilAndroid={hideKeyboard(){},showKeyboard(){},keepAwake(){},backupFile(){},fullscreen(){},exit(){},saveFile(){},openUrl(){},
googleToken(i){log.push('token '+i);setTimeout(()=>window.candilToken(window.fail?'':'ABC',window.fail),50)},googleSignOut(){log.push('fuera')},
http(id,m,u,h,b){log.push(m+' '+JSON.parse(h).Authorization);let r={files:[]};if(m!=='GET')r={id:'x'+Math.random(),modifiedTime:'2026-12-23T10:00:00Z'};setTimeout(()=>window.candilHttp(id,200,JSON.stringify(r)),10)}};"""
with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True); c.add_init_script(BRIDGE); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    see = lambda: {k: pg.is_visible(f'#quick {s}') for k, s in [('oscuro', '.switch'), ('ayuda', '.q-help'), ('Aa', '.q-format'), ('disquete', '.floppy')]}
    print('biblioteca', see()); pg.screenshot(path=out / 'W1.png')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror'); pg.keyboard.type('Hola desde el puerto.')
    print('word', see()); pg.screenshot(path=out / 'W2.png')
    pg.click('#quick .switch'); pg.wait_for_timeout(300); print('oscuro', pg.get_attribute('html', 'data-dark'), pg.get_attribute('#quick .switch', 'aria-checked')); pg.screenshot(path=out / 'W3.png')
    pg.click('#quick .switch'); print('claro', repr(pg.get_attribute('html', 'data-dark')))
    for m in ['focus', 'manu', 'book']:
        pg.click(f'[data-mode-btn={m}]:visible'); pg.wait_for_timeout(600); print(m, see())
        pg.evaluate("window.candilBack()") if m == 'focus' else pg.click('[data-mode-btn=word]:visible') if m == 'book' else None
        if m == 'manu': pg.evaluate("document.querySelector('[data-mode-btn=word]').click()")
        pg.wait_for_timeout(400)
    pg.click('#app header [data-act=cloud]'); pg.wait_for_timeout(900)
    print('Google:', pg.inner_text('#cloud'), pg.evaluate("[log.find(x=>x.startsWith('token')), log.find(x=>x.startsWith('POST'))]"))
    pg.click('#tools [data-act=panel]'); pg.click('#side [data-tab=ajustes]'); pg.click('#side details summary >> nth=0'); pg.locator('#side [data-drive=off]').scroll_into_view_if_needed(); pg.screenshot(path=out / 'W4.png')
    pg.click('#side [data-drive=off]'); print('desconectado', 'fuera' in pg.evaluate('log'), pg.inner_text('#side [data-drive=connect]'))
    pg.evaluate("window.fail='UNREGISTERED_ON_API_CONSOLE'"); pg.click('#side [data-drive=connect]'); pg.wait_for_timeout(400); print('sin registrar:', pg.inner_text('#toast'))
    d = b.new_context(viewport={'width': 1280, 'height': 800}).new_page(); d.on('pageerror', lambda e: errors.append(str(e)))
    d.goto(url); d.wait_for_selector('#library [data-blank]'); d.click('#library [data-blank=libro] >> nth=0'); d.click('#cover .skip'); d.wait_for_timeout(300); d.screenshot(path=out / 'W5.png')
    d.click('#app header [data-act=cloud]'); d.wait_for_timeout(400); print('pc sin identificador abre ajustes:', d.is_visible('#side [data-drive=connect]'))
    b.close()
print('ERRORES:', errors or 'ninguno')
