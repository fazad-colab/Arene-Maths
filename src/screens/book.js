// Le Livre : « Arène Mathématique », raconté comme un manga. Lisible hors ligne dans l'application, téléchargeable en .md.
import { t, getLang } from '../i18n.js';
import { $, esc, page, downloadText, downloadFile } from '../util.js';

// Un livre par langue (le shikomori retombe sur le français)
const lng = () => (getLang() === 'en' ? 'en' : 'fr');
const URL_MD = () => (lng() === 'en' ? './docs/LIVRE-ARENE.en.md' : './docs/LIVRE-ARENE.md');
const NAME = () => (lng() === 'en' ? 'Mathematical-Arena-The-Book' : 'Arene-Mathematique-Le-Livre');
const URL_PDF = () => (lng() === 'en' ? './docs/Mathematical-Arena-The-Book.pdf' : './docs/Arene-Mathematique-Le-Livre.pdf');
let cache = null, cacheLang = '';

const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');

// Rendu Markdown minimal (titres, citations/dialogues, listes, tableaux, séparateurs, code)
export function renderMd(md) {
  const L = md.replace(/\r/g, '').split('\n'), out = [], toc = [];
  let i = 0, n = 0;
  while (i < L.length) {
    const ln = L[i];
    if (!ln.trim()) { i++; continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(ln))) {
      const lv = m[1].length, id = 'bk' + n++;
      if (lv <= 2) toc.push({ id, lv, txt: m[2].replace(/[*`]/g, '') });
      out.push(`<h${lv + 1} id="${id}" class="bk-h${lv}">${inline(m[2])}</h${lv + 1}>`); i++; continue;
    }
    if (/^---+\s*$/.test(ln)) { out.push('<hr>'); i++; continue; }
    if (ln.startsWith('```')) { const b = []; i++; while (i < L.length && !L[i].startsWith('```')) b.push(L[i++]); i++; out.push(`<pre class="bk-pre">${esc(b.join('\n'))}</pre>`); continue; }
    if (ln.startsWith('>')) { const b = []; while (i < L.length && L[i].startsWith('>')) b.push(L[i++].replace(/^>\s?/, '')); out.push(`<blockquote class="bk-q">${b.map((x) => (x.trim() ? `<p>${inline(x)}</p>` : '')).join('')}</blockquote>`); continue; }
    if (/^\s*[-*]\s+/.test(ln)) { const b = []; while (i < L.length && /^\s*[-*]\s+/.test(L[i])) b.push(L[i++].replace(/^\s*[-*]\s+/, '')); out.push(`<ul>${b.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`); continue; }
    if (ln.startsWith('|')) {
      const rows = []; while (i < L.length && L[i].startsWith('|')) rows.push(L[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]), data = rows.slice(2).map(cells);
      out.push(`<div class="bk-tw"><table class="bk-t"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${data.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    const b = []; while (i < L.length && L[i].trim() && !/^(#{1,3}\s|>|---|\||```|\s*[-*]\s)/.test(L[i])) b.push(L[i++]);
    out.push(`<p>${inline(b.join(' '))}</p>`);
  }
  return { html: out.join('\n'), toc };
}

export async function loadBook() {
  if (cache && cacheLang === lng()) return cache;
  const r = await fetch(URL_MD(), { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  cache = await r.text(); cacheLang = lng(); return cache;
}

export async function openBook() {
  const body = page(t('bk.title'), `<p class="fine">${esc(t('bk.loading'))}</p>`, 'menu');
  try {
    const md = await loadBook(), { html, toc } = renderMd(md);
    body.innerHTML = `<div class="row"><button id="bk-pdf" class="primary">${esc(t('bk.pdf'))}</button><button id="bk-dl" class="ghost">${esc(t('bk.dl'))}</button><button id="bk-toc" class="ghost">${esc(t('bk.toc'))}</button></div>
      <details id="bk-tocbox" class="bk-toc"><summary>${esc(t('bk.toc'))}</summary>${toc.map((x) => `<a href="#" data-go="${x.id}" class="lv${x.lv}">${esc(x.txt)}</a>`).join('')}</details>
      <article class="bk">${html}</article>`;
    $('bk-dl').onclick = () => downloadText(`${NAME()}.md`, md, 'text/markdown');
    $('bk-pdf').onclick = async () => { const b = $('bk-pdf'); const old = b.textContent; b.textContent = '…'; const ok = await downloadFile(`${NAME()}.pdf`, URL_PDF(), 'application/pdf'); b.textContent = ok ? old : t('bk.pdferr'); if (!ok) setTimeout(() => { b.textContent = old; }, 2500); };
    $('bk-toc').onclick = () => { const d = $('bk-tocbox'); d.open = !d.open; };
    body.onclick = (e) => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); const el = document.getElementById(a.dataset.go); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); $('bk-tocbox').open = false; } };
  } catch (e) {
    body.innerHTML = `<p class="fine">${esc(t('bk.err'))} (${esc(e.message)})</p>`;
  }
}
