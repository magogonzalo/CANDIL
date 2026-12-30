# Pluma, tablero, escenario, lectura, dictado y copias
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'
url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
FAKE = """
window.said=[];
Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],speak(u){said.push([u.text,u.pitch]);setTimeout(()=>u.onend&&u.onend(),250)},cancel(){}}});
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.rec=this}abort(){}};
window.hear=t=>{const r=[{transcript:t}];r.isFinal=true;window.rec.onresult({resultIndex:0,results:[r]})};
"""
import functools, builtins
print = functools.partial(builtins.print, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chromium')
    c = b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True); c.add_init_script(FAKE); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror')
    pg.click('[data-mode-btn=manu]:visible'); pg.wait_for_timeout(900)
    pg.keyboard.type('Para Theo: si encuentras esta nota, no', delay=70); pg.screenshot(path=out / 'P1-escribiendo.png')
    for i in range(5):
        pg.keyboard.type('s', delay=0); pg.wait_for_timeout(60); pg.screenshot(path=out / f'P-f{i}.png', clip={'x': 300, 'y': 250, 'width': 700, 'height': 320})
    pg.wait_for_timeout(2500); pg.screenshot(path=out / 'P2-quieta.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(110); pg.screenshot(path=out / 'P3-salto.png')
    pg.keyboard.type('vuelvas a la casa', delay=50); pg.click('#fbar [data-act=sound]')
    pg.select_option('#candlesel', 'derecha'); pg.wait_for_timeout(1400); pg.screenshot(path=out / 'P4-vela-derecha.png')
    pg.click('[data-mode-btn=word]:visible'); pg.wait_for_timeout(400)

    # lectura y dictado
    pg.click('#tools [data-act=read]'); pg.wait_for_timeout(120); pg.screenshot(path=out / 'V1-leer.png'); pg.wait_for_timeout(1500)
    print('leído', pg.evaluate('said.map(s=>s[0])'), 'activo', pg.is_visible('#voice'))
    pg.click('.ProseMirror'); pg.keyboard.press('Control+End'); pg.keyboard.press('Enter'); pg.click('#tools [data-act=dictate]')
    for t in ['el mago salió punto y seguido nadie aplaudió punto', 'abre interrogación me ven cierra interrogación', 'punto y aparte', 'un punto de vista coma']:
        pg.evaluate('t=>hear(t)', t)
    pg.screenshot(path=out / 'V2-dictar.png'); pg.click('#voice [data-v=stop]')
    print('dictado', pg.inner_text('.ProseMirror').split('\n')[-3:])

    # copias
    pg.wait_for_timeout(5000); pg.click('#app header [data-act=library]'); pg.click('#library [data-act=backups]'); pg.wait_for_selector('#dlg [data-day]'); pg.screenshot(path=out / 'C1-copias.png')
    pg.click('#dlg [data-day]'); pg.click('#dlg [data-i] >> nth=0'); pg.wait_for_timeout(400); print('recuperado', pg.locator('#library [data-lib]').evaluate_all("e=>e.map(x=>x.ariaLabel)"))

    # guion: tablero y escenario
    pg.click('#library [data-blank=guion]'); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror')
    def line(t, tab=0):
        for i in range(tab): pg.keyboard.press('Tab')
        pg.keyboard.type(t); pg.keyboard.press('Enter')
    line('INT. TEATRO - NOCHE'); line('Se abre el telón.'); line('Mago', 1); line('Buenas noches. ¿Quién quiere elegir una carta?'); line('Ana', 0); line('Yo.')
    for i, name in enumerate(['EXT. CALLE - DÍA', 'INT. CAMERINO']):
        pg.select_option('#element', 'scene'); pg.click('.ProseMirror p >> nth=-1')
        line(name); line('Acción de la escena.')
    pg.click('#tools [data-act=board]'); heads = lambda: pg.locator('#board .index h3').all_inner_texts()
    print('tarjetas', heads())
    pg.fill('#board .index textarea >> nth=0', 'Arranca el show'); pg.select_option('#board .index select >> nth=2', 'Terminado')
    g = pg.locator('#board .grip >> nth=2').bounding_box(); t = pg.locator('#board .index >> nth=0').bounding_box()
    pg.mouse.move(g['x'] + 40, g['y'] + 10); pg.mouse.down(); pg.mouse.move(t['x'] + 30, t['y'] + 80, steps=8); pg.screenshot(path=out / 'B1-arrastre.png'); pg.mouse.up()
    print('tras arrastrar', heads()); pg.click('#board .index >> nth=0 >> [data-step="1"]'); print('tras botón', heads(), pg.locator('#board textarea').evaluate_all('e=>e.map(x=>x.value)'))
    pg.screenshot(path=out / 'B2-tablero.png'); pg.click('#board [data-new]'); print('nueva', len(heads()))
    pg.click('#board .index >> nth=1 >> [data-open]'); pg.wait_for_timeout(300); pg.keyboard.type(' X'); print('abre en', [l for l in pg.inner_text('.ProseMirror').split('\n') if ' X' in l])
    pg.keyboard.press('Control+Home'); pg.evaluate('said.length=0'); pg.click('#tools [data-act=read]'); pg.wait_for_timeout(5000); print('tonos', sorted(set(x[1] for x in pg.evaluate('said')))); pg.is_visible('#voice') and pg.click('#voice [data-v=stop]')
    pg.click('#tools [data-act=stage]'); pg.select_option('#stage [data-s=scope]', 'all'); pg.select_option('#stage [data-s=me]', 'MAGO'); pg.screenshot(path=out / 'S1-escenario.png')
    for i in range(6): pg.click('#stage [data-s=faster]')
    pg.keyboard.press(' '); pg.wait_for_timeout(2500); print('escenario avanza', pg.evaluate("document.querySelector('#stage .view').scrollTop"), pg.inner_text('#stage time'))
    pg.keyboard.press(' '); y = pg.evaluate("document.querySelector('#stage .view').scrollTop"); pg.keyboard.press('PageDown'); print('pedal', pg.evaluate("document.querySelector('#stage .view').scrollTop") - y)
    pg.click('#stage [data-s=mirror]'); pg.screenshot(path=out / 'S2-espejo.png'); pg.keyboard.press('Escape'); print('cerrado', not pg.is_visible('#stage'))
    pg.reload(); pg.wait_for_selector('#library [data-lib]'); print('tras recargar', pg.locator('#library [data-lib]').count())

    m = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True)
    m.add_init_script("""window.log=[];window.CandilAndroid={hideKeyboard(){},showKeyboard(){},keepAwake(v){log.push('despierto '+v)},backupFile(n,t){log.push('copia '+n+' '+t.length)},
      speak(id,text){log.push('voz '+text);setTimeout(()=>candilSpoke(id,true),100)},stopSpeaking(){},listen(l){log.push('oye '+l);setTimeout(()=>candilHeard('hola desde el teléfono punto',true,null),100)},stopListening(){},saveFile(){},openUrl(){},http(){}};""")
    q = m.new_page(); q.on('pageerror', lambda e: errors.append(str(e))); q.goto(url); q.wait_for_selector('#library [data-blank]'); q.screenshot(path=out / 'M0.png')
    q.click('#library [data-blank=libro] >> nth=0'); q.click('#cover .skip'); q.wait_for_timeout(300); q.click('.ProseMirror')
    q.locator('#tools [data-act=dictate]').click(); q.wait_for_timeout(400); q.click('#voice [data-v=stop]')
    q.locator('#tools [data-act=read]').click(); q.wait_for_timeout(500)
    q.locator('#tools [data-act=stage]').click(); q.screenshot(path=out / 'M1-escenario.png'); q.click('#stage [data-s=close]')
    q.locator('#tools [data-act=board]').click(); q.screenshot(path=out / 'M2-tablero.png'); q.click('#board [data-close]')
    q.click('[data-mode-btn=manu]:visible'); q.wait_for_timeout(600); q.keyboard.type(' escribo a mano', delay=60); q.screenshot(path=out / 'M3-manu.png')
    q.wait_for_timeout(5000); print(q.evaluate('log'), 'ancho', q.evaluate('document.documentElement.scrollWidth'))
    b.close()
print('ERRORES:', errors or 'ninguno')
