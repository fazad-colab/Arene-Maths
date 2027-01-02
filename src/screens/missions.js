// Missions du jour et succès (v2.5). Le serveur compte et accorde les récompenses : rien n'est décidé sur l'appareil.
import { t } from '../i18n.js';
import { $, esc, show } from '../util.js';
import { progress, saveProgress } from '../store.js';
import { emptyDuel } from '../quick/duel.js';
import * as RK from '../ranked.js';
import { openDuel } from './quick.js';

const head = () => `<div class="qd-hd"><h2>🎯 ${esc(t('ms.title'))}</h2><button id="ms-out" class="ghost small">✕</button></div>`;
const out = () => { $('ms-out').onclick = () => show('menu'); };

export async function openMissions() {
  show('missions');
  $('missions').innerHTML = `${head()}<p class="sub" role="status">${esc(t('ms.loading'))}</p>`;
  out();
  try {
    await RK.ensureSession();
    render(await RK.missions());
  } catch {
    $('missions').innerHTML = `${head()}<div class="qd-friend">${esc(t('ms.offline'))}</div><button id="ms-retry" class="primary">${esc(t('qd.retry'))}</button>`;
    out(); $('ms-retry').onclick = openMissions;
  }
}

const card = (label, i) => `<div class="ms-it ${i.claimed ? 'got' : ''}">
  <div class="ms-top"><span>${esc(label)}</span><b>+${i.xp} XP</b></div>
  <div class="bar"><i style="width:${Math.round((100 * i.n) / i.goal)}%"></i></div>
  <div class="ms-bot"><small>${i.n}/${i.goal}</small>${i.claimed ? `<small>✔ ${esc(t('ms.got'))}</small>` : i.n >= i.goal ? `<button class="primary small" data-k="${esc(i.key)}">${esc(t('ms.claim'))}</button>` : ''}</div></div>`;

function render(d) {
  const h = Math.floor(d.reset_ms / 3_600_000), m = Math.floor((d.reset_ms % 3_600_000) / 60_000);
  // Succès : pour chaque catégorie, seul le premier palier non réclamé est affiché
  const next = [...new Set(d.badges.map((b) => b.id))].map((id) => {
    const tiers = d.badges.filter((b) => b.id === id);
    return tiers.find((b) => !b.claimed) ?? tiers.at(-1);
  });
  $('missions').innerHTML = `${head()}<p id="ms-msg" class="sub" role="status"></p>
    <h3>${esc(t('ms.daily'))}</h3><p class="fine">${esc(t('ms.reset', { h, m }))}</p>
    ${d.missions.map((i) => card(t(`ms.m.${i.id}`), i)).join('')}
    <h3>${esc(t('ms.badges'))}</h3>
    ${next.map((i) => card(t(`ms.a.${i.id}`, { n: i.goal }), i)).join('')}
    <button id="ms-play" class="primary">⚡ ${esc(t('ms.play'))}</button>`;
  out();
  $('ms-play').onclick = () => openDuel();
  $('missions').querySelectorAll('[data-k]').forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await RK.claim(b.dataset.k);
        const pr = progress(); pr.duel = { ...emptyDuel(), ...pr.duel }; pr.duel.xp += r.gain; saveProgress(pr);
        render(r);
        $('ms-msg').textContent = t('qd.xp', { n: `+${r.gain}` });
      } catch { openMissions(); }
    };
  });
}
