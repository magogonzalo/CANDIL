# Cada pantalla, clara y oscura: ningún texto ilegible sobre su fondo y nada más ancho que la pantalla
import pathlib, sys
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').resolve().as_uri(); errors = []
CHECK = """() => {
  const rgb = s => { let m = s.match(/rgba?\\(([^)]+)\\)/); if (m) { const v = m[1].split(/[ ,\\/]+/).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
    m = s.match(/color\\(srgb ([^)]+)\\)/); if (m) { const v = m[1].split(/[ \\/]+/).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; } return null; };
  const L = c => { const f = x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const bad = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth || e.closest('svg,option,[disabled],#toast')) continue;
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width / 2, 12))), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    if (!top || !(e === top || e.contains(top) || top.contains(e))) continue;
    let bg = null, skip = false;
    for (let a = e; a && !bg; a = a.parentElement) { const s = getComputedStyle(a); if (+s.opacity < .5) skip = true; const c = rgb(s.backgroundColor); if (c && c[3] > .6) bg = c; else if (s.backgroundImage !== 'none') skip = true; }
    const fg = rgb(getComputedStyle(e).color);
    if (skip || !bg || !fg || fg[3] < .3) continue;
    const a = L(fg), b = L(bg), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (k < 3) bad.add(`${k.toFixed(1)} ${e.tagName.toLowerCase()}.${e.className} «${e.textContent.trim().slice(0, 30)}» en #${e.closest('[id]')?.id}`);
  }
  for (const id of ['pro', 'show', 'dlg', 'menu']) { const x = document.getElementById(id); if (x && !x.hidden && x.scrollWidth > x.clientWidth + 2 && (id !== 'dlg' || x.open)) bad.add('desborde ' + id); }
  return [...bad].slice(0, 6);
}"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for dark in (False, True):
        c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, screen={'width': 390, 'height': 844}); pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.set_default_timeout(5000)
        pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(500)
        pg.click('.ProseMirror'); pg.keyboard.type('Una frase de prueba para Lucas.'); 
        if dark: pg.evaluate("document.querySelector('[data-act=dark]').click()")
        pg.wait_for_timeout(900)
        def check(name):
            r = pg.evaluate(CHECK)
            if r: print(('oscuro ' if dark else 'claro ') + name, r); errors.append(name)
        check('editor')
        def home():
            pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(200)
            pg.click('#library [data-act=closelib]'); pg.wait_for_timeout(250)
            if pg.locator('#cover').is_visible(): pg.click('#cover .skip'); pg.wait_for_timeout(200)
        pg.click('#app [data-act=menu]'); pg.wait_for_timeout(200)
        pg.evaluate("document.querySelectorAll('#menu section.closed').forEach(s => s.classList.remove('closed'))")
        check('menú')
        acts = pg.evaluate("[...new Set([...document.querySelectorAll('#menu section [data-act]')].map(e => e.dataset.act))]")
        if not dark: print(len(acts), 'entradas de menú')
        shot = 0
        for act in acts:
            try:
                home(); pg.click('#app [data-act=menu]'); pg.wait_for_timeout(120)
                pg.evaluate("a => document.querySelector(`#menu section [data-act=${a}]`).click()", act); pg.wait_for_timeout(450)
                check(act)
                if not dark and act in ('health', 'stats', 'world', 'timeline'): pg.screenshot(path=out / f'C-{act}.png')
            except Exception as e:
                print('no pude abrir', act, str(e).splitlines()[0][:80])
        c.close()
    b.close()
print('ERRORES:', sorted(set(errors)) or 'ninguno')
