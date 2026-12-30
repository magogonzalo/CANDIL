# Luz nueva, estudio de la máquina, ambientes y puntuación inteligente
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(300); pg.click('.ProseMirror')
    pg.keyboard.type('La primera vez que me vio dijo "no puede ser"... y se quedó mirando la baraja -- sin tocarla.')
    print('puntuación:', pg.inner_text('.ProseMirror'))
    pg.click('[data-mode-btn=focus]:visible'); pg.wait_for_timeout(900); pg.screenshot(path=out / 'X1.png')
    pg.click('#quick .q-studio'); pg.wait_for_timeout(600); pg.screenshot(path=out / 'X2.png')
    pg.click('#studio [data-val=agata]'); pg.click('#studio [data-t=varilla]'); pg.click('#studio [data-val=oro]'); pg.click('#studio [data-t=hoja]'); pg.wait_for_timeout(300); pg.screenshot(path=out / 'X3.png')
    pg.click('#studio [data-val=enredadera]'); pg.click('#studio [data-t=luz]'); pg.fill('#studio [data-k=warm]', '95'); pg.select_option('#studio [data-k=ambient]', 'lluvia'); pg.wait_for_timeout(400); pg.screenshot(path=out / 'X4.png')
    for a in ['chimenea', 'grillos', 'mar', 'silencio', 'lluvia']: pg.select_option('#studio [data-k=ambient]', a); pg.wait_for_timeout(200)
    pg.evaluate('window.candilBack()'); pg.wait_for_timeout(500); pg.screenshot(path=out / 'X5.png'); print('sigue en concentración:', pg.get_attribute('body', 'data-mode'), not pg.is_visible('#studio'))
    pg.click('#quick .q-studio'); pg.select_option('#studio [data-k=mood]', 'noche'); pg.click('#studio [data-toggle=dim]'); pg.click('#studio [data-close]'); pg.click('.ProseMirror'); pg.keyboard.press('End'); pg.keyboard.press('Enter'); pg.keyboard.type('Otra noche más.'); pg.wait_for_timeout(600); pg.screenshot(path=out / 'X6.png')
    pg.wait_for_timeout(900); pg.reload(); pg.wait_for_selector('#library [data-lib]'); print('persiste:', pg.evaluate("[document.body.dataset.frame, getComputedStyle(document.documentElement).getPropertyValue('--rod').slice(0,40)]"))
    b.close()
print('ERRORES:', errors or 'ninguno')
