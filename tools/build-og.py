# Images d'aperçu (1200×630) des liens de défi : UNE PAR QUESTION possible, écrite avec KaTeX, sans aucune réponse.
# Usage : python3 tools/build-og.py [dossier katex]   (Playwright + Pillow ; à relancer si la banque change)
import base64, hashlib, io, json, os, subprocess, sys
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
KATEX = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'node_modules', 'katex', 'dist'))
OUT = os.path.join(ROOT, 'server', 'og')
DUMP = """
import { trapFromSeed, CATS } from './src/quick/traps.js';
import { texQuestion } from './src/quick/tex.js';
const out = {};
for (let s = 0; s < 16 * 4000; s++) { const p = trapFromSeed(s); out[p.q.fr] ??= { q: texQuestion(p).fr, cat: CATS[p.cat].fr }; }
process.stdout.write(JSON.stringify(out));
"""
traps = json.loads(subprocess.run(['node', '--input-type=module', '-e', DUMP], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
os.makedirs(os.path.join(OUT, 'q'), exist_ok=True)
for f in os.listdir(OUT):
    if f.endswith('.png'):
        os.remove(os.path.join(OUT, f))
PAGE = '''<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="file://%s/katex.min.css"><script src="file://%s/katex.min.js"></script>
<style>body{margin:0;width:1200px;height:630px;background:#0f1420;color:#fff;font-family:DejaVu Sans,sans-serif;text-align:center;overflow:hidden}
#h{height:110px;line-height:120px;color:#5ab0ff;font-size:34px;font-weight:700}#c{color:#fbbf24;font-size:32px;font-weight:700;height:40px}
#q{height:370px;display:flex;align-items:center;justify-content:center;padding:0 60px;font-size:52px;font-weight:700;line-height:1.7}#q div{max-width:1080px}
#q .katex{display:inline-block;white-space:nowrap}
#f{height:100px;line-height:80px;font-size:38px;color:#e8edf7}</style>
<div id="h">DUEL ÉCLAIR · OmniMath</div><div id="c"></div><div id="q"><div></div></div><div id="f">Sauras-tu éviter le piège ?</div>''' % (KATEX, KATEX)
JS = '''([cat, q]) => { document.getElementById('c').textContent = cat; const box = document.querySelector('#q div'); box.textContent = '';
q.split('$').forEach((s, i) => { const e = document.createElement('span'); if (i % 2) katex.render(s, e, { throwOnError: true }); else e.textContent = s.replace(/ (?=[?»…:])/g, '\\u00a0').replace(/« /g, '«\\u00a0'); box.appendChild(e); }); return document.fonts.ready.then(() => box.scrollHeight); }'''
tmp = os.path.join(OUT, '_page.html')
open(tmp, 'w', encoding='utf-8').write(PAGE)
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1200, 'height': 630})
    pg.goto('file://' + tmp)
    def shot(cat, q, path):
        h = pg.evaluate(JS, [cat, q])
        pg.evaluate('document.fonts.ready')
        assert h <= 370, (q, h)
        Image.open(io.BytesIO(pg.screenshot())).convert('RGB').quantize(48).save(path, optimize=True)
    for fr, t in traps.items():
        shot(t['cat'], t['q'], os.path.join(OUT, 'q', hashlib.sha256(fr.encode()).hexdigest()[:16] + '.png'))
    shot('Arène Mathématique', 'Un piège de maths, 30 secondes.', os.path.join(OUT, 'default.png'))
    b.close()
os.remove(tmp)
print('ok', len(traps), 'questions')
