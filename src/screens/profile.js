// Personnalisation du personnage et de l'équipe (nom, couleur, accessoire, voix, alliés, couleur et nom d'équipe).
import { t } from '../i18n.js';
import { $, esc, page } from '../util.js';
import { CLASSES } from '../classes.js';
import { L } from '../i18n.js';
import { getProfile, saveSettings, DEFAULT_PROFILE } from '../store.js';
import { stickPreview, ACCESSORIES } from '../arena.js';
import { speak, assignVoices } from '../chat.js';
import { getLang } from '../i18n.js';

export const COLORS = ['#93c5fd', '#fca5a5', '#86efac', '#fde68a', '#c4b5fd', '#f9a8d4', '#fdba74', '#e2e8f0'];
const TEAM_COLORS = ['#5ab0ff', '#4ade80', '#fbbf24', '#c084fc', '#f472b6', '#2dd4bf'];

export function openProfile() {
  let p = getProfile();
  const swatches = (list, cur, attr) => list.map((c) => `<button class="sw ${c === cur ? 'sel' : ''}" ${attr}="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
  const body = page(t('prof.title'), `
    <div class="prof-prev"><canvas id="pf-cv" width="120" height="150"></canvas></div>
    <div class="prof-form">
      <label class="field">${esc(t('cls.pick'))}<select id="pf-cls">${CLASSES.map((c) => `<option value="${c.id}" ${c.id === p.cls ? 'selected' : ''}>${esc(L(c.name))}</option>`).join('')}</select></label>
      <label class="field">${esc(t('prof.name'))}<input type="text" id="pf-name" maxlength="14" value="${esc(p.name)}" placeholder="${esc(t('prof.name.ph'))}"></label>
      <div class="field">${esc(t('prof.color'))}<div class="sws" id="pf-colors">${swatches(COLORS, p.color, 'data-c')}</div></div>
      <div class="field">${esc(t('prof.acc'))}<div class="seg" id="pf-acc">${ACCESSORIES.map((a) => `<button data-a="${a}" class="${a === p.acc ? 'sel' : ''}">${esc(t('acc.' + a))}</button>`).join('')}</div></div>
      <label class="field">${esc(t('prof.pitch'))}<input type="range" id="pf-pitch" min="50" max="190" step="5" value="${Math.round(p.pitch * 100)}"></label>
      <button id="pf-test" class="ghost">${esc(t('prof.test'))}</button>
      <h3>${esc(t('prof.team'))}</h3>
      <label class="field">${esc(t('prof.teamname'))}<input type="text" id="pf-tname" maxlength="18" value="${esc(p.teamName)}"></label>
      <div class="field">${esc(t('prof.teamcolor'))}<div class="sws" id="pf-tcolors">${swatches(TEAM_COLORS, p.teamColor, 'data-t')}</div></div>
      <label class="field">${esc(t('prof.ally', { n: 1 }))}<input type="text" id="pf-a0" maxlength="14" value="${esc(p.allies[0] ?? '')}"></label>
      <label class="field">${esc(t('prof.ally', { n: 2 }))}<input type="text" id="pf-a1" maxlength="14" value="${esc(p.allies[1] ?? '')}"></label>
      <button id="pf-reset" class="ghost">${esc(t('prof.reset'))}</button>
    </div>`, 'menu');
  void body;
  let t0 = performance.now(), style = 0;
  const draw = () => { const cv = $('pf-cv'); if (!cv) return; const ts = (performance.now() - t0) / 1000; stickPreview(cv, p.color, p.acc, ts, ts % 12 > 6 ? ['bounce', 'disco', 'wave', 'robot', 'floss', 'spin'][Math.floor(ts / 12 + style) % 6] : null); };
  const iv = setInterval(() => { if (!$('pf-cv') || !$('pf-cv').isConnected) clearInterval(iv); else draw(); }, 60);
  const save = () => { saveSettings({ profile: p }); draw(); };
  $('pf-cls').onchange = () => { p.cls = $('pf-cls').value; save(); };
  $('pf-name').oninput = () => { p.name = $('pf-name').value.trim(); save(); };
  $('pf-tname').oninput = () => { p.teamName = $('pf-tname').value.trim(); save(); };
  $('pf-a0').oninput = () => { p.allies[0] = $('pf-a0').value.trim(); save(); };
  $('pf-a1').oninput = () => { p.allies[1] = $('pf-a1').value.trim(); save(); };
  $('pf-pitch').oninput = () => { p.pitch = Number($('pf-pitch').value) / 100; save(); };
  $('pf-colors').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; p.color = b.dataset.c; $('pf-colors').querySelectorAll('.sw').forEach((x) => x.classList.toggle('sel', x === b)); save(); };
  $('pf-tcolors').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; p.teamColor = b.dataset.t; $('pf-tcolors').querySelectorAll('.sw').forEach((x) => x.classList.toggle('sel', x === b)); save(); };
  $('pf-acc').onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; p.acc = b.dataset.a; $('pf-acc').querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); save(); };
  $('pf-test').onclick = () => { assignVoices([{ id: 'me' }], 'me', p.pitch); speak(p.name ? `${p.name} !` : t('prof.testmsg'), 'me', getLang(), { force: true }); };
  $('pf-reset').onclick = () => { saveSettings({ profile: { ...DEFAULT_PROFILE } }); openProfile(); };
  draw();
}
