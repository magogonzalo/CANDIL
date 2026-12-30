# Ilustraciones y red de personajes: retratos y nombres sin pisarse, con y sin árbol
import pathlib
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').resolve().as_uri(); errors = []
CHECK = """() => {
  const bad = [], R = e => e.getBoundingClientRect(), svg = document.querySelector('#pro .tree svg'), nodes = [...svg.querySelectorAll(':scope>g')];
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  const parts = nodes.map(g => [R(g.querySelector(':scope>circle')), R(g.querySelector(':scope>rect'))]);
  parts.forEach((a, i) => parts.slice(i + 1).forEach((b, j) => a.some(x => b.some(y => hit(x, y))) && bad.push(`nodos ${i} y ${i + j + 1}`)));
  nodes.forEach(g => { const box = R(g.querySelector(':scope>rect')); for (const t of g.querySelectorAll('text')) { const r = R(t); if (r.left < box.left - 1 || r.right > box.right + 1) bad.push('nombre fuera: ' + t.textContent); } const s = R(svg), all = R(g); if (all.left < s.left - 1 || all.right > s.right + 1 || all.top < s.top - 1 || all.bottom > s.bottom + 1) bad.push('cortado'); });
  const p = document.querySelector('#pro'); if (p.scrollWidth > p.clientWidth + 1) bad.push('desborde');
  return [nodes.length, bad.slice(0, 6)];
}"""
NAMES = ['Martina Salvatierra', 'Lucas', 'Elena de los Santos Montenegro', 'El Conde', 'Supercalifragilisticoespialidoso', 'Ramona', 'Tomás', 'La viuda del faro']
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(360, 640), (390, 844), (1280, 800)]:
        c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, accept_downloads=True, device_scale_factor=2 if w == 390 else 1, screen={'width': w, 'height': h})
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'google' not in m.text and errors.append(m.text))
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(600)
        pg.click('#app [data-act=menu]'); pg.click('#menu [data-act=world]'); pg.wait_for_timeout(300)
        for i, name in enumerate(NAMES):
            pg.select_option('#pro [data-wd=new]', label='Secundario'); pg.wait_for_timeout(120); pg.fill('#pro details[open] [data-k=name]', name)
            if i < 6:
                pg.click('#pro details[open] [data-wd=gallery]'); pg.wait_for_timeout(200)
                if w == 390 and i == 0: pg.wait_for_timeout(800); pg.locator('#pro details[open] .gallery').scroll_into_view_if_needed(); pg.screenshot(path=out / 'R-galeria.png')
                g = pg.evaluate("""() => { const R = e => e.getBoundingClientRect(), k = [...document.querySelectorAll('#pro details[open] .gallery>*')]; let n = 0; k.forEach((a, i) => k.slice(i + 1).forEach(b => { if (Math.min(R(a).right, R(b).right) - Math.max(R(a).left, R(b).left) > 1 && Math.min(R(a).bottom, R(b).bottom) - Math.max(R(a).top, R(b).top) > 1) n++; })); return n; }""")
                if g: errors.append(f'{w} galería: {g} pisadas')
                pg.locator('#pro details[open] .gallery [data-wd=pick]').nth(i * 2 + (i % 2)).click(); pg.wait_for_timeout(150)
        pg.select_option('#pro [data-wd=new]', label='Ciudad o pueblo'); pg.wait_for_timeout(120); pg.fill('#pro details[open] [data-k=name]', 'Puerto Almagre')
        pg.evaluate("document.querySelectorAll('#pro details[open]').forEach(d => d.open = false); document.querySelector('#pro').scrollTop = 0"); pg.wait_for_timeout(600)
        if w == 390: pg.screenshot(path=out / 'R-fichas.png')
        pg.click('#pro [data-wd=relations]')
        def rel(a, t, b_): pg.select_option('#ra', label=a); pg.select_option('#rt', label=t); pg.select_option('#rb', label=b_); pg.click('#pro [data-wd=addrel]'); pg.wait_for_timeout(120)
        N = NAMES
        rel(N[0], 'es amigo de', N[1]); rel(N[0], 'es enemigo de', N[3]); rel(N[0], 'ama a', N[1]); rel(N[2], 'conoce a', N[4]); rel(N[3], 'trabaja para', N[5]); rel(N[6], 'es pareja de', N[7]); rel(N[4], 'conoce a', 'Puerto Almagre'); rel(N[1], 'es enemigo de', N[6]); rel(N[5], 'es amigo de', N[0])
        pg.wait_for_timeout(500); print(w, 'círculo', pg.evaluate(CHECK))
        if w in (390, 1280): pg.locator('#pro .tree').scroll_into_view_if_needed(); pg.screenshot(path=out / f'R-circulo-{w}.png')
        rel(N[2], 'es padre o madre de', N[0]); rel(N[2], 'es padre o madre de', N[1]); pg.wait_for_timeout(500); print(w, 'árbol', pg.evaluate(CHECK))
        if w == 390:
            pg.locator('#pro .tree').scroll_into_view_if_needed(); pg.screenshot(path=out / 'R-arbol.png')
            with pg.expect_download() as d: pg.click('#pro [data-wd=png]')
            d.value.save_as(out / 'R-red.png')
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
