# Estilo del libro, notas al pie, línea de tiempo y exportaciones
import pathlib, zipfile, re
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build' / 'test'; url = (root / 'dist' / 'Candil.html').as_uri(); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True, accept_downloads=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(1500); pg.click('.ProseMirror')
    pg.keyboard.type('Aquella noche el teatro estaba lleno y la baraja esperaba sobre la mesa.')
    def menu(a):
        pg.click('[data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(350)
    menu('footnote'); pg.fill('#fntext', 'Una baraja francesa de 52 cartas.'); pg.click('dialog[open] [data-ok]'); pg.wait_for_timeout(300)
    pg.keyboard.type(' Nadie miraba.'); print('nota:', pg.locator('.ProseMirror sup.fn').count(), pg.inner_text('.ProseMirror'))
    pg.click('.ProseMirror sup.fn'); print('edita:', pg.input_value('#fntext')); pg.click('dialog[open] [data-x]')
    menu('design'); pg.click('#pro [data-preset=clasico]'); pg.wait_for_timeout(200); pg.screenshot(path=out / 'W-estilo.png'); pg.click('#pro [data-close]')
    menu('timeline'); pg.click('#pro [data-event]'); pg.fill('#pro [data-e=when]', 'Esa noche'); pg.fill('#pro [data-e=what]', 'La función'); pg.select_option('#pro [data-e=chapter]', index=1); pg.wait_for_timeout(200); pg.screenshot(path=out / 'W-tiempo.png'); pg.click('#pro [data-close]')
    for f in ['pdf', 'epub', 'docx']:
        menu('export')
        with pg.expect_download(timeout=60000) as dl:
            btn = pg.locator(f'dialog[open] [data-f={f}], dialog[open] [data-x={f}], dialog[open] button:has-text("{dict(pdf="PDF", epub="EPUB", docx="Word")[f]}")').first; btn.click()
        dl.value.save_as(out / f'W.{f}'); pg.wait_for_timeout(500)
        if pg.locator('dialog[open]').count(): pg.keyboard.press('Escape')
    z = zipfile.ZipFile(out / 'W.epub'); x = z.read('OEBPS/c1.xhtml').decode()
    print('epub nota:', 'epub:type="footnote"' in x, 'inicial:', 'class="inicial"' in x, 'adorno:', '<svg' in x)
    import xml.dom.minidom; xml.dom.minidom.parseString(x); xml.dom.minidom.parseString(z.read('OEBPS/content.opf'))
    d = zipfile.ZipFile(out / 'W.docx'); print('word nota:', '52 cartas' in d.read('word/footnotes.xml').decode())
    b.close()
print('ERRORES:', errors or 'ninguno')
