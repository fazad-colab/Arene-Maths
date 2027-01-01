#!/usr/bin/env python3
"""Adapte le projet Android généré par « npx cap add android » : paysage, plein écran immersif,
vibration, icônes OmniMath, écran de démarrage sombre, numéro de version.
Usage : python3 tools/patch-android.py <version> <build>   (depuis la racine du dépôt)"""
import os, re, sys, glob
from PIL import Image

ver, build = (sys.argv + ['1.0.0', '1'])[1:3]
A = 'android/app/src/main'
BG = (15, 20, 32)

def sub_file(path, fn):
    s = open(path, encoding='utf-8').read()
    n = fn(s)
    if n == s:
        print('  (inchangé)', path)
    open(path, 'w', encoding='utf-8').write(n)

# 1) Manifeste : paysage + vibration
def manifest(s):
    if 'screenOrientation' not in s:
        s = re.sub(r'<activity\b', '<activity android:screenOrientation="sensorLandscape"', s, count=1)
    if 'android.permission.VIBRATE' not in s:
        s = s.replace('</manifest>', '    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>')
    return s
sub_file(f'{A}/AndroidManifest.xml', manifest)

# 1 bis) Liens de défi : https://<serveur>/d/… ouvre l'application (vérifié par /.well-known/assetlinks.json sur le serveur)
LINK_HOST = 'arenemaths.pythonanywhere.com'
def app_links(s):
    if 'android:autoVerify' in s:
        return s
    flt = ('    <intent-filter android:autoVerify="true">\n'
           '                <action android:name="android.intent.action.VIEW" />\n'
           '                <category android:name="android.intent.category.DEFAULT" />\n'
           '                <category android:name="android.intent.category.BROWSABLE" />\n'
           f'                <data android:scheme="https" android:host="{LINK_HOST}" android:pathPrefix="/d/" />\n'
           '            </intent-filter>\n        </activity>')
    return s.replace('</activity>', flt, 1)
sub_file(f'{A}/AndroidManifest.xml', app_links)

# 2) MainActivity : barres système masquées (plein écran immersif) + encoche
java = glob.glob(f'{A}/java/**/MainActivity.java', recursive=True)[0]
pkg = re.search(r'package\s+([\w.]+);', open(java, encoding='utf-8').read()).group(1)
open(java, 'w', encoding='utf-8').write(f'''package {pkg};

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    public void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 28) {{
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }}
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }}

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {{
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {{
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            c.hide(WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }}
    }}
}}
''')

# 3) Version
def gradle(s):
    s = re.sub(r'versionCode\s+\d+', f'versionCode {int(build)}', s)
    s = re.sub(r'versionName\s+"[^"]*"', f'versionName "{ver}"', s)
    return s
sub_file('android/app/build.gradle', gradle)

# 4) Icônes (adaptatives : avant-plan « maskable » sur fond sombre) et écran de démarrage
icon = Image.open('icons/icon-512.png').convert('RGBA')
mask = Image.open('icons/icon-maskable-512.png').convert('RGBA')
dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, k in dens.items():
    base = f'android/app/src/main/res/mipmap-{d}'
    if not os.path.isdir(base):
        continue
    s = int(48 * k)
    for name in ('ic_launcher.png', 'ic_launcher_round.png'):
        icon.resize((s, s), Image.LANCZOS).save(f'{base}/{name}')
    f = int(108 * k)
    mask.resize((f, f), Image.LANCZOS).save(f'{base}/ic_launcher_foreground.png')
bgx = f'{A}/res/values/ic_launcher_background.xml'
if os.path.exists(bgx):
    open(bgx, 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F1420</color>\n</resources>\n')
for p in glob.glob(f'{A}/res/drawable*/splash.png'):
    w, h = Image.open(p).size
    im = Image.new('RGB', (w, h), BG)
    s = int(min(w, h) * 0.4)
    im.paste(icon.resize((s, s), Image.LANCZOS), ((w - s) // 2, (h - s) // 2), icon.resize((s, s), Image.LANCZOS))
    im.save(p)
print('Projet Android adapté :', ver, 'build', build)
