// Génère les PDF du livre (docs/*.pdf) à partir des .md : pandoc (md → html) puis Chromium (html → pdf).
// Outil local (non utilisé par le jeu) : nécessite pandoc et playwright. Usage : node tools/build-pdf.mjs
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
const req = createRequire(process.env.PW_DIR ?? '/opt/node-tools/node_modules/');
const { chromium } = req('playwright');
const BOOKS = [
  { md: 'docs/LIVRE-ARENE.md', pdf: 'docs/Arene-Mathematique-Le-Livre.pdf', lang: 'fr', title: 'ARÈNE MATHÉMATIQUE', sub: 'Le Livre — un manga en mots', by: 'Projet OmniMath · Fazad Nassur · v1.5.5', foot: 'Arène Mathématique — Le Livre · © 2026 Fazad Nassur — OmniMath · tous droits réservés', pg: 'Page' },
  { md: 'docs/LIVRE-ARENE.en.md', pdf: 'docs/Mathematical-Arena-The-Book.pdf', lang: 'en', title: 'MATHEMATICAL ARENA', sub: 'The Book — a manga in words', by: 'An OmniMath project · Fazad Nassur · v1.5.5', foot: 'Mathematical Arena — The Book · © 2026 Fazad Nassur — OmniMath · all rights reserved', pg: 'Page' },
];
const CSS = `
@page { size: A5; margin: 16mm 13mm 18mm 13mm; }
body { font-family: 'DejaVu Sans', 'FreeSans', 'Noto Color Emoji', sans-serif; font-size: 9.6pt; line-height: 1.5; color: #14192b; }
h1 { font-size: 19pt; color: #b45309; border-bottom: 3px solid #b45309; padding-bottom: 3px; page-break-before: always; margin-top: 0 }
h1:first-of-type { page-break-before: avoid; }
h2 { font-size: 13.5pt; color: #1d4ed8; margin: 16pt 0 6pt; page-break-after: avoid; }
h3 { font-size: 11pt; color: #7c3aed; page-break-after: avoid; }
blockquote { margin: 6pt 0; padding: 5pt 9pt; border-left: 4px solid #f59e0b; background: #fff7e6; border-radius: 0 7px 7px 0; page-break-inside: avoid; }
blockquote p { margin: 2pt 0; }
code { font-family: 'DejaVu Sans Mono', monospace; font-size: 8.8pt; background: #eef2ff; padding: 0 2px; border-radius: 3px; }
ul, ol { padding-left: 16pt; } li { margin: 2pt 0; }
table { border-collapse: collapse; width: 100%; font-size: 7.4pt; margin: 6pt 0; }
th { background: #1d4ed8; color: #fff; text-align: left; } th, td { border: 1px solid #c7d2fe; padding: 2.5pt 3.5pt; vertical-align: top; }
tr:nth-child(even) td { background: #f5f7ff; } tr { page-break-inside: avoid; }
hr { border: 0; border-top: 2px dashed #f59e0b; margin: 12pt 0; }
.cover { height: 170mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; background: #0f1420; color: #fff; border-radius: 10px; page-break-after: always; }
.cover .logo { font-size: 54pt; color: #ffb454; } .cover h1 { all: unset; display:block; font-size: 24pt; color: #ffb454; margin: 10pt 0 4pt; font-weight: 800 }
.cover .s { font-size: 12pt; color: #9fd0ff; } .cover .b { margin-top: 28pt; font-size: 9pt; color: #9fb0d0; }
`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'livre-'));
const browser = await chromium.launch();
for (const b of BOOKS) {
  const body = execFileSync('pandoc', ['-f', 'markdown-smart+hard_line_breaks', '-t', 'html', R + b.md], { maxBuffer: 1 << 26 }).toString();
  const html = `<!doctype html><html lang="${b.lang}"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="cover"><div class="logo">∑ ∫</div><h1>${b.title}</h1><div class="s">${b.sub}</div><div class="b">${b.by}</div></div>${body.replace(/^<h1[^>]*>.*?<\/h1>/s, '')}</body></html>`;
  const f = path.join(tmp, b.lang + '.html');
  fs.writeFileSync(f, html);
  const page = await browser.newPage();
  await page.goto('file://' + f);
  await page.pdf({ path: R + b.pdf, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: `<div style="font-size:6.5pt;color:#667;width:100%;text-align:center;font-family:sans-serif">${b.foot} · ${b.pg} <span class="pageNumber"></span>/<span class="totalPages"></span></div>` });
  await page.close();
  console.log(b.pdf, (fs.statSync(R + b.pdf).size / 1024).toFixed(0), 'Ko');
}
await browser.close();
