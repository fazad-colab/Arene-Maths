// « Mon équipe » : moi + 2 coéquipiers (nom, couleur, armoire), équipe (nom, couleur), voix.
// Menus séparés (pas de long défilement) : Équipe → Personnage → Armoire.
import { t, L, getLang } from '../i18n.js';
import { $, esc, page } from '../util.js';
import { CLASSES } from '../classes.js';
import { getProfile, saveSettings, DEFAULT_PROFILE } from '../store.js';
import { stickPreview } from '../arena.js';
import { speak, assignVoices } from '../chat.js';
import { SLOTS, SLOT_ICON, itemsOf, ITEM, equip, COLORS, unlocked } from '../wardrobe.js';
import { store } from '../store.js';
import * as RK from '../ranked.js';
import { DANCES } from '../rig.js';

export { COLORS };
const TEAM_COLORS = ['#5ab0ff', '#4ade80', '#fbbf24', '#c084fc', '#f472b6', '#2dd4bf'];
const swatches = (list, cur, attr) => list.map((c) => `<button class="sw ${c === cur ? 'sel' : ''}" ${attr}="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');

// Données du personnage i (0 = moi, 1-2 = coéquipiers) + écriture
function who(i) {
  const p = getProfile();
  if (i === 0) return { name: p.name, color: p.color, outfit: p.outfit, set: (k, v) => { const q = getProfile(); q[k] = v; saveSettings({ profile: q }); } };
  const a = p.alliesLook[i - 1];
  return {
    name: p.allies[i - 1] ?? '', color: a.color, outfit: a.outfit,
    set: (k, v) => { const q = getProfile(); if (k === 'name') q.allies[i - 1] = v; else q.alliesLook[i - 1][k] = v; saveSettings({ profile: q }); },
  };
}
const label = (i, w) => (w.name || (i === 0 ? t('prof.name.ph') : t('prof.ally', { n: i })));

// aperçu animé qui s'arrête seul quand le canvas quitte la page
function live(id, getter) {
  const t0 = performance.now();
  const draw = () => { const cv = $(id); if (!cv || !cv.isConnected) return false; const ts = (performance.now() - t0) / 1000, w = getter(); stickPreview(cv, w.color, 'none', ts, ts % 10 > 5 ? DANCES[Math.floor(ts / 10) % DANCES.length] : null, w.outfit); return true; };
  const iv = setInterval(() => { if (!draw()) clearInterval(iv); }, 60);
  draw();
}

export function openProfile() {
  const p = getProfile();
  const card = (i) => { const w = who(i); return `<button class="tm-card" data-i="${i}"><canvas id="tm-cv${i}" width="90" height="112"></canvas><b>${esc(label(i, w))}</b><small>${i === 0 ? esc(t('tm.me')) : esc(t('tm.mate', { n: i }))}</small></button>`; };
  page(t('prof.title'), `
    <div class="tm-head" style="--tc:${p.teamColor}"><b>${esc(p.teamName || t('tm.noname'))}</b></div>
    <div class="tm-cards">${card(0)}${card(1)}${card(2)}</div>
    <div class="tm-row"><button id="tm-team" class="ghost">⚑ ${esc(t('tm.team'))}</button><button id="tm-reset" class="ghost">${esc(t('prof.reset'))}</button></div>`, 'menu');
  $('page-body').querySelectorAll('.tm-card').forEach((b) => { const i = Number(b.dataset.i); live('tm-cv' + i, () => who(i)); b.onclick = () => openWho(i); });
  $('tm-team').onclick = openTeamBlock;
  $('tm-reset').onclick = () => { saveSettings({ profile: { ...DEFAULT_PROFILE } }); openProfile(); };
}

const backTo = (fn) => { $('page-back').onclick = fn; };

export function openWho(i) {
  const w = who(i), p = getProfile();
  const me = i === 0;
  page(me ? t('tm.me') : t('tm.mate', { n: i }), `
    <div class="prof-prev"><canvas id="pf-cv" width="150" height="190"></canvas></div>
    <div class="prof-form">
      <label class="field">${esc(t('prof.name'))}<input type="text" id="pf-name" maxlength="14" value="${esc(w.name)}" placeholder="${esc(me ? t('prof.name.ph') : t('prof.ally', { n: i }))}"></label>
      <div class="field">${esc(t('prof.color'))}<div class="sws" id="pf-colors">${swatches(COLORS, w.color, 'data-c')}</div></div>
      <button id="pf-wd" class="primary">👕 ${esc(t('wd.title'))}</button>
      ${me ? `<label class="field">${esc(t('cls.pick'))}<select id="pf-cls">${CLASSES.map((c) => `<option value="${c.id}" ${c.id === p.cls ? 'selected' : ''}>${esc(L(c.name))}</option>`).join('')}</select></label>
      <label class="field">${esc(t('prof.pitch'))}<input type="range" id="pf-pitch" min="50" max="190" step="5" value="${Math.round(p.pitch * 100)}"></label>
      <button id="pf-test" class="ghost">${esc(t('prof.test'))}</button>` : ''}
    </div>`, 'menu');
  backTo(openProfile);
  live('pf-cv', () => who(i));
  $('pf-name').oninput = () => who(i).set('name', $('pf-name').value.trim());
  $('pf-colors').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; who(i).set('color', b.dataset.c); $('pf-colors').querySelectorAll('.sw').forEach((x) => x.classList.toggle('sel', x === b)); };
  $('pf-wd').onclick = () => openWardrobe(i);
  if (me) {
    $('pf-cls').onchange = () => { const q = getProfile(); q.cls = $('pf-cls').value; saveSettings({ profile: q }); };
    $('pf-pitch').oninput = () => { const q = getProfile(); q.pitch = Number($('pf-pitch').value) / 100; saveSettings({ profile: q }); };
    $('pf-test').onclick = () => { const q = getProfile(); assignVoices([{ id: 'me' }], 'me', q.pitch); speak(q.name ? `${q.name} !` : t('prof.testmsg'), 'me', getLang(), { force: true }); };
  }
}

function openTeamBlock() {
  const p = getProfile();
  page(t('tm.team'), `<div class="prof-form">
    <label class="field">${esc(t('prof.teamname'))}<input type="text" id="pf-tname" maxlength="18" value="${esc(p.teamName)}"></label>
    <div class="field">${esc(t('prof.teamcolor'))}<div class="sws" id="pf-tcolors">${swatches(TEAM_COLORS, p.teamColor, 'data-t')}</div></div></div>`, 'menu');
  backTo(openProfile);
  $('pf-tname').oninput = () => { const q = getProfile(); q.teamName = $('pf-tname').value.trim(); saveSettings({ profile: q }); };
  $('pf-tcolors').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const q = getProfile(); q.teamColor = b.dataset.t; saveSettings({ profile: q }); $('pf-tcolors').querySelectorAll('.sw').forEach((x) => x.classList.toggle('sel', x === b)); };
}

// Armoire : onglets par catégorie, grille d'objets, aperçu animé (un objet par catégorie, toutes cumulables)
export function openWardrobe(i = 0, slot = 'head', fresh = true) {
  const have = store.get('omnimath.mastery', {});   // dernier relevé du serveur ; lui seul fait foi en ligne
  if (fresh && RK.loggedIn()) RK.profile().then((d) => { if (!d.mastery) return; const changed = JSON.stringify([d.mastery, d.owned]) !== JSON.stringify([have, store.get('omnimath.owned', [])]); store.set('omnimath.mastery', d.mastery); store.set('omnimath.owned', d.owned ?? []); if (changed && $('wd-grid')?.isConnected) openWardrobe(i, slot, false); }).catch(() => {});
  const owned = store.get('omnimath.owned', []);
  const w = who(i);
  const tabs = SLOTS.map((s) => `<button data-s="${s}" class="${s === slot ? 'sel' : ''}" title="${esc(t('wd.slot.' + s))}"><span>${SLOT_ICON[s]}</span><small>${esc(t('wd.slot.' + s))}</small></button>`).join('');
  const cur = w.outfit[slot];
  const cells = [{ id: '', name: { fr: 'Aucun', en: 'None' } }, ...itemsOf(slot)].map((it) => {
    const open = unlocked(it, have, owned);
    return `<button class="wd-it ${it.rank ?? ''} ${open ? '' : 'locked'} ${(cur || '') === it.id ? 'sel' : ''}" data-id="${it.id}" ${open ? '' : 'aria-disabled="true"'}><canvas width="56" height="72" data-id="${it.id}"></canvas><small>${esc(L(it.name))}</small>${it.rank ? `<em>${esc(t(`wd.${it.rank}`))}</em>` : ''}${open ? '' : `<small class="wd-need">🔒 ${it.price ? esc(t('sn.price', { n: it.price })) : `${have[it.axis] ?? 0}/${it.need} ${esc(t(`pf.ax.${it.axis}`))}`}</small>`}</button>`;
  }).join('');
  page(t('wd.title') + ' · ' + label(i, w), `
    <div class="wd-layout"><div class="wd-tabs" id="wd-tabs">${tabs}</div><div class="wd-grid" id="wd-grid">${cells}</div><div class="wd-prev"><canvas id="wd-cv" width="170" height="220"></canvas></div></div>`, 'menu');
  backTo(() => openWho(i));
  live('wd-cv', () => who(i));
  $('wd-grid').querySelectorAll('canvas').forEach((cv) => { const id = cv.dataset.id; stickPreview(cv, w.color, 'none', 0.2, null, equip(w.outfit, slot, id)); });
  $('wd-tabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) openWardrobe(i, b.dataset.s); };
  $('wd-grid').onclick = (e) => { const b = e.target.closest('.wd-it'); if (!b || b.classList.contains('locked')) return; w.set('outfit', equip(who(i).outfit, slot, b.dataset.id)); openWardrobe(i, slot, false); };
}
void ITEM;
