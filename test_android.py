# Simula el puente nativo de Android para probar el acceso a Drive con código
import pathlib
from playwright.sync_api import sync_playwright
import notour
url = (pathlib.Path(__file__).parent / 'dist' / 'Candil.html').as_uri()
BRIDGE = """
window.log=[]; let polls=0, files=[];
window.CandilAndroid={hideKeyboard(){},showKeyboard(){},openUrl(u){log.push('abre '+u)},saveFile(n){log.push('guarda '+n)},
 http(id,method,u,h,body){ let s=200, r={};
  if(u.endsWith('/device/code')) r={user_code:'ABCD-EFGH',verification_url:'https://www.google.com/device',device_code:'d',interval:1,expires_in:60};
  else if(u.endsWith('/token')){ if(++polls<3){s=428;r={error:'authorization_pending'}} else r={access_token:'a',refresh_token:'r',expires_in:3600} }
  else if(u.includes('/upload/')){ log.push('sube'); r={id:'f1',modifiedTime:'2026-01-01'} }
  else if(method==='POST') r={id:'folder'}; else r={files:[]};
  setTimeout(()=>window.candilHttp(id,s,JSON.stringify(r)),20); }};
"""
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True)
    c.add_init_script(BRIDGE); pg = c.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(url); pg.wait_for_selector('.ProseMirror'); pg.click('[data-act=closelib]'); pg.click('.ProseMirror'); pg.keyboard.type('Hola desde Android, esto es una prueva.')
    pg.click('#cloud'); [pg.click(f'#side summary >> nth={i}') for i in (0, 1)]; pg.fill('[data-s=gAndroid]', 'x.apps.googleusercontent.com'); pg.fill('[data-s=gSecret]', 'secreto')
    pg.click('[data-drive=connect]'); pg.wait_for_selector('.code'); print('código', pg.inner_text('.code')); pg.click('#dlg [data-go]')
    pg.wait_for_function("document.querySelector('#cloud').textContent.includes('al día')"); print(pg.evaluate('log'))
    pg.wait_for_selector('.iss', timeout=20000); print('corrector en file://', pg.locator('.iss').all_inner_texts())
    pg.click('#side [data-tab=""]'); pg.click('[data-act=export] >> visible=true'); pg.click('#dlg [data-f=epub]'); pg.wait_for_timeout(1500); print(pg.evaluate('log.slice(-1)'))
    pg.click('[data-act=print] >> visible=true'); pg.wait_for_function("/hoja/.test(document.querySelector('#pinfo').textContent)"); pg.evaluate("void (window.CandilAndroid.printPdf=(n,d)=>log.push('imprime '+n+' '+d.slice(0,5)))"); pg.click('#dlg [data-print]'); print(pg.evaluate('log.slice(-1)'))
    print('ERRORES:', errors or 'ninguno')
    b.close()
