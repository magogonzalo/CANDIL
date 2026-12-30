# Etapa 4: importar, reimportar, exportar, cifrado, audio, lanzamiento, texto compartido
import pathlib, io, zipfile, json
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').as_uri(); errors = []
d = out / 'e4'; d.mkdir(parents=True, exist_ok=True)
(d / 'novela.md').write_text('# Uno\n\nEra **de noche** y *llovía*.\n\n- pan\n- vino\n\n# Dos\n\nSalió.')
(d / 'carta.rtf').write_text(r"{\rtf1\ansi{\fonttbl{\f0 Arial;}}\uc1 Ni\'f1o \b negrita\b0  y \u8212?fin\par Otro\par}")
odt = zipfile.ZipFile(d / 'libro.odt', 'w'); odt.writestr('content.xml', '<?xml version="1.0"?><office:document-content xmlns:office="o" xmlns:text="t" xmlns:style="s" xmlns:fo="f"><office:body><office:text><text:h text:outline-level="1">Cap ODT</text:h><text:p>Hola<text:s/>mundo</text:p></office:text></office:body></office:document-content>'); odt.close()
s = zipfile.ZipFile(d / 'scriv.zip', 'w')
s.writestr('P.scriv/P.scrivx', '<ScrivenerProject><Binder><BinderItem UUID="R" Type="DraftFolder"><Title>Draft</Title><Children><BinderItem UUID="A" Type="Text"><Title>Primera escena</Title></BinderItem></Children></BinderItem></Binder></ScrivenerProject>')
s.writestr('P.scriv/Files/Data/A/content.rtf', r'{\rtf1 Texto de Scrivener\par}'); s.close()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    c = b.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True, accept_downloads=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(url); pg.wait_for_selector('#library [data-blank]')
    ed = lambda: pg.inner_text('.ProseMirror').replace('\n', ' | ')
    def load(f): pg.set_input_files('#file', str(d / f)); pg.wait_for_timeout(900); print(f, '→', ed()[:90])
    for f in ['carta.rtf', 'libro.odt', 'scriv.zip', 'novela.md']: load(f)
    def menu(a): pg.click('#app [data-act=menu]'); pg.click(f'#menu [data-act={a}]'); pg.wait_for_timeout(300)
    (d / 'novela.md').write_text('# Uno\n\nEra de día y *llovía*.\n\n# Dos\n\nSalió.\n\n# Tres\n\nNuevo.')
    pg.set_input_files('#file', str(d / 'novela.md')); pg.wait_for_selector('#dlg [data-r=replace]'); print('cambios:', pg.locator('#dlg summary').all_inner_texts()); pg.screenshot(path=str(out / 's1.png')); pg.click('#dlg [data-r=replace]'); pg.wait_for_timeout(400); print('actualizado:', ed()[:40])
    def export(f):
        menu('export')
        with pg.expect_download() as dl:
            pg.click(f'#dlg [data-f={f}]')
            if f == 'secret': pg.fill('#pass', 'abracadabra'); pg.click('#dlg [data-a=ok]')
        path = d / ('out_' + f); dl.value.save_as(path); print(f, dl.value.suggested_filename, path.stat().st_size); pg.wait_for_timeout(300)
        if pg.locator('#dlg[open]').count(): pg.keyboard.press('Escape')
        return path
    export('md'); export('html'); print('zip:', zipfile.ZipFile(export('zip')).namelist())
    enc = export('secret'); enc.rename(d / 'secreta.candil'); print('cifrada:', 'llovía' not in (d / 'secreta.candil').read_text())
    pg.set_input_files('#file', str(d / 'secreta.candil')); pg.fill('#pass', 'mala'); pg.click('#dlg [data-a=ok]'); pg.wait_for_timeout(800); print('clave mala:', pg.inner_text('body').count('no abre'))
    pg.set_input_files('#file', str(d / 'secreta.candil')); pg.fill('#pass', 'abracadabra'); pg.click('#dlg [data-a=ok]'); pg.wait_for_timeout(900); print('abierta:', ed()[:40])
    menu('audio'); pg.click('#pro [data-st=rec] >> nth=0'); pg.wait_for_timeout(1200); pg.click('#pro [data-st=rec] >> nth=0'); pg.wait_for_selector('#pro audio'); print('audios:', pg.locator('#pro audio').count())
    pg.click('#pro [data-st=addsay]'); pg.fill('#pro [data-sy=word]', 'llovía'); pg.fill('#pro [data-sy=say]', 'yo-ví-a')
    with pg.expect_download() as dl: pg.click('#pro [data-st=pack]')
    dl.value.save_as(d / 'au.zip'); z = zipfile.ZipFile(d / 'au.zip'); print('pack:', z.namelist(), '| marca:', '[di: yo-ví-a]' in z.read('guion.txt').decode())
    pg.screenshot(path=str(out / 's2.png')); pg.click('#pro [data-close]')
    menu('launch'); pg.fill('#pro [data-st=date]', '2027-06-01'); pg.wait_for_timeout(300); pg.check('#pro [data-lt=done] >> nth=0'); pg.screenshot(path=str(out / 's3.png')); pg.click('#pro [data-close]')
    menu('sources'); (d / 'f.bib').write_text('@book{a, title={El {arte} de la magia}, author={Ana Pérez and Juan Gil}, year=2001}')
    pg.set_input_files('#pro [data-srcfile]', str(d / 'f.bib')); pg.wait_for_timeout(600); print('fuente:', 'El arte de la magia' in pg.content())
    for f in ['bib', 'ris', 'json']:
        with pg.expect_download() as dl: pg.click(f'#pro [data-srcout={f}]')
    pg.click('#pro [data-close]')
    # capítulo dañado
    pg.wait_for_timeout(1500)
    pg.evaluate('''() => new Promise(res => { const r = indexedDB.open('candil'); r.onsuccess = () => { const db = r.result, t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv'), k = s.getAllKeys(); k.onsuccess = () => { for (const key of k.result) { const g = s.get(key); g.onsuccess = () => { const v = g.result; if (v?.projects && !String(key).startsWith('backup')) { const x = v.projects.find(q => q.id === v.current); x.chapters[0].doc.content.push({ type: 'cosaRara', content: [{ type: 'text', text: 'resto' }] }); s.put(v, key); } }; } }; t.oncomplete = res; }; })''')
    pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(500); print('reparado:', 'recuperada' in pg.inner_text('body'))
    b.close()
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 780})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.add_init_script("window.__s='text:Idea para el show\\nsegunda línea'; window.CandilAndroid={takeShared(){const s=__s;__s='';return s},hideKeyboard(){},showKeyboard(){},fullscreen(){},backupFile(){},saveFile(){}}")
    pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.wait_for_timeout(600); print('compartido:', 'Recibido de otras' in pg.inner_text('#library') or 'Recibido' in pg.content())
    pg.evaluate("__s='note:'; candilShared()"); pg.wait_for_timeout(600); pg.screenshot(path=str(out / 's4.png'))
    b.close()
print('ERRORES:', errors or 'ninguno')
