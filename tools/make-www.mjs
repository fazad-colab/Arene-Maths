// Prépare le dossier « www/ » : tout ce qui est servi par GitHub Pages et embarqué dans l'APK.
// KaTeX : si vendor/katex/ existe on le garde ; sinon on le prend dans node_modules (npm install).
// Usage : node tools/make-www.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(R, 'www');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js', 'legal.html', 'LICENSE']) {
  if (fs.existsSync(path.join(R, f))) fs.copyFileSync(path.join(R, f), path.join(OUT, f));
}
for (const d of ['src', 'icons', 'docs']) fs.cpSync(path.join(R, d), path.join(OUT, d), { recursive: true });
const dest = path.join(OUT, 'vendor', 'katex');
const local = path.join(R, 'vendor', 'katex');
const npmKatex = path.join(R, 'node_modules', 'katex', 'dist');
fs.mkdirSync(dest, { recursive: true });
if (fs.existsSync(path.join(local, 'katex.min.js'))) fs.cpSync(local, dest, { recursive: true });
else if (fs.existsSync(npmKatex)) {
  for (const f of ['katex.min.css', 'katex.min.js']) fs.copyFileSync(path.join(npmKatex, f), path.join(dest, f));
  fs.cpSync(path.join(npmKatex, 'fonts'), path.join(dest, 'fonts'), { recursive: true });
} else { console.error('KaTeX introuvable : lance « npm install » ou place vendor/katex/'); process.exit(1); }
let n = 0, size = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; size += fs.statSync(p).size; } } })(OUT);
console.log(`www/ prêt : ${n} fichiers, ${(size / 1024).toFixed(0)} Ko`);
