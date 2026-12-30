# Ida y vuelta: exportar y volver a importar conserva textos y formato
import pathlib, sys, json
from playwright.sync_api import sync_playwright
import notour
root = pathlib.Path(__file__).parent; out = root / 'build/test'; url = (root / 'dist/Candil.html').resolve().as_uri(); errors = []
def T(text, *marks): return {'type': 'text', 'text': text, **({'marks': [{'type': m} for m in marks]} if marks else {})}
def P(*c): return {'type': 'paragraph', 'content': list(c)}
def LI(s): return {'type': 'listItem', 'content': [P(T(s))]}
DOC = {'type': 'doc', 'content': [{'type': 'heading', 'attrs': {'level': 2}, 'content': [T('La señal')]},
  P(T('Texto con '), T('negrita', 'bold'), T(', '), T('itálica', 'italic'), T(', '), T('subrayado', 'underline'), T(' y '), T('tachado', 'strike'), T('. ¿Año? «Sí» — fin…')),
  {'type': 'bulletList', 'content': [LI('uno'), LI('dos')]}, {'type': 'orderedList', 'content': [LI('primero'), LI('segundo')]},
  {'type': 'blockquote', 'content': [P(T('Una cita.'))]}, P(T('Signos 2*3*4 y a_b_c <no> & {llaves} \\ barra'))]}
SET = """doc => new Promise(res => { const q = indexedDB.open('candil', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), s = t.objectStore('kv'), a = s.getAll(IDBKeyRange.bound('p:', 'p:\\uffff')), m = s.get('meta');
  m.onsuccess = () => { const p = a.result.find(x => x.id === m.result.current); p.title = 'Ida'; p.chapters[0].doc = doc; p.chapters[0].title = 'Primero'; s.put(p, 'p:' + p.id); }; t.oncomplete = () => res(); }; })"""
LAST = """() => new Promise(res => { const q = indexedDB.open('candil', 1); q.onsuccess = () => { const s = q.result.transaction('kv').objectStore('kv'), m = s.get('meta'), a = s.getAll(IDBKeyRange.bound('p:', 'p:\\uffff')); s.transaction.oncomplete = () => res(a.result.find(p => p.id === m.result.order.at(-1))); }; })"""
def flat(n, path=()):
    if n.get('type') == 'text': return [(path, c, tuple(sorted(m['type'] for m in n.get('marks', []) if m['type'] in ('bold', 'italic', 'underline', 'strike')))) for c in n['text']]
    kind = n.get('type'); here = path + ((kind,) if kind in ('heading', 'bulletList', 'orderedList', 'blockquote') else ())
    return [x for c in n.get('content', []) for x in flat(c, here)]
def lines(doc_parts):
    got = []
    for d in doc_parts: got += flat(d)
    return got
def diff(a, b):
    ta, tb = ''.join(x[1] for x in a), ''.join(x[1] for x in b)
    if ta not in tb: return 'texto: ' + repr(tb[:200])
    i = tb.index(ta); b = b[i:i + len(a)]; bad = []
    for (pa, ch, ma), (pb, _, mb) in zip(a, b):
        if pa != pb or ma != mb:
            if not bad or bad[-1][1] != (pa, ma, pb, mb): bad.append([ch, (pa, ma, pb, mb)])
            else: bad[-1][0] += ch
    return '; '.join(f'«{s}» {m[0]}{m[1]} → {m[2]}{m[3]}' for s, m in bad[:5])
with sync_playwright() as p:
    b = p.chromium.launch()
    for fmt in (sys.argv[1:] or ('docx', 'md', 'zip', 'candil')):
        c = b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True); pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.set_default_timeout(8000)
        try:
            pg.goto(url); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-blank=libro] >> nth=0'); pg.click('#cover .skip'); pg.wait_for_timeout(500); pg.click('.ProseMirror'); pg.keyboard.type('x'); pg.wait_for_timeout(900)
            pg.evaluate(SET, DOC); pg.reload(); pg.wait_for_selector('#library [data-blank]'); pg.click('#library [data-act=closelib]'); pg.wait_for_timeout(300)
            if pg.locator('#cover').is_visible(): pg.click('#cover .skip')
            pg.wait_for_timeout(300); pg.locator('[data-act=export]:visible').first.click()
            with pg.expect_download(timeout=20000) as d: pg.click(f'#dlg [data-f={fmt}]')
            path = out / f'ida.{fmt}'; d.value.save_as(path)
            pg.wait_for_timeout(300); pg.evaluate("document.querySelector('#dlg').close()"); pg.set_input_files('#file', str(path)); pg.wait_for_timeout(1500)
            if pg.locator('#dlg[open] [data-ok]').count(): pg.click('#dlg [data-ok]'); pg.wait_for_timeout(1000)
            q = pg.evaluate(LAST)
            r = diff(flat(DOC), lines([ch['doc'] for ch in q['chapters']]))
            print(('ok   ' if not r else 'FALLA ') + fmt, r); r and errors.append(fmt)
        except Exception as e:
            print('FALLA', fmt, str(e)[:700]); errors.append(fmt)
        c.close()
    b.close()
print('ERRORES:', errors or 'ninguno')
