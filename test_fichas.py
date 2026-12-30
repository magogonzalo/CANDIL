# Fichas: hornacinas sin pisarse, nombre dentro de su tarjeta, en cuatro tamaños
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').resolve().as_uri(); errors = []
CHECK = """() => {
  const R = e => e.getBoundingClientRect(), bad = [], cards = [...document.querySelectorAll('#wlist .entry')];
  const hit = (a, b) => Math.min(R(a).right, R(b).right) - Math.max(R(a).left, R(b).left) > 2 && Math.min(R(a).bottom, R(b).bottom) - Math.max(R(a).top, R(b).top) > 2;
  const inside = (a, b) => R(a).left >= R(b).left - 1 && R(a).right <= R(b).right + 1 && R(a).top >= R(b).top - 1 && R(a).bottom <= R(b).bottom + 1;
  cards.forEach((a, i) => {
    cards.slice(i + 1).forEach(b => hit(a, b) && bad.push('tarjetas'));
    for (const e of a.querySelectorAll(a.open ? 'summary *:not(svg *), .fbody :is(input,textarea,button,.filebtn)' : 'summary>*')) if (e.offsetParent && !inside(e, a) && !e.closest('.wtable')) bad.push('fuera: ' + e.tagName + ' ' + e.textContent.slice(0, 20));
    const f = [...a.querySelectorAll('.fbody>*')].filter(e => e.offsetParent);
    f.forEach((x, j) => f.slice(j + 1).forEach(y => hit(x, y) && bad.push('campos: ' + x.textContent.slice(0, 16))));
  });
  const p = document.querySelector('#pro'); if (p.scrollWidth > p.clientWidth + 1) bad.push('desborde ' + (p.scrollWidth - p.clientWidth));
  return [...new Set(bad)].slice(0, 8);
}"""
NAMES = [('Protagonista', 'Martina Salvatierra'), ('Antagonista', 'El Conde'), ('Ciudad o pueblo', 'Puerto Almagre'), ('Artefacto mágico', 'La llave de latón'), ('Sistema de magia', 'Reglas de la sombra'), ('Familia', 'Los Valdés'), ('Rutina de magia', 'La carta viajera'), ('Tema', 'Supercalifragilisticoespialidoso y el nombre larguísimo que no acaba nunca')]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(360, 640), (390, 844), (800, 1280), (1280, 800)]:
        c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, device_scale_factor=2 if w == 390 else 1, screen={'width': w, 'height': h})
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
        pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=world]'); pg.wait_for_timeout(300)
        for tpl, name in NAMES:
            pg.select_option('#pro [data-wd=new]', label=tpl); pg.wait_for_timeout(150); pg.fill('#pro details[open] [data-k=name]', name)
        pg.click('#pro details[open] summary'); pg.click('#pro [data-wd=world]') if pg.locator('#pro [data-wd=world]').count() else None
        first = pg.locator('#wlist .entry', has_text='Martina').first; first.locator('summary').click(); pg.wait_for_timeout(200)
        pg.set_input_files('#pro details[open] [data-photo]', str(out / 'cara.png')); pg.wait_for_timeout(700)
        print(w, h, 'abierta', pg.evaluate(CHECK))
        if w == 390: pg.screenshot(path=out / 'F-abierta.png')
        pg.locator('#pro details[open] summary').click(); pg.evaluate("document.querySelector('#pro').scrollTop = 0"); pg.wait_for_timeout(300)
        print(w, h, 'galería', pg.evaluate(CHECK))
        if w in (390, 1280): pg.screenshot(path=out / f'F-{w}.png')
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
