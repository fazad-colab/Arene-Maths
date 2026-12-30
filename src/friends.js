// Amis, identité et invitations (v2.1) : colonne d'amis à droite (bannières + pastille « en ligne »), invitation en glissant
// la bannière vers la gauche, messages d'invitation à droite quelques secondes, panneau « Amis » (identifiant, recherche, demandes).
// Tout passe par le serveur (sondage léger toutes les ~5 s, seulement quand l'écran est visible et le joueur connecté).
import { t } from './i18n.js';
import { $, esc } from './util.js';
import * as RK from './ranked.js';
import { stickPreview } from './arena.js';
import { sanitizeOutfit } from './wardrobe.js';

const st = { friends: [], inbox: [], uid: null, guild: null, sig: '', open: null, toasted: new Set(), col: true, sheet: false, timer: 0, busy: false };
const SCREENS_ON = ['menu', 'salon'];
const errMsg = (e) => ({ OFFLINE: t('rk.err.offline'), TIMEOUT: t('rk.err.timeout'), NO_SERVER: t('rk.err.nosrv'), INSECURE: t('rk.badurl') }[e.message] ?? e.message);
const screen = () => document.body.dataset.screen || 'menu';
const look = (l) => ({ color: l?.color ?? '#93c5fd', outfit: sanitizeOutfit(l?.outfit) });
const WHERE = { lobby: ['on', 'fr.on'], room: ['room', 'fr.room'], playing: ['play', 'fr.playing'], off: ['off', 'fr.off'] };

function avatar(cv, l) { try { const k = look(l); stickPreview(cv, k.color, 'none', 0, null, k.outfit); } catch { /* canvas indisponible */ } }

// ---------- squelette (créé une fois) ----------
function build() {
  if ($('fr-col')) return;
  const col = document.createElement('aside'); col.id = 'fr-col'; col.className = 'hidden';
  col.innerHTML = `<div class="fr-head"><button id="fr-tg" aria-label="${esc(t('fr.title'))}">👥 <b id="fr-n">0</b></button><button id="fr-add" aria-label="${esc(t('fr.add'))}">＋<i id="fr-badge" class="hidden"></i></button></div><div id="fr-list"></div>`;
  const toasts = document.createElement('div'); toasts.id = 'fr-toasts';
  const sheet = document.createElement('div'); sheet.id = 'fr-sheet'; sheet.className = 'hidden';
  document.body.append(col, toasts, sheet);
  $('fr-tg').onclick = () => { st.col = !st.col; layout(); };
  $('fr-add').onclick = () => openSheet();
}
function layout() {
  const col = $('fr-col'); if (!col) return;
  const on = RK.loggedIn() && SCREENS_ON.includes(screen());
  col.classList.toggle('hidden', !on);
  col.classList.toggle('shut', !st.col);
  document.body.classList.toggle('fr-on', on);
}

// ---------- liste d'amis ----------
function render(force = false) {
  const sig = JSON.stringify([st.friends.map((f) => [f.uid, f.name, f.where, f.guild, f.look]), st.guild, st.open, st.inbox.length]);
  $('fr-n').textContent = st.friends.filter((f) => f.where !== 'off').length + '/' + st.friends.length;
  const bd = $('fr-badge'); bd.textContent = st.inbox.length; bd.classList.toggle('hidden', !st.inbox.length);
  if (sig === st.sig && !force) return; st.sig = sig;
  const list = $('fr-list');
  if (!st.friends.length) { list.innerHTML = `<p class="fr-empty">${esc(t('fr.empty'))}</p>`; return; }
  list.innerHTML = st.friends.map((f) => {
    const [cls, key] = WHERE[f.where] ?? WHERE.off;
    return `<div class="fr-it ${cls} ${st.open === f.uid ? 'open' : ''}" data-uid="${f.uid}">
      <div class="fr-act"><button data-a="room" aria-label="${esc(t('fr.inv.room'))}">🎮<small>${esc(t('fr.inv.room'))}</small></button>${st.guild ? `<button data-a="guild" aria-label="${esc(t('fr.inv.guild'))}">🛡<small>${esc(t('fr.inv.guild'))}</small></button>` : ''}</div>
      <div class="fr-bn"><canvas width="34" height="44"></canvas><div class="fr-tx"><b>${f.guild ? `<em>[${esc(f.guild)}]</em> ` : ''}${esc(f.name)}</b><small><i class="dot"></i>${esc(t(key))}</small></div></div></div>`;
  }).join('') + `<p class="fr-hint">${esc(t('fr.swipe'))}</p>`;
  list.querySelectorAll('.fr-it').forEach((el, i) => { avatar(el.querySelector('canvas'), st.friends[i].look); wire(el); });
}
// Glisser la bannière vers la gauche : les boutons d'invitation apparaissent derrière
const REVEAL = 96;
function wire(el) {
  const bn = el.querySelector('.fr-bn'), uid = el.dataset.uid;
  let x0 = 0, base = 0, dx = 0, moved = false, down = false;
  const set = (v, anim) => { bn.style.transition = anim ? 'transform .18s' : 'none'; bn.style.transform = `translateX(${v}px)`; };
  if (st.open === uid) set(-REVEAL, false);
  bn.addEventListener('pointerdown', (e) => { down = true; moved = false; x0 = e.clientX; base = st.open === uid ? -REVEAL : 0; dx = base; try { bn.setPointerCapture(e.pointerId); } catch { /* ignoré */ } });
  bn.addEventListener('pointermove', (e) => {
    if (!down) return; const d = e.clientX - x0; if (Math.abs(d) > 6) moved = true;
    dx = Math.max(-REVEAL, Math.min(0, base + d)); if (moved) set(dx, false);
  });
  const end = () => {
    if (!down) return; down = false;
    const open = moved ? dx < -REVEAL / 2 : st.open !== uid;   // un simple toucher ouvre / referme aussi (utile sans geste)
    if (open) { const prev = st.open; st.open = uid; if (prev && prev !== uid) { const o = $('fr-list').querySelector(`[data-uid="${prev}"] .fr-bn`); if (o) { o.style.transition = 'transform .18s'; o.style.transform = 'translateX(0)'; } } set(-REVEAL, true); } else { if (st.open === uid) st.open = null; set(0, true); }
    el.classList.toggle('open', st.open === uid);
  };
  bn.addEventListener('pointerup', end); bn.addEventListener('pointercancel', end);
  el.querySelector('.fr-act').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    b.disabled = true;
    try { await RK.invite(b.dataset.a, uid); const f = st.friends.find((x) => x.uid === uid); note(t(b.dataset.a === 'room' ? 'fr.sent.room' : 'fr.sent.guild', { n: f?.name ?? '' })); }
    catch (er) { note(errMsg(er), true); }
    b.disabled = false; st.open = null; set(0, true); el.classList.remove('open');
  };
}

// ---------- messages à droite (quelques secondes) ----------
function note(msg, bad = false) {
  const d = document.createElement('div'); d.className = 'fr-toast note' + (bad ? ' bad' : ''); d.textContent = msg;
  $('fr-toasts').appendChild(d); setTimeout(() => d.remove(), 4500);
}
const inviteText = (i) => {
  const n = i.from.name;
  if (i.kind === 'friend') return t('fr.toast.friend', { n });
  if (i.kind === 'guild') return t('fr.toast.guild', { n, g: i.guild?.tag ?? '' });
  const m = i.room?.kind === 'duel' ? (i.room.size === 2 ? '1 c 1' : '2 c 2') : t('sl.coop');
  return t('fr.toast.room', { n, m });
};
function toastInvite(i) {
  const d = document.createElement('div'); d.className = 'fr-toast'; d.dataset.id = i.id;
  d.innerHTML = `<canvas width="34" height="44"></canvas><p>${esc(inviteText(i))}</p><div class="fr-tb"><button class="primary" data-ok="1" aria-label="${esc(t('fr.accept'))}">✓</button><button class="ghost" data-ok="0" aria-label="${esc(t('fr.decline'))}">✕</button></div>`;
  avatar(d.querySelector('canvas'), i.from.look);
  d.onclick = (e) => { const b = e.target.closest('[data-ok]'); if (b) { d.remove(); answer(i, b.dataset.ok === '1'); } };
  $('fr-toasts').appendChild(d);
  setTimeout(() => d.remove(), 12000);   // elle reste dans le panneau Amis (badge) tant qu'elle est valable
}
async function answer(i, ok) {
  try {
    const r = await RK.inviteAnswer(i.id, ok);
    st.inbox = st.inbox.filter((x) => x.id !== i.id);
    if (ok && i.kind === 'room' && r.room) { closeSheet(); const m = await import('./screens/ranked.js'); m.openRoom(r.room); }
    else if (ok) note(t(i.kind === 'friend' ? 'fr.nowfriends' : 'fr.nowguild', { n: i.from.name }));
    poll(true);
  } catch (e) { note(errMsg(e), true); poll(true); }
  if ($('fr-sheet') && !$('fr-sheet').classList.contains('hidden')) drawSheet();
}

// ---------- sondage ----------
async function poll(now = false) {
  clearTimeout(st.timer);
  build(); layout();
  const next = (ms) => { st.timer = setTimeout(poll, ms); };
  if (!RK.loggedIn()) { st.friends = []; st.inbox = []; return next(8000); }
  if (document.hidden) return next(10000);   // appli en arrière-plan : on ne se déclare pas « en ligne »
  if (st.busy) return next(2000);
  st.busy = true;
  try {
    const r = await RK.social();
    st.uid = r.uid; st.guild = r.guild; st.friends = r.friends; st.inbox = r.inbox;
    render();
    if (SCREENS_ON.includes(screen())) for (const i of st.inbox) if (!st.toasted.has(i.id)) { st.toasted.add(i.id); toastInvite(i); }
    if (st.sheet) drawSheet();
  } catch { /* hors ligne : on réessaie */ }
  st.busy = false;
  next(SCREENS_ON.includes(screen()) ? 5000 : 15000);
}

// ---------- panneau Amis ----------
function openSheet() { st.sheet = true; $('fr-sheet').classList.remove('hidden'); drawSheet(); poll(true); }
function closeSheet() { st.sheet = false; const s = $('fr-sheet'); if (s) s.classList.add('hidden'); }
let found = null, query = '';
function drawSheet() {
  const sh = $('fr-sheet'); if (!sh) return;
  const rel = (r) => (r.rel === 'friend' ? `<span class="fr-tag">${esc(t('fr.isfriend'))}</span>` : r.rel === 'sent' ? `<span class="fr-tag">${esc(t('fr.requested'))}</span>` : `<button data-add="${r.uid}">${esc(t(r.rel === 'received' ? 'fr.accept' : 'fr.add'))}</button>`);
  const dotOf = (w) => `<i class="dot ${(WHERE[w] ?? WHERE.off)[0]}"></i>`;
  const keep = $('fr-q')?.value ?? query;
  sh.innerHTML = `<div class="fr-card"><div class="fr-ct"><h3>👥 ${esc(t('fr.title'))}</h3><button id="fr-x" class="ghost" aria-label="${esc(t('common.close'))}">✕</button></div>
    <div class="fr-id"><span>${esc(t('fr.myid'))}</span><b>#${esc(st.uid ?? '…')}</b><button id="fr-cp" class="ghost">📋</button></div>
    <div class="st-search"><input id="fr-q" type="text" maxlength="20" autocomplete="off" autocapitalize="off" placeholder="${esc(t('fr.search'))}" value="${esc(keep)}"><button id="fr-go" class="ghost">🔍</button></div>
    <div id="fr-res">${found ? (found.length ? found.map((r) => `<div class="fr-row"><canvas width="34" height="44" data-l="${esc(JSON.stringify(r.look ?? null))}"></canvas><div class="fr-tx"><b>${r.guild ? `<em>[${esc(r.guild)}]</em> ` : ''}${esc(r.name)}</b><small>${dotOf(r.where)}#${esc(r.uid)}</small></div>${rel(r)}</div>`).join('') : `<p class="fine">${esc(t('fr.nores'))}</p>`) : ''}</div>
    ${st.inbox.length ? `<h4>${esc(t('fr.inbox'))}</h4>${st.inbox.map((i) => `<div class="fr-row"><div class="fr-tx"><b>${esc(inviteText(i))}</b></div><button class="primary" data-a="${i.id}:1">✓</button><button class="ghost" data-a="${i.id}:0">✕</button></div>`).join('')}` : ''}
    <h4>${esc(t('fr.mine'))} (${st.friends.length})</h4>
    ${st.friends.map((f) => `<div class="fr-row ${f.where === 'off' ? 'dim' : ''}"><canvas width="34" height="44" data-l="${esc(JSON.stringify(f.look ?? null))}"></canvas><div class="fr-tx"><b>${f.guild ? `<em>[${esc(f.guild)}]</em> ` : ''}${esc(f.name)}</b><small>${dotOf(f.where)}${esc(t((WHERE[f.where] ?? WHERE.off)[1]))} · #${esc(f.uid)}</small></div><button class="ghost danger" data-rm="${f.uid}" aria-label="${esc(t('fr.remove'))}">🗑</button></div>`).join('') || `<p class="fine">${esc(t('fr.empty'))}</p>`}
    <div id="fr-msg" class="fine left"></div></div>`;
  sh.querySelectorAll('canvas[data-l]').forEach((cv) => { let l = null; try { l = JSON.parse(cv.dataset.l); } catch { /* ignoré */ } avatar(cv, l); });
  const msg = (m) => { const b = $('fr-msg'); if (b) b.textContent = m; };
  $('fr-x').onclick = closeSheet;
  sh.onclick = (e) => { if (e.target === sh) closeSheet(); };
  $('fr-cp').onclick = async () => { try { await navigator.clipboard.writeText('#' + st.uid); msg(t('fr.copied')); } catch { msg('#' + st.uid); } };
  const go = async () => {
    query = $('fr-q').value.trim(); if (!query) return;
    try { found = (await RK.findPlayers(query)).rows; drawSheet(); } catch (e) { msg(errMsg(e)); }
  };
  $('fr-go').onclick = go; $('fr-q').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  sh.querySelectorAll('[data-add]').forEach((b) => { b.onclick = async () => { b.disabled = true; try { const r = await RK.invite('friend', b.dataset.add); const f = found?.find((x) => x.uid === b.dataset.add); if (f) f.rel = r.friends ? 'friend' : 'sent'; poll(true); drawSheet(); } catch (e) { msg(errMsg(e)); b.disabled = false; } }; });
  sh.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { const [id, ok] = b.dataset.a.split(':'); const i = st.inbox.find((x) => x.id === Number(id)); if (i) answer(i, ok === '1'); }; });
  sh.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { if (!confirm(t('fr.removeq'))) return; try { await RK.friendRemove(b.dataset.rm); poll(true); } catch (e) { msg(errMsg(e)); } }; });
}

export function initFriends() {
  build(); layout();
  document.addEventListener('omnimath:screen', () => { layout(); if (SCREENS_ON.includes(screen())) poll(true); });
  document.addEventListener('omnimath:signed', () => { st.toasted.clear(); poll(true); });
  document.addEventListener('omnimath:auth', () => { st.friends = []; st.inbox = []; layout(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(true); });
  poll(true);
}
