# Inicio: ningún título se sale de su hueco y ningún bloque se superpone, en cuatro tamaños
import pathlib, json
from playwright.sync_api import sync_playwright
import notour
url = (pathlib.Path('dist/Candil.html').resolve()).as_uri(); out = pathlib.Path('build/test'); out.mkdir(parents=True, exist_ok=True)
errors = []
CHECK = """() => {
  const R = e => e.getBoundingClientRect(), bad = [];
  const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  for (const box of document.querySelectorAll('#library .plate')) {
    const t = box.firstElementChild;
    if (!inside(R(t), R(box))) bad.push('fuera: ' + t.textContent.slice(0, 30));
    if (!inside(R(box), R(box.parentElement))) bad.push('hueco fuera: ' + t.textContent.slice(0, 30));
    const mark = box.parentElement.querySelector('.mark');
    if (mark && mark.textContent !== '' && R(mark).top < R(box).bottom - 2) bad.push('adorno pisa: ' + t.textContent.slice(0, 30));
  }
  const groups = ['.libbrand .brand, #quick .switch, #quick .q-help', '#desk .resume, #desk .today, #desk .search, #library section', '#library .libhead button', '#library .shelf .spine', '.resume .bk, .resume .rtext', '.today li'];
  for (const g of groups) {
    const els = [...document.querySelectorAll(g)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed' || e.closest('#quick'));
    els.forEach((a, i) => els.slice(i + 1).forEach(b => {
      const x = Math.min(R(a).right, R(b).right) - Math.max(R(a).left, R(b).left), y = Math.min(R(a).bottom, R(b).bottom) - Math.max(R(a).top, R(b).top);
      if (x > 2 && y > 2 && !(g.includes('spine') && x < 6)) bad.push(`pisan ${g.slice(0, 24)}: ${a.textContent.trim().slice(0, 16)} / ${b.textContent.trim().slice(0, 16)}`);
    }));
  }
  const lib = document.querySelector('#library');
  if (lib.scrollWidth > lib.clientWidth + 1) bad.push('desborde horizontal ' + (lib.scrollWidth - lib.clientWidth));
  return bad.slice(0, 12);
}"""
titles = [('El faro de Almagre', 'cuerina'), ('Cartas desde la sal', 'antiguo'), ('Ilusión de medianoche', 'blanda'), ('La extraordinaria y verdadera historia del mago que perdió su sombra en el puerto', 'cuerina'), ('Supercalifragilisticoespialidoso', 'blanda')]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, mobile in [(360, 640, True), (390, 844, True), (800, 1280, True), (1280, 800, True)]:
        c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if w == 390 else 1, screen={'width': w, 'height': h})
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(1200)
        print(w, h, 'vacío', pg.evaluate(CHECK))
        for i, (title, binding) in enumerate(titles):
            pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover [data-act=custom]')
            pg.fill('#dlg [data-t=title]', title); pg.fill('#dlg [data-t=author]', 'Autora de Prueba'); pg.select_option('#dlg [data-v=binding]', binding); pg.click(f'#dlg [data-color] >> nth={[0, 6, 1, 5, 8][i]}')
            if i == 0 and w == 390: pg.wait_for_timeout(400); pg.screenshot(path=out / 'I-tapa.png')
            pg.click('#dlg [data-ok]'); pg.click('#cover .skip'); pg.wait_for_timeout(500); pg.click('.ProseMirror'); pg.keyboard.type('Había una vez un mago. ' * 3)
            pg.click('#app header [data-act=library]'); pg.wait_for_selector('#library', state='visible')
        pg.wait_for_timeout(1200)
        print(w, h, 'con libros', pg.evaluate(CHECK))
        pg.screenshot(path=out / f'I-{w}.png')
        if w == 390:
            pg.evaluate("document.querySelector('#library').scrollTop = 9999"); pg.wait_for_timeout(300); pg.screenshot(path=out / 'I-390-fin.png')
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
