// Amis, identité et invitations (v2.1) : colonne d'amis à droite (bannières + pastille « en ligne »), invitation en glissant
// la bannière vers la gauche, messages d'invitation à droite quelques secondes, panneau « Amis » (identifiant, recherche, demandes).
// Tout passe par le serveur (sondage léger toutes les ~5 s, seulement quand l'écran est visible et le joueur connecté).
import { t } from './i18n.js';
import { $, esc } from './util.js';
import * as RK from './ranked.js';
import { isNative } from './native.js';
import { GAME_URL } from './config.js';
import { phrase, ordered } from './phrases.js';
import { stickPreview } from './arena.js';
import { sanitizeOutfit } from './wardrobe.js';

const st = { blocked: [], talk: null, friends: [], inbox: [], uid: null, guild: null, sig: '', open: null, toasted: new Set(), col: true, sheet: false, timer: 0, busy: false };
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
  if (!st.friends.length) { list.innerHTML = ''; return; }   // colonne vide = rien (le panneau Amis explique) : jamais de texte posé sur le décor
  list.innerHTML = st.friends.map((f) => {
    const [cls, key] = WHERE[f.where] ?? WHERE.off;
    return `<div class="fr-it ${cls} ${st.open === f.uid ? 'open' : ''}" data-uid="${f.uid}">
      <div class="fr-act"><button data-a="room" aria-label="${esc(t('fr.inv.room'))}">🎮<small>${esc(t('fr.inv.room'))}</small></button>${st.guild ? `<button data-a="guild" aria-label="${esc(t('fr.inv.guild'))}">🛡<small>${esc(t('fr.inv.guild'))}</small></button>` : ''}</div>
      <div class="fr-bn"><canvas width="44" height="56"></canvas><div class="fr-tx"><b>${f.guild ? `<em>[${esc(f.guild)}]</em> ` : ''}${esc(f.name)}</b><small><i class="dot"></i>${esc(t(key))}</small></div></div></div>`;
  }).join('');
  list.querySelectorAll('.fr-it').forEach((el, i) => { avatar(el.querySelector('canvas'), st.friends[i].look); wire(el); });
}
// Glisser la bannière vers la gauche : les boutons d'invitation apparaissent derrière
const REVEAL = 120;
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
    st.uid = r.uid; st.guild = r.guild; st.friends = r.friends; st.inbox = r.inbox; st.blocked = r.blocked ?? [];
    for (const m of r.says ?? []) note(`${m.from.name} : ${phrase(m.k)}`);
    render();
    if (SCREENS_ON.includes(screen())) for (const i of st.inbox) if (!st.toasted.has(i.id)) { st.toasted.add(i.id); toastInvite(i); }
    if (st.sheet) drawSheet();
  } catch { /* hors ligne : on réessaie */ }
  st.busy = false;
  next(SCREENS_ON.includes(screen()) ? 5000 : 15000);
}

// ---------- lien d'invitation ----------
const friendUrl = (uid) => `${/^https:/.test(location.origin) && !isNative() ? location.origin + location.pathname : GAME_URL}?ami=${uid ?? ''}`;
export async function acceptFriendLink(uid) {
  try { await RK.ensureSession(); await RK.invite('friend', uid); note(t('fr.linksent')); poll(true); } catch (e) { note(errMsg(e), true); }
}

// ---------- panneau Amis ----------
function openSheet() { st.sheet = true; if (st.inbox.length) st.tab = 'req'; $('fr-sheet').classList.remove('hidden'); drawSheet(); poll(true); }
function closeSheet() { st.sheet = false; const s = $('fr-sheet'); if (s) s.classList.add('hidden'); }
let found = null, query = '';
st.tab = 'friends';
function drawSheet() {
  const sh = $('fr-sheet'); if (!sh) return;
  const rel = (r) => (r.rel === 'friend' ? `<span class="fr-tag">${esc(t('fr.isfriend'))}</span>` : r.rel === 'sent' ? `<span class="fr-tag">${esc(t('fr.requested'))}</span>` : `<button class="fr-b" data-add="${r.uid}">${esc(t(r.rel === 'received' ? 'fr.accept' : 'fr.add'))}</button>`);
  const stat = (w) => { const [c, k] = WHERE[w] ?? WHERE.off; return `<span class="fr-st ${c}">${esc(t(k))}</span>`; };
  const row = (o, right) => `<div class="fr-big ${o.where === 'off' ? 'dim' : ''} ${o.where ? (WHERE[o.where] ?? WHERE.off)[0] : ''}"><canvas width="44" height="56" data-l="${esc(JSON.stringify(o.look ?? null))}"></canvas><div class="fr-nm"><b>${o.guild ? `<em>[${esc(o.guild)}]</em> ` : ''}${esc(o.name)}</b><small>#${esc(o.uid)}</small></div>${o.where ? stat(o.where) : ''}<div class="fr-rt">${right}</div></div>`;
  const tabs = [['friends', t('fr.mine') + ` ${st.friends.filter((f) => f.where !== 'off').length}/${st.friends.length}`], ['req', t('fr.inbox') + (st.inbox.length ? ` (${st.inbox.length})` : '')], ['blocked', t('fr.blocked')], ['add', t('fr.add')]];
  let body = '';
  if (st.tab === 'friends' && st.talk && st.friends.some((f) => f.uid === st.talk)) body = `<h4>💬 ${esc(st.friends.find((f) => f.uid === st.talk).name)}</h4><div class="phr">${ordered().map((k) => `<button class="fr-b" data-say="${k}">${esc(phrase(k))}</button>`).join('')}</div><button class="fr-b" data-talk="">← ${esc(t('fr.mine'))}</button>`;
  else if (st.tab === 'friends') body = st.friends.map((f) => row(f, `<button class="fr-b" data-talk="${f.uid}" title="${esc(t('fr.say'))}">💬</button><button class="fr-b danger" data-block="${f.uid}" title="${esc(t('fr.block'))}">🚫</button>${f.where !== 'off' ? `<button class="fr-b" data-inv="room:${f.uid}" title="${esc(t('fr.inv.room'))}">🎮</button>` : ''}${st.guild ? `<button class="fr-b" data-inv="guild:${f.uid}" title="${esc(t('fr.inv.guild'))}">🛡</button>` : ''}<button class="fr-b danger" data-rm="${f.uid}" aria-label="${esc(t('fr.remove'))}">🗑</button>`)).join('') || `<div class="fr-none"><p>${esc(t('fr.empty'))}</p><button class="fr-b big" data-go="add">＋ ${esc(t('fr.add'))}</button></div>`;
  else if (st.tab === 'blocked') body = st.blocked.length ? st.blocked.map((b) => `<div class="fr-big"><div class="fr-nm"><b>${esc(b.name)}</b></div><button class="fr-b" data-unblock="${esc(b.uid)}">${esc(t('fr.unblock'))}</button></div>`).join('') : `<div class="fr-none"><p>${esc(t('fr.noblock'))}</p></div>`;
  else if (st.tab === 'req') body = st.inbox.map((i) => `<div class="fr-big"><canvas width="44" height="56" data-l="${esc(JSON.stringify(i.from.look ?? null))}"></canvas><div class="fr-nm"><b>${esc(inviteText(i))}</b></div><div class="fr-rt"><button class="fr-b ok" data-a="${i.id}:1">✓</button><button class="fr-b danger" data-a="${i.id}:0">✕</button></div></div>`).join('') || `<div class="fr-none"><p>${esc(t('fr.noreq'))}</p></div>`;
  else body = `<div class="fr-id"><span>${esc(t('fr.myid'))}</span><b>#${esc(st.uid ?? '…')}</b><button id="fr-cp" class="fr-b">📋</button></div>
    <div class="fr-find"><input id="fr-q" type="text" maxlength="20" autocomplete="off" autocapitalize="off" placeholder="${esc(t('fr.search'))}" value="${esc(query)}"><button id="fr-go" class="fr-b">🔍</button></div>
    ${found ? (found.length ? found.map((r) => row(r, rel(r))).join('') : `<div class="fr-none"><p>${esc(t('fr.nores'))}</p></div>`) : `<p class="fr-hintbig">${esc(t('fr.swipe'))}</p>`}`;
  sh.innerHTML = `<div class="fr-full"><nav class="fr-side"><h3>👥 ${esc(t('fr.title'))}</h3>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'sel' : ''}">${esc(l)}${k === 'req' && st.inbox.length ? '<i></i>' : ''}</button>`).join('')}<div class="fr-sp"></div><button id="fr-x" class="fr-close">✕ ${esc(t('common.close'))}</button></nav>
    <section class="fr-main"><div class="fr-scroll">${body}</div><div class="fr-foot"><span>${esc(t('fr.playwith'))}</span><button id="fr-sh" class="fr-b big">📤 ${esc(t('fr.share'))}</button></div><div id="fr-msg" class="fine left"></div></section></div>`;
  sh.querySelectorAll('canvas[data-l]').forEach((cv) => { let l = null; try { l = JSON.parse(cv.dataset.l); } catch { /* ignoré */ } avatar(cv, l); });
  const msg = (m) => { const b = $('fr-msg'); if (b) b.textContent = m; };
  $('fr-x').onclick = closeSheet;
  sh.querySelectorAll('[data-talk]').forEach((b) => { b.onclick = () => { st.talk = b.dataset.talk || null; drawSheet(); }; });
  sh.querySelectorAll('[data-say]').forEach((b) => { b.onclick = async () => { b.disabled = true; try { await RK.say({ uid: st.talk, k: Number(b.dataset.say) }); msg(t('fr.said')); } catch (e) { msg(errMsg(e)); } b.disabled = false; }; });
  sh.querySelectorAll('[data-block]').forEach((b) => { b.onclick = async () => { if (!confirm(t('fr.blockq'))) return; try { await RK.block(b.dataset.block); poll(true); } catch (e) { msg(errMsg(e)); } }; });
  sh.querySelectorAll('[data-unblock]').forEach((b) => { b.onclick = async () => { try { await RK.block(b.dataset.unblock, false); poll(true); } catch (e) { msg(errMsg(e)); } }; });
  sh.onclick = (e) => { if (e.target === sh) closeSheet(); };
  sh.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.tab; drawSheet(); }; });
  sh.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.go; drawSheet(); }; });
  $('fr-sh').onclick = async () => {
    const url = friendUrl(st.uid), text = t('fr.sharetx', { id: '#' + (st.uid ?? '') });
    try { if (navigator.share) await navigator.share({ title: t('app.title'), text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); msg(t('fr.copied')); } } catch { /* annulé */ }
  };
  if ($('fr-cp')) $('fr-cp').onclick = async () => { try { await navigator.clipboard.writeText('#' + st.uid); msg(t('fr.copied')); } catch { msg('#' + st.uid); } };
  if ($('fr-go')) {
    const go = async () => { query = $('fr-q').value.trim(); if (!query) return; try { found = (await RK.findPlayers(query)).rows; drawSheet(); } catch (e) { msg(errMsg(e)); } };
    $('fr-go').onclick = go; $('fr-q').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  }
  sh.querySelectorAll('[data-add]').forEach((b) => { b.onclick = async () => { b.disabled = true; try { const r = await RK.invite('friend', b.dataset.add); const f = found?.find((x) => x.uid === b.dataset.add); if (f) f.rel = r.friends ? 'friend' : 'sent'; poll(true); drawSheet(); } catch (e) { msg(errMsg(e)); b.disabled = false; } }; });
  sh.querySelectorAll('[data-inv]').forEach((b) => { b.onclick = async () => { const [k, uid] = b.dataset.inv.split(':'); b.disabled = true; try { await RK.invite(k, uid); const f = st.friends.find((x) => x.uid === uid); msg(t(k === 'room' ? 'fr.sent.room' : 'fr.sent.guild', { n: f?.name ?? '' })); } catch (e) { msg(errMsg(e)); } b.disabled = false; }; });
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
