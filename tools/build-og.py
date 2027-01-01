# Images d'aperçu (1200×630) des liens de défi : une par catégorie de piège, sans spoiler. Usage : python3 tools/build-og.py (Pillow)
import os
from PIL import Image, ImageDraw, ImageFont
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'og')
CATS = {'reciproque': ('Réciproques', 'f⁻¹'), 'domaine': ('Domaines', 'ℝ ∖ {a}'), 'ordre': ('Ordre', '<  >'), 'ensembles': ('Ensembles', 'ℕ ℤ ℚ ℝ ℂ'),
        'series': ('Séries', 'Σ'), 'derivation': ('Dérivation', "f′"), 'integration': ('Intégration', '∫'), 'algebre': ('Algèbre', '√'),
        'limites': ('Limites', 'lim'), 'suites': ('Suites', 'uₙ'), 'default': ('Arène Mathématique', '∑∫')}
font = lambda size: ImageFont.truetype('DejaVuSans-Bold.ttf', size)
os.makedirs(OUT, exist_ok=True)
for key, (label, symbol) in CATS.items():
    im = Image.new('RGB', (1200, 630), '#0f1420'); d = ImageDraw.Draw(im)
    d.rounded_rectangle((30, 30, 1170, 600), 40, fill='#1a2133', outline='#2f3b58', width=4)
    put = lambda y, text, size, color: d.text((600, y), text, font=font(size), fill=color, anchor='mm')
    put(100, 'DUEL ÉCLAIR · OmniMath', 40, '#5ab0ff')
    put(270, symbol, 150, '#e8edf7')
    put(430, label, 54, '#fbbf24')
    put(525, 'Sauras-tu éviter le piège ?', 46, '#e8edf7')
    im.save(os.path.join(OUT, key + '.png'), optimize=True)
print('ok', len(CATS))
