// HUD paysage : 7 blocs flottants sur l'arène plein écran, 4 dispositions prédéfinies, chacune modifiable
// (position, largeur, transparence de chaque bloc). Tout est stocké localement dans les réglages.
import { t } from './i18n.js';
import { $, esc } from './util.js';
import { settings, saveSettings } from './store.js';

export const BLOCKS = ['top', 'me', 'foe', 'teams', 'hand', 'impact', 'pos'];
export const HUD_COUNT = 4;
// Hauteur indicative (en % de l'écran) : sert à l'éditeur, aux tests de chevauchement et à la zone réservée ; en jeu la hauteur suit le contenu.
export const BLOCK_H = { top: 10, me: 22, foe: 22, teams: 30, hand: 36, impact: 30, pos: 10 };

// x, y : point d'ancrage en % (0 = collé au bord gauche/haut, 100 = bord droit/bas, 50 = centré) ; w : largeur en % ; o : opacité du fond.
const B = (x, y, w, o = 0.62) => ({ x, y, w, o, hh: 0, s: 100 });
// Zone d'arène RÉSERVÉE (marges en % : l, r, t, b) : aucun bloc ne peut la recouvrir — c'est le cœur du jeu.
export const ARENA = { 1: { l: 24, r: 24, t: 11, b: 37 }, 2: { l: 24, r: 24, t: 11, b: 37 }, 3: { l: 20, r: 20, t: 11, b: 37 }, 4: { l: 22, r: 22, t: 11, b: 37 } };
export const PRESETS = {
  1: { top: B(50, 0, 40), me: B(0, 0, 24), foe: B(100, 0, 24), teams: B(0, 52, 24), hand: B(50, 100, 52), impact: B(100, 100, 24), pos: B(0, 100, 24) },
  2: { top: B(50, 0, 40), me: B(0, 0, 24), foe: B(100, 0, 24), teams: B(100, 52, 24), hand: B(50, 100, 52), impact: B(0, 100, 24), pos: B(100, 100, 24) },
  3: { top: B(50, 0, 36, 0.4), me: B(0, 0, 20, 0.4), foe: B(100, 0, 20, 0.4), teams: B(0, 50, 20, 0.4), hand: B(50, 100, 58, 0.45), impact: B(100, 100, 20, 0.4), pos: B(0, 100, 20, 0.4) },
  4: { top: B(50, 0, 40), me: B(0, 0, 22), foe: B(100, 0, 22), teams: B(0, 46, 22), hand: B(50, 100, 54), impact: B(100, 100, 22), pos: B(100, 46, 22) },
};
export const arenaRect = (n) => ARENA[ARENA[n] ? n : 1];
// rectangle d'un bloc en % de l'écran (même géométrie que place())
export function blockRect(b, k) {
  const h = b.hh > 0 ? b.hh : ((BLOCK_H[k] ?? 20) * (b.s ?? 100)) / 100, left = b.x - (b.x * b.w) / 100, top = b.y - (b.y * h) / 100;
  return { l: left, t: top, r: left + b.w, b: top + h };
}
const hit = (a, c) => a.l < c.r - 0.01 && c.l < a.r - 0.01 && a.t < c.b - 0.01 && c.t < a.b - 0.01;
// liste des chevauchements (blocs entre eux, et blocs sur l'arène) — utilisée par les tests et l'éditeur
export function overlaps(lay, n) {
  const A = arenaRect(n), ar = { l: A.l, t: A.t, r: 100 - A.r, b: 100 - A.b }, out = [];
  const ks = BLOCKS;
  for (let i = 0; i < ks.length; i++) {
    const ri = blockRect(lay[ks[i]], ks[i]);
    if (hit(ri, ar)) out.push([ks[i], 'arena']);
    for (let j = i + 1; j < ks.length; j++) if (hit(ri, blockRect(lay[ks[j]], ks[j]))) out.push([ks[i], ks[j]]);
  }
  return out;
}
// chasse un bloc hors de l'arène réservée (vers le bord le plus proche) en gardant sa hauteur et sa largeur
export function pushOut(b, k, n) {
  const A = arenaRect(n), ar = { l: A.l, t: A.t, r: 100 - A.r, b: 100 - A.b }, r = blockRect(b, k), h = r.b - r.t;
  if (!hit(r, ar)) return b;
  const opts = [
    { d: r.r - ar.l, x: (ar.l - b.w) / (1 - b.w / 100), y: b.y },      // vers la gauche
    { d: ar.r - r.l, x: ar.r / (1 - b.w / 100), y: b.y },              // vers la droite
    { d: r.b - ar.t, x: b.x, y: (ar.t - h) / (1 - h / 100) },          // vers le haut
    { d: ar.b - r.t, x: b.x, y: ar.b / (1 - h / 100) },                // vers le bas
  ].filter((o) => Number.isFinite(o.x) && Number.isFinite(o.y)).sort((p, q) => p.d - q.d);
  const o = opts[0];
  return o ? { ...b, x: Math.round(Math.max(0, Math.min(100, o.x))), y: Math.round(Math.max(0, Math.min(100, o.y))) } : b;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));
function clean(b, d) {
  const hh = Number(b?.hh ?? d.hh ?? 0);
  return { x: clamp(b?.x ?? d.x, 0, 100), y: clamp(b?.y ?? d.y, 0, 100), w: clamp(b?.w ?? d.w, 12, 90), o: clamp(b?.o ?? d.o, 0, 1), hh: hh > 0 ? clamp(hh, 8, 80) : 0, s: clamp(b?.s ?? d.s ?? 100, 60, 180) };
}
export function getLayout(n = settings().hud, s = settings()) {
  const num = PRESETS[n] ? n : 1;
  const mine = (s.huds && s.huds[num]) || {};
  const out = {};
  for (const k of BLOCKS) { const c = clean(mine[k], PRESETS[num][k]); out[k] = mine[k] ? pushOut(c, k, num) : c; }
  return out;
}
export function saveBlock(n, k, patch) {
  const s = settings();
  const huds = { ...(s.huds || {}) };
  huds[n] = { ...(huds[n] || {}), [k]: { ...getLayout(n, s)[k], ...patch } };
  saveSettings({ huds });
}
export function resetHud(n) {
  const s = settings();
  const huds = { ...(s.huds || {}) };
  delete huds[n];
  saveSettings({ huds });
}
export function setAllOpacity(n, o) {
  const s = settings();
  const lay = getLayout(n, s);
  const mine = {};
  for (const k of BLOCKS) mine[k] = { ...lay[k], o };
  saveSettings({ huds: { ...(s.huds || {}), [n]: mine } });
}

// Place un élément selon son bloc : l'ancrage suit la position, le bloc reste donc entièrement dans l'écran.
const low = typeof window !== 'undefined' && window.innerHeight <= 420;   // paysage bas : la carte d'un combattant ne doit pas être coupée
const MH = { me: low ? 33 : 24, foe: low ? 33 : 24, impact: 26, hand: 38, teams: 32, top: 12, pos: 12 };
export function place(el, b, inset = 6, k = null, live = true) {
  const m = ((50 - b.x) / 50) * inset, m2 = ((50 - b.y) / 50) * inset;
  el.style.left = `calc(${b.x}% + ${m}px)`;
  el.style.top = `calc(${b.y}% + ${m2}px)`;
  el.style.transform = `translate(${-b.x}%, ${-b.y}%)`;
  el.style.width = `${b.w}%`;
  el.style.setProperty('--o', String(b.o));
  if (!live) return;
  // hauteur : fixée par le joueur, sinon plafond habituel du bloc mis à l'échelle (le plafond CSS --mh bloquait les réglages)
  el.style.height = b.hh > 0 ? `${b.hh}%` : '';
  el.style.overflow = b.hh > 0 ? 'auto' : '';
  if (k) el.style.setProperty('--mh', `${b.hh > 0 ? b.hh : Math.min(90, ((MH[k] ?? 30) * (b.s ?? 100)) / 100)}%`);
  el.style.maxHeight = b.hh > 0 ? `${b.hh}%` : '';
  el.style.zoom = String((b.s ?? 100) / 100);
}
export function applyHud() {
  const n = PRESETS[settings().hud] ? settings().hud : 1, lay = getLayout(n), A = arenaRect(n), g = $('game');
  for (const k of BLOCKS) { const el = $('hb-' + k); if (el) place(el, lay[k], 6, k, true); }
  if (g) { // zone d'arène réservée ; quand la main est repliée, l'arène reprend la place du bas
    g.style.setProperty('--al', `${A.l}%`); g.style.setProperty('--ar', `${A.r}%`); g.style.setProperty('--at', `${A.t}%`);
    g.style.setProperty('--ab', `${A.b}%`); g.style.setProperty('--ab-off', `${Math.min(A.b, 13)}%`);
  }
}

// ---- Entrée / sortie du mode plein écran paysage (tentative : peut être refusée par le navigateur) ----
export function enterGameView() {
  try { const r = document.documentElement.requestFullscreen?.(); if (r && r.catch) r.catch(() => {}); } catch { /* refusé */ }
  try { const o = screen.orientation?.lock?.('landscape'); if (o && o.catch) o.catch(() => {}); } catch { /* non pris en charge */ }
}
export function leaveGameView() {
  try { if (document.fullscreenElement) document.exitFullscreen?.(); } catch { /* ignoré */ }
  try { screen.orientation?.unlock?.(); } catch { /* ignoré */ }
}

// ---- Éditeur (page Réglages) ----
export function hudEditor(box, n, onChange = () => {}) {
  let selK = 'hand';
  const lay = () => getLayout(n);
  box.innerHTML = `<div class="hed" id="hed"></div>
    <div class="hed-ctl">
      <div class="seg" id="hed-blocks">${BLOCKS.map((k) => `<button data-k="${k}">${esc(t('hud.block.' + k))}</button>`).join('')}</div>
      <label class="field">${esc(t('set.hud.alpha'))} <b id="hed-ov"></b><input type="range" id="hed-o" min="0" max="100" step="5"></label>
      <label class="field">${esc(t('set.hud.width'))} <b id="hed-wv"></b><input type="range" id="hed-w" min="12" max="90" step="1"></label>
      <label class="field">${esc(t('set.hud.height'))} <b id="hed-hv"></b><input type="range" id="hed-h" min="0" max="80" step="2"></label>
      <label class="field">${esc(t('set.hud.scale'))} <b id="hed-sv"></b><input type="range" id="hed-s" min="60" max="180" step="5"></label>
      <p class="fine left">${esc(t('set.hud.drag'))}</p>
    </div>`;
  const hed = $('hed');
  hed.innerHTML = '<div class="hed-arena" id="hed-arena"><span>ARÈNE</span></div>' + BLOCKS.map((k) => `<div class="hed-b" data-k="${k}"><span>${esc(t('hud.block.' + k))}</span></div>`).join('');
  const els = Object.fromEntries([...hed.querySelectorAll('.hed-b')].map((e) => [e.dataset.k, e]));
  function paint() {
    const L = lay(), A = arenaRect(n), ae = $('hed-arena');
    if (ae) { ae.style.left = `${A.l}%`; ae.style.right = `${A.r}%`; ae.style.top = `${A.t}%`; ae.style.bottom = `${A.b}%`; }
    for (const k of BLOCKS) {
      const e = els[k]; place(e, L[k], 4, k, false);
      e.style.minHeight = `${L[k].hh > 0 ? L[k].hh : (BLOCK_H[k] * L[k].s) / 100}%`;
      e.classList.toggle('sel', k === selK);
    }
    box.querySelectorAll('#hed-blocks button').forEach((b) => b.classList.toggle('sel', b.dataset.k === selK));
    $('hed-o').value = String(Math.round(L[selK].o * 100)); $('hed-ov').textContent = `${Math.round(L[selK].o * 100)} %`;
    $('hed-h').value = String(Math.round(L[selK].hh)); $('hed-hv').textContent = L[selK].hh > 0 ? `${Math.round(L[selK].hh)} %` : t('set.hud.auto');
    $('hed-s').value = String(Math.round(L[selK].s)); $('hed-sv').textContent = `${Math.round(L[selK].s)} %`;
    $('hed-w').value = String(Math.round(L[selK].w)); $('hed-wv').textContent = `${Math.round(L[selK].w)} %`;
  }
  box.querySelectorAll('#hed-blocks button').forEach((b) => { b.onclick = () => { selK = b.dataset.k; paint(); }; });
  $('hed-o').oninput = () => { saveBlock(n, selK, { o: Number($('hed-o').value) / 100 }); paint(); onChange(); };
  $('hed-w').oninput = () => { saveBlock(n, selK, { w: Number($('hed-w').value) }); const f = pushOut(lay()[selK], selK, n); saveBlock(n, selK, { x: f.x, y: f.y }); paint(); onChange(); };
  const fix = () => { const f = pushOut(lay()[selK], selK, n); saveBlock(n, selK, { x: f.x, y: f.y }); paint(); onChange(); };
  $('hed-h').oninput = () => { const v = Number($('hed-h').value); saveBlock(n, selK, { hh: v < 8 ? 0 : v }); fix(); };
  $('hed-s').oninput = () => { saveBlock(n, selK, { s: Number($('hed-s').value) }); fix(); };
  let drag = null;
  hed.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.hed-b');
    if (!el) return;
    selK = el.dataset.k;
    const r = hed.getBoundingClientRect();
    drag = { k: selK, px: e.clientX, py: e.clientY, b: { ...lay()[selK] }, r, bw: el.offsetWidth, bh: el.offsetHeight };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignoré */ }
    paint(); e.preventDefault();
  });
  hed.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const spanX = Math.max(10, drag.r.width - drag.bw - 8), spanY = Math.max(10, drag.r.height - drag.bh - 8);
    const x = clamp(drag.b.x + ((e.clientX - drag.px) / spanX) * 100, 0, 100);
    const y = clamp(drag.b.y + ((e.clientY - drag.py) / spanY) * 100, 0, 100);
    saveBlock(n, drag.k, { x: Math.round(x), y: Math.round(y) });
    paint();
  });
  const end = () => { if (drag) { const k = drag.k; drag = null; const cur = lay()[k], fixed = pushOut(cur, k, n); if (fixed.x !== cur.x || fixed.y !== cur.y) { saveBlock(n, k, { x: fixed.x, y: fixed.y }); paint(); } onChange(); } };
  hed.addEventListener('pointerup', end); hed.addEventListener('pointercancel', end);
  paint();
  return { repaint: paint };
}
