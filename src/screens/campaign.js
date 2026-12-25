// Écran de campagne : étapes, étoiles, déblocage.
import { STAGES, isUnlocked } from '../campaign.js';
import { t, L } from '../i18n.js';
import { esc, page, stars } from '../util.js';
import { progress, getProfile } from '../store.js';
import { CLASSES, classIndex } from '../classes.js';

export function openCampaign(api) {
  const pr = progress();
  const total = STAGES.reduce((a, s) => a + (pr.stages[s.id] ?? 0), 0);
  const body = page(t('camp.title'),
    `<p class="fine left">${esc(t('camp.sub', { n: total, m: STAGES.length * 3 }))}</p>` +
    STAGES.map((s, i) => {
      const open = isUnlocked(pr, i);
      const head = i === 0 || STAGES[i - 1].cls !== s.cls ? `<h3 class="cls-h ${s.cls === classIndex(getProfile().cls) ? 'mine' : ''}">${esc(L(CLASSES[s.cls].name))}</h3>` : '';
      return head + `<button class="item ${open ? '' : 'locked'}" data-i="${i}" ${open ? '' : 'disabled'}>
        <span><b>${i + 1}. ${esc(L(s.title))}</b><br><small>${esc(t('lvl.' + s.level))} · ${esc(t('mode.' + s.mode))} · ${esc(t('diff.' + s.diff))}<br>${esc(L(s.text))}</small></span>
        <span class="st">${open ? stars(pr.stages[s.id] ?? 0) : '🔒'}</span></button>`;
    }).join('') + `<p class="fine left">${esc(t('camp.rules'))}</p>`, 'menu');
  body.onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (b && !b.disabled) api.startStage(STAGES[Number(b.dataset.i)]);
  };
}
