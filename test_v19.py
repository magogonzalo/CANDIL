# Etapa 7: temas, sonido, fondo, tamaño, menú y bloqueo
import pathlib, wave, struct, math
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
w = wave.open(str(out / 'tema.wav'), 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b''.join(struct.pack('<h', int(9000 * math.sin(i / 3))) for i in range(8000))); w.close()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True); pg = c.new_page(); pg.set_default_timeout(12000)
    pg.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(2500); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
    shot = lambda n: pg.screenshot(path=str(out / f'q{n}.png'))
    openm = lambda: (pg.click('#app [data-act=menu]'), pg.wait_for_timeout(200))
    openm(); print('grupos:', pg.locator('#menu section').count(), '| visibles:', pg.locator('#menu section [data-act]:visible').count()); shot(1)
    pg.fill('#menusearch', 'calend'); print('busca:', pg.locator('#menu section [data-act]:visible').all_inner_texts()); pg.click('#menu section [data-act=calendar]'); pg.click('#pro [data-close]')
    openm(); print('recientes:', pg.locator('#recent button').all_inner_texts()); pg.click('#menu .grp >> text=La app'); pg.click('#menu section [data-act=look]'); pg.wait_for_timeout(500)
    print('temas:', pg.locator('#pro .themes button').count(), '| sonidos:', pg.locator('#pro [data-lf=ambient] option').count() - 2); shot(2)
    pg.click('#pro [data-id="Noche"]'); pg.wait_for_timeout(300); print('oscuro:', pg.evaluate('document.documentElement.dataset.dark')); shot(3); pg.click('#pro [data-id="Océano"]'); pg.wait_for_timeout(200)
    for k in ['tormenta', 'buho', 'rio', 'viento', 'bosque', 'cueva', 'tren', 'cafe', 'reloj', 'piano', 'caja', 'cuerdas', 'cuencos', 'guitarra', 'silencio']: pg.select_option('#pro [data-lf=ambient]', k); pg.wait_for_timeout(250)
    pg.set_input_files('#pro [data-lf=music]', str(out / 'tema.wav')); pg.wait_for_timeout(600); print('música propia:', pg.input_value('#pro [data-lf=ambient]'))
    pg.set_input_files('#pro [data-lf=bg]', str(out / 'cara.png')); pg.wait_for_timeout(600); print('fondo:', pg.locator('#focusbg img').count())
    pg.check('#pro [data-lf=calm]'); pg.click('#pro [data-lk=setpin]')
    def pin(s):
        for ch in s: pg.click(f'#lock [data-n="{ch}"]')
        pg.click('#lock [data-n=ok]'); pg.wait_for_timeout(200)
    pin('1234'); pin('1234'); print('bloqueo:', pg.locator('#pro [data-lk=locknow]').count()); pg.click('#pro [data-close]')
    pg.click('#app [data-mode-btn=focus] >> nth=0') if pg.locator('#app [data-mode-btn=focus]:visible').count() else pg.keyboard.press('Alt+2'); pg.wait_for_timeout(600); shot(4); pg.keyboard.press('Alt+1')
    pg.wait_for_timeout(1200); pg.reload(); pg.wait_for_selector('#lock:not([hidden])'); shot(5); pin('1111'); print('mal:', pg.inner_text('#lock small')); pin('1234'); print('abre:', pg.locator('#lock').is_hidden(), '| tema:', pg.evaluate("document.documentElement.style.getPropertyValue('--carriage')"), '| calma:', pg.evaluate("document.body.classList.contains('calm')"))
    b.close()
print('ERRORES:', errors or 'ninguno')
