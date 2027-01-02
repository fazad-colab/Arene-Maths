// Visite guidée (v2.2) : à la première connexion, un petit robot montre où toucher (projecteur + bulle + Suivant/Passer).
// Deux visites courtes : le menu (une fois), puis le premier salon classé (une fois). Rejouables depuis Réglages.
// Tolérant : une étape dont l'élément n'existe pas est simplement sautée. Aucune dépendance.
import { t } from './i18n.js';
import { $, esc } from './util.js';
import { settings, saveSettings } from './store.js';

const TOURS = {
  menu: [
    { sel: '#lb-hero', k: 'tour.hero' },
    { sel: '#lb-mode', k: 'tour.mode' },
    { sel: '#lb-go', k: 'tour.go' },
    { sel: '#lb-quick', k: 'tour.quick' },
    { sel: '#lb-mis', k: 'tour.mis' },
    { sel: '.lb-rail', k: 'tour.rail' },
    { sel: '#lb-wd', k: 'tour.wd' },
    { sel: '#lb-team', k: 'tour.team' },
    { sel: '#lb-stats', k: 'tour.stats' },
    { sel: '#lb-guild', k: 'tour.guild' },
    { sel: '#fr-add', k: 'tour.friends' },
    { sel: '#m-set', k: 'tour.set' },
    { sel: null, k: 'tour.end' },
  ],
  salon: [
    { sel: '#sl-match', k: 'tour.s.match' },
    { sel: '#sl-find', k: 'tour.s.find' },
    { sel: '#sl-host', k: 'tour.s.host' },
    { sel: '#sl-pub', k: 'tour.s.pub' },
    { sel: null, k: 'tour.s.end' },
  ],
};
let active = null, running = false;

const curScreen = () => document.body.dataset.screen ?? (document.getElementById('menu')?.classList.contains('hidden') ? '' : 'menu');
const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight; };

export function startTour(name, force = false) {
  const done = settings().onboard ?? {};
  if (running || (!force && done[name])) return;
  const steps = TOURS[name]; if (!steps) return;
  running = true;
  const ov = document.createElement('div'); ov.id = 'tour'; ov.setAttribute('role', 'dialog');
  ov.innerHTML = `<div id="tour-hole"></div><div id="tour-card"><div class="tour-bot">🤖</div><div class="tour-tx"><p id="tour-p"></p><small id="tour-n"></small></div><div class="tour-btns"><button id="tour-skip" class="ghost"></button><button id="tour-next" class="primary"></button></div></div>`;
  document.body.appendChild(ov);
  let i = -1;
  const finish = () => {
    ov.remove(); running = false; active = null;
    try { saveSettings({ onboard: { ...(settings().onboard ?? {}), [name]: true } }); } catch { /* stockage indisponible */ }
  };
  const next = () => {
    i++;
    while (i < steps.length && steps[i].sel && !visible(document.querySelector(steps[i].sel))) i++;   // éléments absents : on saute
    if (i >= steps.length) return finish();
    const st = steps[i], el = st.sel ? document.querySelector(st.sel) : null, hole = $('tour-hole'), card = $('tour-card');
    $('tour-p').textContent = t(st.k);
    const left = steps.slice(i + 1).filter((x) => !x.sel || visible(document.querySelector(x.sel))).length;
    $('tour-n').textContent = `${i + 1}/${steps.length}`;
    $('tour-skip').textContent = t('tour.skip'); $('tour-next').textContent = left ? t('tour.next') : t('tour.done');
    if (el) {
      const r = el.getBoundingClientRect(), pad = 6;
      Object.assign(hole.style, { display: 'block', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      const below = r.top + r.height / 2 < innerHeight / 2;           // la bulle va du côté opposé à l'élément
      card.style.top = below ? 'auto' : '14px'; card.style.bottom = below ? '14px' : 'auto';
    } else { hole.style.display = 'none'; card.style.top = 'auto'; card.style.bottom = '14px'; }
  };
  $('tour-next').onclick = next; $('tour-skip').onclick = finish;
  active = { finish };
  next();
}
export const stopTour = () => active?.finish();

export function initTour() {
  const go = (sc) => {
    const done = settings().onboard ?? {};
    if (sc === 'menu' && !done.menu) setTimeout(() => { if (curScreen() === 'menu') startTour('menu'); }, 900);
    else if (sc === 'salon' && !done.salon && done.menu) setTimeout(() => { if (document.body.dataset.screen === 'salon') startTour('salon'); }, 700);
    else if (running && sc !== 'menu' && sc !== 'salon') stopTour();
  };
  document.addEventListener('omnimath:screen', (e) => go(e.detail));
  setTimeout(() => go(curScreen()), 600);   // l'écran d'accueil est déjà affiché au démarrage
}
void esc;
