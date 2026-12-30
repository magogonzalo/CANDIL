# Recorta los dibujos de Azgaar (MIT) a su contenido y los guarda en src/mapart.json. Uso: python3 build_art.py <repo>
import sys, json, pathlib, re
from playwright.sync_api import sync_playwright
root = pathlib.Path(sys.argv[1]) / 'src/assets/icons'
R = lambda s, *n: [f'relief/{s}/{x}.svg' for x in n]
M = [f'mount-{i}' for i in range(1, 7)]; SN = [f'mountSnow-{i}' for i in range(1, 7)]
NAMES = {'montaña': M, 'pico': SN, 'colina': [f'hill-{i}' for i in range(1, 5)], 'pino': ['conifer-1'], 'arbol': ['deciduous-1', 'deciduous-2'],
         'palmera': ['palm-1'], 'pantano': ['swamp-1', 'swamp-2'], 'dunas': ['dune-1'], 'volcan': ['vulcan-1', 'vulcan-2']}
files = {f'gray:{k}': R('gray', *v) for k, v in NAMES.items()}
files.update({f'colored:{k}': R('colored', *v) for k, v in NAMES.items()})
B = lambda *n: [f'burgs/illustrated/{x}.svg' for x in n]
files.update({'burg:aldea': B('burgh'), 'burg:ciudad': B('nordic-capital', 'palace'), 'burg:castillo': B('castle'), 'burg:monasterio': B('abbey'),
              'burg:campamento': B('camp'), 'burg:templo': B('greek-temple'), 'burg:torre': B('maghrebi-fort')})
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    for key, lst in files.items():
        out[key] = []
        for f in lst:
            svg = (root / f).read_text()
            pg.set_content('<body>' + svg)
            x, y, w, h = pg.evaluate("""() => { const s = document.querySelector('svg'); s.querySelectorAll('circle[r="18"]').forEach(c => c.remove()); const b = s.getBBox(); return [b.x, b.y, b.width, b.height]; }""")
            pad = max(w, h) * .03
            clean = pg.evaluate("() => document.querySelector('svg').outerHTML")
            clean = re.sub(r'\s(width|height)="[^"]*"(?=[^<>]*viewBox)', '', clean.split('>', 1)[0]) + '>' + clean.split('>', 1)[1]
            clean = re.sub(r'viewBox="[^"]*"', f'viewBox="{x-pad:.2f} {y-pad:.2f} {w+2*pad:.2f} {h+2*pad:.2f}"', clean, count=1)
            out[key].append({'w': round(w + 2 * pad, 2), 'h': round(h + 2 * pad, 2), 's': re.sub(r'\s*\n\s*', ' ', clean)})
    b.close()
pathlib.Path('src/mapart.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(len(out), sum(len(v) for v in out.values()), pathlib.Path('src/mapart.json').stat().st_size)
