// Saison du mois, boutique à jetons et compagnons (v2.8). Le serveur compte les réussites et le solde.
import { t, L } from '../i18n.js';
import { $, esc, page } from '../util.js';
import { store, settings, saveSettings } from '../store.js';
import * as RK from '../ranked.js';
import { ITEMS, equip } from '../wardrobe.js';
import { stickPreview } from '../arena.js';
import { getProfile } from '../store.js';
import { PETS, petOf, drawPet } from '../pet.js';
import { openDuel } from './quick.js';

let tab = 'season';
export async function openSeason(which = tab) {
  tab = which;
  page(t('sn.title'), `<p class="sub" role="status">${esc(t('ms.loading'))}</p>`, 'menu');
  try {
    await RK.ensureSession();
    render(await RK.season());
  } catch {
    page(t('sn.title'), `<div class="sn"><p class="sub">${esc(t('sn.offline'))}</p><button id="sn-retry" class="primary">${esc(t('qd.retry'))}</button></div>`, 'menu');
    $('sn-retry').onclick = () => openSeason();
  }
}

const tierCard = (d, x, i) => `<div class="ms-it ${x.claimed ? 'got' : ''}">
  <div class="ms-top"><span>${esc(t('sn.tier', { n: x.need }))}</span><b>${esc(t('sn.price', { n: `+${x.tokens}` }))}</b></div>
  <div class="bar"><i style="width:${Math.min(100, Math.round((100 * d.n) / x.need))}%"></i></div>
  <div class="ms-bot"><small>${Math.min(d.n, x.need)}/${x.need}</small>${x.claimed ? `<small>✔ ${esc(t('ms.got'))}</small>` : d.n >= x.need ? `<button class="primary small" data-tier="${i}">${esc(t('ms.claim'))}</button>` : ''}</div></div>`;

function shopCard(d, it, isPet) {
  const has = !it.price || d.owned.includes(it.id), on = isPet && petOf(settings().pet, d.owned).id === it.id;
  const action = has ? (isPet ? (on ? `<small>✔ ${esc(t('sn.on'))}</small>` : `<button class="small" data-pet="${it.id}">${esc(t('sn.use'))}</button>`) : `<small>✔ ${esc(t('sn.owned'))}</small>`)
    : `<button class="primary small" data-buy="${it.id}" ${d.balance >= it.price ? '' : 'disabled'}>${esc(t('sn.price', { n: it.price }))}</button>`;
  return `<div class="sn-it ${on ? 'sel' : ''}">${isPet ? (it.id === 'cherif' ? `<span class="sn-ico">${it.ico}</span>` : `<canvas width="90" height="70" data-draw="${it.id}"></canvas>`) : `<canvas width="56" height="72" data-wear="${it.id}"></canvas>`}<b>${esc(L(it.name))}</b>${isPet ? '' : `<small>${esc(t('wd.slot.' + it.slot))}</small>`}${action}</div>`;
}

function render(d, msg = '') {
  store.set('omnimath.owned', d.owned);
  const days = Math.max(1, Math.ceil(d.left_ms / 86_400_000));
  const body = tab === 'season'
    ? `<h3>${esc(t(`sn.th.${d.theme}`))}</h3><p class="fine">${esc(t('sn.ends', { n: days }))} · ${esc(t('sn.rule'))}</p>
       <div class="sn-grid">${d.tiers.map((x, i) => tierCard(d, x, i)).join('')}</div><button id="sn-play" class="primary">⚡ ${esc(t('ms.play'))}</button>`
    : tab === 'shop'
      ? `<p class="fine">${esc(t('sn.free'))}</p><div class="sn-grid">${ITEMS.filter((i) => i.price).map((i) => shopCard(d, i, false)).join('')}</div>`
      : `<div class="sn-grid">${PETS.map((p) => shopCard(d, p, true)).join('')}</div>`;
  page(t('sn.title'), `<div class="sn"><div class="sn-tabs">${['season', 'shop', 'pets'].map((k) => `<button data-tab="${k}" class="${k === tab ? 'sel' : ''}">${esc(t(`sn.tab.${k}`))}</button>`).join('')}<b class="sn-bal">${esc(t('sn.price', { n: d.balance }))}</b></div>
    <p class="sub" role="status">${esc(msg)}</p>${body}</div>`, 'menu');
  const root = document.querySelector('.sn');
  root.querySelectorAll('canvas[data-draw]').forEach((cv) => drawPet(cv.getContext('2d'), cv.dataset.draw, 45, 35, 28, 0.8));
  const me = getProfile();
  root.querySelectorAll('canvas[data-wear]').forEach((cv) => { const it = ITEMS.find((i) => i.id === cv.dataset.wear); stickPreview(cv, me.color, 'none', 0.2, null, equip(me.outfit, it.slot, it.id)); });
  const act = async (b, fn, ok) => { b.disabled = true; try { render(await fn(), ok); } catch (e) { render(d, e?.message || t('sn.offline')); } };
  root.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; render(d); }
    else if (b.dataset.tier) act(b, () => RK.seasonClaim(d.month, Number(b.dataset.tier)), t('sn.claimed'));
    else if (b.dataset.buy) act(b, () => RK.buy(b.dataset.buy), t('sn.bought'));
    else if (b.dataset.pet) { saveSettings({ pet: b.dataset.pet }); document.dispatchEvent(new Event('omnimath:pet')); render(d); }
    else if (b.id === 'sn-play') openDuel();
  };
}
