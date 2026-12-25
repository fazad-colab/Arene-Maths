// Mentions légales, licence « tous droits réservés » et politique de confidentialité — lisibles hors ligne.
import { t, getLang } from '../i18n.js';
import { esc, page } from '../util.js';
import { renderMd } from './book.js';

export async function openLegal() {
  const body = page(t('lg.title'), `<p class="fine">${esc(t('bk.loading'))}</p>`, 'menu');
  const en = getLang() === 'en';
  try {
    const r = await fetch(`./docs/LEGAL.${en ? 'en' : 'fr'}.md`, { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    body.innerHTML = `<article class="bk">${renderMd(await r.text()).html}</article>`;
  } catch (e) { body.innerHTML = `<p class="fine">${esc(t('bk.err'))} (${esc(e.message)})</p>`; }
}
