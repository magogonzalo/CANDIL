# Tapa: título entero dentro del marco, nada superpuesto, en cinco tamaños y tres encuadernaciones
import pathlib
from playwright.sync_api import sync_playwright
import notour
url = pathlib.Path('dist/Candil.html').resolve().as_uri(); out = pathlib.Path('build/test'); errors = []
CHECK = """() => {
  const R = e => e.getBoundingClientRect(), bad = [], c = document.querySelector('#cover');
  const hit = (a, b) => Math.min(R(a).right, R(b).right) - Math.max(R(a).left, R(b).left) > 2 && Math.min(R(a).bottom, R(b).bottom) - Math.max(R(a).top, R(b).top) > 2;
  const hard = c.querySelector('.hard'), frame = c.querySelector('.front .frame');
  for (const e of c.querySelectorAll('.front h2,.front .sub,.front .who')) if (e.textContent) { const a = R(e), b = R(frame); if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1) bad.push('fuera del marco: ' + e.className + ' ' + e.textContent.slice(0, 20)); }
  for (const b of c.querySelectorAll('.coverbar button')) { if (hit(b, hard) || hit(b, c.querySelector('.openhint'))) bad.push('botón pisa: ' + b.textContent.trim()); const r = R(b); if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1) bad.push('botón fuera: ' + b.textContent.trim()); }
  if (hit(hard, c.querySelector('.openhint'))) bad.push('aviso pisa el libro');
  if (R(hard).top < 0 || R(hard).width < 90) bad.push('libro ' + Math.round(R(hard).width) + ' @' + Math.round(R(hard).top));
  return bad;
}"""
LONG = 'La extraordinaria y verdadera historia del mago que perdió su sombra en el puerto'
cases = [('El faro de Almagre', 'cuerina', 0, ''), ('Cartas desde la sal', 'antiguo', 1, 'Una novela'), ('Ilusión de medianoche', 'blanda', 8, ''), (LONG, 'cuerina', 5, 'Memorias de un ilusionista'), ('Supercalifragilisticoespialidoso', 'antiguo', 2, '')]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(360, 640), (390, 844), (844, 390), (800, 1280), (1280, 800)]:
        c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, device_scale_factor=2 if w == 390 else 1, screen={'width': w, 'height': h})
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0')
        for i, (title, binding, color, sub) in enumerate(cases):
            pg.click('#cover [data-act=custom]'); pg.fill('#dlg [data-t=title]', title); pg.fill('#dlg [data-t=author]', 'Autora de Prueba'); pg.fill('#dlg [data-v=subtitle]', sub)
            pg.select_option('#dlg [data-v=binding]', binding); pg.click(f'#dlg [data-color] >> nth={color}'); pg.click('#dlg [data-ok]'); pg.wait_for_timeout(500)
            r = pg.evaluate(CHECK)
            if r: print(w, h, title[:20], r)
            if w == 390 or (w == 844 and i == 3) or (w == 1280 and i == 0): pg.screenshot(path=out / f'T-{w}-{i}.png')
        print(w, h, 'revisado')
        if w == 390:
            pg.click('#cover [data-act=spin]'); pg.wait_for_timeout(500); pg.screenshot(path=out / 'T-3d.png'); pg.click('#book3d button')
            pg.click('#cover .front'); pg.wait_for_timeout(700); pg.screenshot(path=out / 'T-abre.png'); pg.wait_for_timeout(1500)
            if not pg.evaluate("document.querySelector('#cover').hidden"): errors.append('no se abrió')
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
