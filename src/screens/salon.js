// Salons classés (v2.0) : chaque mode classé a son propre salon — son monde, ton équipe de vrais joueurs, ses boutons.
//   • Classé Battle : solo, ou coopération à deux (même graine, chaque partie rejouée par le serveur, scores additionnés).
//   • Classé Clash  : solo contre le Chérif, ou duel 1c1 / 2c2 contre de vrais joueurs (chaque coup validé par le serveur).
// Un salon d'attente (code à 5 caractères, places par équipe) précède chaque partie en ligne. Aucune dépendance.
import { t, L } from '../i18n.js';
import { $, esc, show, page } from '../util.js';
import { getProfile, settings, progress } from '../store.js';
import { drawRig, poseOf } from '../rig.js';
import { sanitizeOutfit, EMOTES } from '../wardrobe.js';
import { drawWorld, newActor, actorPose, DUELS } from '../lobby.js';
import { sfx } from '../fx.js';
import { CLASSES, classIndex } from '../classes.js';
import { ROLES } from '../engine/game.js';
import { roleOfSlot } from '../pvp.js';
import * as RK from '../ranked.js';
import { phrase, ordered } from '../phrases.js';
import { rankBanner } from './puzzles.js';
import { store } from '../store.js';
import { playBattle } from './battle.js';
import { menu, rankedCtx, send } from './ranked.js';

const THEME = { battle: ['#1b0d0a', '#3d1b12', '#55301f'], clash: ['#070b24', '#12305c', '#2c2072'] };
const errMsg = (e) => ({ INSECURE: t('rk.badurl'), NO_SERVER: t('rk.err.nosrv'), OFFLINE: t('rk.err.offline'), TIMEOUT: t('rk.err.timeout') }[e.message] ?? e.message);
const lookOf = (s) => (s?.look ? { color: s.look.color, outfit: sanitizeOutfit(s.look.outfit) } : { color: '#93c5fd', outfit: {} });

let built = false, raf = 0, pollTimer = 0, hooks = null;
let S = { mode: 'battle', room: null, fmt: 2, level: 1, ci: 0, pub: true, actors: {}, sig: '' };

// ---------- structure (construite une seule fois) ----------
function build() {
  if (built) return; built = true;
  $('salon').innerHTML = `<canvas id="sl-world" aria-hidden="true"></canvas><canvas id="sl-hero"></canvas>
    <div class="sl-top"><button id="sl-back" class="lb-ico" aria-label="Retour">←</button><div class="sl-title"><b id="sl-t"></b><small id="sl-s"></small></div><button id="sl-acc" class="lb-ico" aria-label="Compte">👤</button></div>
    <div id="sl-panel" class="sl-panel"></div>`;
  $('sl-back').onclick = leave;
  $('sl-acc').onclick = () => hooks?.account?.();
  $('sl-hero').addEventListener('pointerdown', (e) => {   // un toucher sur moi : emote
    const r = $('sl-hero').getBoundingClientRect(), x = e.clientX - r.left;
    const me = geom.find((g) => g.me); if (!me || Math.abs(x - me.x) > me.h * 0.35) return;
    const em = EMOTES[(Math.random() * EMOTES.length) | 0], tm = performance.now() / 1000;
    me.actor.em = { kind: em.kind, style: em.style, ico: em.ico, until: tm + 4 }; me.actor.next = tm + 12; sfx('click');
  });
  window.addEventListener('resize', () => { if (!$('salon').classList.contains('hidden')) resize(); });
}

// ---------- entrée ----------
export function openSalon(mode, h) {
  build(); hooks = h ?? hooks; S.mode = mode;
  const mine = classIndex(getProfile().cls);
  S.ci = Math.min(S.ci, mine); S.level = mine >= 7 ? 2 : 1;
  show('salon'); resize();
  $('sl-t').textContent = t(mode === 'battle' ? 'sl.battle' : 'sl.clash');
  S.room = null; S.sig = '';
  home();
  if (!raf) raf = requestAnimationFrame(frame);
  resume();
}
// Si une salle t'attend déjà (appli fermée par erreur, retour au salon…) : on la reprend, ou on propose de reprendre la partie en cours
async function resume() {
  try {
    const m = await RK.roomMine(); if (!m.room || $('salon').classList.contains('hidden')) return;
    const r = m.room;
    if (r.state === 'open') return enter(r);
    $('sl-panel').innerHTML = `<div class="goal">⚠ ${esc(t('sl.inprogress'))}</div><div class="sl-row"><button id="sl-resume" class="primary">▶ ${esc(t('sl.resume'))}</button><button id="sl-quit" class="ghost danger">${esc(t('sl.leave'))}</button></div>`;
    $('sl-resume').onclick = async () => { try { launch(await RK.roomGet(r.id, 0)); } catch (e) { say(errMsg(e)); } };
    $('sl-quit').onclick = async () => { await RK.roomLeave().catch(() => {}); home(); };
  } catch { /* hors ligne : le salon reste utilisable pour le solo */ }
}

function leave() {
  stopPoll(); if (matchTimer) { stopMatch(); RK.matchLeave().catch(() => {}); }
  if (S.room && S.room.state === 'open') RK.roomLeave().catch(() => {});
  S.room = null;
  show('menu');
}
const stopPoll = () => { clearTimeout(pollTimer); pollTimer = 0; };

// ---------- accueil du salon ----------
function seg(id, vals, cur, label) { return `<div class="seg" id="${id}">${vals.map((v) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'sel' : ''}">${esc(label(v))}</button>`).join('')}</div>`; }
function home() {
  stopPoll(); S.room = null; S.sig = '';
  const battle = S.mode === 'battle', mine = classIndex(getProfile().cls), pr = progress();
  const unlocked = (i) => i <= mine || (pr.battle?.[CLASSES[i - 1]?.id]?.stars ?? 0) > 0;
  $('sl-s').textContent = t(battle ? 'sl.battle.sub' : 'sl.clash.sub');
  $('sl-panel').innerHTML = `
    <div class="sl-row">
      <button id="sl-solo">🏆 ${esc(t('sl.solo'))}</button>
      <button id="sl-match" class="primary">⚡ ${esc(t('sl.match'))}</button>
      <button id="sl-find">🔎 ${esc(t('sl.find'))}</button>
      <button id="sl-host">➕ ${esc(t('sl.create'))}</button>
    </div>
    <div class="sl-opts">
      ${battle ? `<label class="sl-f">${esc(t('sl.class'))}<select id="sl-ci">${CLASSES.map((c, i) => `<option value="${i}" ${i === S.ci ? 'selected' : ''} ${unlocked(i) ? '' : 'disabled'}>${esc(L(c.name))}</option>`).join('')}</select></label>`
        : `${seg('sl-fmt', [2, 4], S.fmt, (v) => (v === 2 ? '1 c 1' : '2 c 2'))}${seg('sl-lv', [0, 1, 2, 3], S.level, (v) => t('lvl.' + v))}`}
      <label class="check"><input type="checkbox" id="sl-pub" ${S.pub ? 'checked' : ''}> ${esc(t('sl.public'))}</label>
      <div class="sl-join"><input id="sl-code" maxlength="5" autocomplete="off" autocapitalize="characters" placeholder="${esc(t('sl.code'))}"><button id="sl-jb">${esc(t('sl.join'))}</button></div>
    </div>
    <div class="sl-row sl-mini"><button id="sl-lb" class="ghost">${esc(t('rk.lb'))}</button><button id="sl-w" class="ghost">${esc(t('rk.weapons'))}</button><button id="sl-r" class="ghost">${esc(t('rk.rules.t'))}</button></div>
    <div id="sl-msg" class="fine left"></div>`;
  $('sl-solo').onclick = () => (battle ? hooks.pickBattle() : hooks.pickClash());
  $('sl-lb').onclick = () => hooks.board(battle ? 'battle' : 'clash');
  $('sl-w').onclick = () => hooks.weaponsPage();
  $('sl-r').onclick = () => hooks.rules();
  if (battle) $('sl-ci').onchange = () => { S.ci = Number($('sl-ci').value); };
  else {
    $('sl-fmt').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { S.fmt = Number(b.dataset.v); home(); } };
    $('sl-lv').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { S.level = Number(b.dataset.v); home(); } };
  }
  $('sl-pub').onchange = () => { S.pub = $('sl-pub').checked; };
  $('sl-host').onclick = () => run(() => RK.roomCreate(battle ? { kind: 'coop', ci: S.ci, public: S.pub } : { kind: 'duel', size: S.fmt, level: S.level, public: S.pub }));
  $('sl-jb').onclick = () => { const c = $('sl-code').value.trim(); if (c) run(() => RK.roomJoin({ code: c })); };
  $('sl-code').onkeydown = (e) => { if (e.key === 'Enter') $('sl-jb').click(); };
  $('sl-find').onclick = find;
  $('sl-match').onclick = startMatch;
}
const say = (m) => { const b = $('sl-msg'); if (b) b.textContent = m; };
async function run(fn) {
  say('…');
  try { enter(await fn()); } catch (e) {
    if (e.data?.room) { try { const r = await RK.roomGet(e.data.room, 0); return r.state === 'playing' ? launch(r) : enter(r); } catch { /* repli : message */ } }
    say(errMsg(e));
  }
}

// ---------- matching (v2.2) : même niveau, 30 s d'attente, puis des bots complètent ----------
let matchTimer = 0;
const stopMatch = () => { clearTimeout(matchTimer); matchTimer = 0; };
async function startMatch() {
  const battle = S.mode === 'battle';
  say('…');
  try {
    await RK.matchJoin(battle ? { kind: 'coop', ci: S.ci } : { kind: 'duel', size: S.fmt, level: S.level });
    matchWaitUI();
  } catch (e) {
    if (e.data?.room) { try { return launch(await RK.roomGet(e.data.room, 0)); } catch { /* repli */ } }
    say(errMsg(e));
  }
}
function matchWaitUI() {
  stopPoll(); stopMatch();
  const battle = S.mode === 'battle';
  const info = battle ? esc(L(CLASSES[S.ci]?.name ?? '')) : `${S.fmt === 2 ? '1 c 1' : '2 c 2'} · ${esc(t('lvl.' + S.level))}`;
  $('sl-panel').innerHTML = `<h3>⚡ ${esc(t('sl.match'))}</h3><p class="fine">${info}</p>
    <div class="sl-wait"><div class="sl-bar"><i id="sl-bari"></i></div><b id="sl-cd">30</b></div>
    <p class="fine left" id="sl-mq">${esc(t('sl.match.looking'))}</p>
    <p class="fine left">🤖 ${esc(t('sl.match.bots'))}</p>
    <div class="sl-row"><button id="sl-mc" class="ghost danger">${esc(t('sl.match.cancel'))}</button></div><div id="sl-msg" class="fine left"></div>`;
  $('sl-mc').onclick = async () => { stopMatch(); await RK.matchLeave().catch(() => {}); home(); };
  const tick3 = async () => {
    if ($('salon').classList.contains('hidden') || !$('sl-cd')) return stopMatch();
    try {
      const m = await RK.matchPoll();
      if (m.status === 'found') { stopMatch(); return launch(m.room); }
      if (m.status === 'idle') { stopMatch(); return home(); }
      const left = Math.max(0, Math.ceil((m.wait_ms - m.waited_ms) / 1000));
      $('sl-cd').textContent = left; $('sl-bari').style.width = Math.min(100, (m.waited_ms / m.wait_ms) * 100) + '%';
      $('sl-mq').textContent = t('sl.match.queued', { n: m.queued, k: m.need });
    } catch (e) { if (e.status === 401) { stopMatch(); return home(); } }
    matchTimer = setTimeout(tick3, 1900);
  };
  tick3();
}

// « JOUER » depuis le lobby : le salon s'ouvre et la recherche part tout de suite
export function autoMatch() { setTimeout(() => { if ($('sl-match') && !$('salon').classList.contains('hidden')) startMatch(); }, 0); }

// ---------- trouver une partie publique ----------
async function find() {
  const battle = S.mode === 'battle';
  say('…');
  try {
    const r = await RK.roomList(battle ? 'coop' : 'duel', battle ? 2 : S.fmt);
    $('sl-panel').innerHTML = `<h3>🔎 ${esc(t('sl.find'))}</h3>
      <div class="sl-list">${r.rows.length ? r.rows.map((x) => `<button class="sl-rm" data-id="${x.id}"><b>${esc(x.host)}</b><span>${x.n}/${x.size}</span><small>${battle ? esc(L(CLASSES[x.ci]?.name ?? '')) : esc(t('lvl.' + x.level))}</small></button>`).join('')
        : `<p class="fine">${esc(t('sl.none'))}</p>`}</div>
      <div class="sl-row"><button id="sl-new" class="primary">➕ ${esc(t('sl.create'))}</button><button id="sl-bk" class="ghost">${esc(t('puz.back'))}</button></div><div id="sl-msg" class="fine left"></div>`;
    $('sl-bk').onclick = home;
    $('sl-new').onclick = () => run(() => RK.roomCreate(battle ? { kind: 'coop', ci: S.ci, public: true } : { kind: 'duel', size: S.fmt, level: S.level, public: true }));
    $('sl-panel').querySelectorAll('.sl-rm').forEach((b) => { b.onclick = () => run(() => RK.roomJoin({ id: Number(b.dataset.id) })); });
  } catch (e) { say(errMsg(e)); }
}

// ---------- salle d'attente ----------
export function enterRoom(room) { enter(room); }
function enter(room) { S.room = room; S.sig = ''; drawRoom(); schedule(); }
function schedule() { stopPoll(); pollTimer = setTimeout(tick, 1800); }
async function tick() {
  if (!S.room || $('salon').classList.contains('hidden')) return;
  try {
    const r = await RK.roomGet(S.room.id, 0);
    S.room = r;
    if (r.state === 'playing') return launch(r);
    drawRoom();
  } catch (e) {
    if (e.status === 404) { S.room = null; home(); say(t('sl.closed')); return; }
  }
  schedule();
}
function launch(room) {
  stopPoll();
  if (room.kind === 'duel') { rankedCtx()?.startDuel?.(room); return; }
  RK.roomSeed(room.id).then((sd) => {
    playBattle({ ci: room.ci, team: false, role: 'alg', ranked: { seed: sd.seed, done: (rec, st) => send(sd.token, rec, 'battle', st, room.id) } });
  }).catch((e) => { say(errMsg(e)); });
}
// phrases dites dans la salle : bulle sur la place de celui qui parle
function drawSays(r) {
  for (const m of r.says ?? []) {
    const seat = $('sl-panel').querySelector(`[data-seat="${m.slot}"]`);
    if (!seat || seat.querySelector(`[data-say-id="${m.id}"]`)) continue;
    seat.querySelectorAll('.sl-bubble').forEach((b) => b.remove());
    const b = document.createElement('span'); b.className = 'sl-bubble'; b.dataset.sayId = m.id; b.textContent = phrase(m.k);
    seat.appendChild(b); setTimeout(() => b.remove(), 6000);
  }
}
function drawRoom() {
  const r = S.room; if (!r) return;
  const sig = JSON.stringify([r.state, r.public, r.seats.map((s) => [s.slot, s.name, s.host, s.bot, JSON.stringify(s.look)])]);
  if (sig === S.sig) { drawSays(r); return; } S.sig = sig;
  const duel = r.kind === 'duel', full = duel ? r.seats.length === r.size : r.seats.length >= 2;
  const seat = (slot) => {
    const s = r.seats.find((x) => x.slot === slot);
    const role = duel && r.size === 4 ? `<small>${esc(ROLES[roleOfSlot(4, slot)].name)}</small>` : '';
    if (s) return `<div data-seat="${slot}" class="sl-seat ${s.me ? 'me' : ''} ${s.bot ? 'bot' : ''}">${s.host ? '👑 ' : ''}${s.bot ? '🤖 ' : ''}${esc(s.name)}${s.bot ? `<small>${esc(t('sl.bot'))}</small>` : role}${r.host && s.bot ? `<button class="sl-rmbot ghost" data-slot="${slot}" aria-label="−">✕</button>` : ''}</div>`;
    return `<div class="sl-freebox"><button class="sl-free" data-slot="${slot}">＋ ${esc(t('sl.sit'))}${role}</button>${r.host && duel ? `<button class="sl-addbot ghost" data-slot="${slot}">🤖 ${esc(t('sl.addbot'))}</button>` : ''}</div>`;
  };
  const teams = duel
    ? `<div class="sl-teams"><div class="sl-team"><h4>${esc(t('sl.teamA'))}</h4>${[0, 2].filter((s) => s < r.size).map(seat).join('')}</div><div class="sl-vs">VS</div><div class="sl-team"><h4>${esc(t('sl.teamB'))}</h4>${[1, 3].filter((s) => s < r.size).map(seat).join('')}</div></div>`
    : `<div class="sl-teams"><div class="sl-team"><h4>${esc(t('sl.team'))}</h4>${[0, 1].map(seat).join('')}</div></div>`;
  const info = duel ? `${r.size === 2 ? '1 c 1' : '2 c 2'} · ${esc(t('lvl.' + r.level))}` : `${esc(L(CLASSES[r.ci]?.name ?? ''))} · ${esc(t('sl.coop'))}`;
  $('sl-s').textContent = info;
  $('sl-panel').innerHTML = `<div class="sl-code"><span>${esc(t('sl.codeis'))}</span><b>${esc(r.code)}</b><button id="sl-cp" class="ghost">📋</button></div>
    ${teams}
    <div class="sl-says">${ordered().map((k) => `<button class="ghost" data-k="${k}">${esc(phrase(k))}</button>`).join('')}</div>
    <p class="fine left sl-rule">${esc(t(duel ? 'sl.rule.duel' : 'sl.rule.coop'))}</p>
    ${r.host ? `<label class="check"><input type="checkbox" id="sl-pubr" ${r.public ? 'checked' : ''}> 📣 ${esc(t('sl.publish'))}</label>` : ''}
    ${r.seats.some((x) => x.bot) ? `<p class="fine left">🤖 ${esc(t('sl.trainnote'))}</p>` : ''}
    <div class="sl-row">${r.host ? `<button id="sl-go" class="primary" ${full ? '' : 'disabled'}>▶ ${esc(t('sl.start'))}</button>` : `<span class="fine">${esc(t('sl.waithost'))}</span>`}<button id="sl-lv" class="ghost danger">${esc(t('sl.leave'))}</button></div><div id="sl-msg" class="fine left">${full ? '' : esc(t('sl.waiting'))}</div>`;
  $('sl-panel').querySelector('.sl-says').onclick = async (e) => { const b = e.target.closest('[data-k]'); if (!b) return; try { await RK.say({ k: Number(b.dataset.k) }); tick(); } catch (er) { say(errMsg(er)); } };
  drawSays(r);
  $('sl-lv').onclick = async () => { stopPoll(); await RK.roomLeave().catch(() => {}); S.room = null; home(); };
  $('sl-cp').onclick = async () => { try { if (navigator.share) await navigator.share({ title: t('app.title'), text: t('sl.sharetx', { c: r.code }) }); else await navigator.clipboard.writeText(r.code); say(t('sl.copied')); } catch { /* annulé */ } };
  if ($('sl-go')) $('sl-go').onclick = () => run(async () => { const x = await RK.roomStart(r.id); return x; });
  if ($('sl-pubr')) $('sl-pubr').onchange = () => RK.roomPublic(r.id, $('sl-pubr').checked).then((x) => { S.room = { ...S.room, public: x.public ?? $('sl-pubr').checked }; }).catch((e) => say(errMsg(e)));
  $('sl-panel').querySelectorAll('.sl-addbot').forEach((b) => { b.onclick = () => RK.roomBot(r.id, { slot: Number(b.dataset.slot) }).then(() => tick()).catch((e) => say(errMsg(e))); });
  $('sl-panel').querySelectorAll('.sl-rmbot').forEach((b) => { b.onclick = () => RK.roomBot(r.id, { slot: Number(b.dataset.slot), remove: true }).then(() => tick()).catch((e) => say(errMsg(e))); });
  $('sl-panel').querySelectorAll('.sl-free').forEach((b) => { b.onclick = () => run(() => RK.roomSeat(r.id, Number(b.dataset.slot))); });
}

// ---------- résultat d'un duel ----------
export function duelResult(room, mySlot) {
  const w = room.winner, mine = mySlot % 2, win = w === mine, draw = w === -1;
  const rows = (room.seats ?? []).map((s) => `<tr class="${s.me ? 'me' : ''}"><td>${s.slot % 2 === 0 ? 'A' : 'B'}</td><td>${s.bot ? '🤖 ' : ''}${esc(s.name)}</td><td>${room.ratings?.[s.slot] !== undefined ? Math.round(room.ratings[s.slot]) : '—'}</td></tr>`).join('');
  const why = room.reason === 'forfeit' ? t('sl.forfeit') : '';
  const run = store.get('omnimath.winrun', { n: 0, room: null });
  if (run.room !== room.id) { run.n = win ? run.n + 1 : 0; run.room = room.id; store.set('omnimath.winrun', run); }
  const body = page(t('sl.result'), `<div class="result ${win ? 'win' : draw ? '' : 'lose'}"><h3>${win ? '🏆 ' + esc(t('end.win')) : draw ? '🤝 ' + esc(t('end.draw')) : '💥 ' + esc(t('end.lose'))}</h3>${why ? `<p class="fine">${esc(why)}</p>` : ''}${run.n > 1 ? `<p class="fine">🔥 ${esc(t('qd.run', { n: run.n }))}</p>` : ''}</div>${rankBanner()}
    <table class="bk-t"><thead><tr><th>${esc(t('sl.team'))}</th><th>${esc(t('rk.pseudo'))}</th><th>${esc(t('sl.rating'))}</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="fine left">${esc(t(room.rated ? 'sl.rated' : room.training ? 'sl.trainres' : 'sl.unrated'))}</p>
    <div class="row"><button id="sl-lb2" class="primary">${esc(t('rk.lb'))}</button><button id="sl-again" class="ghost">${esc(t('sl.backsalon'))}</button></div>`, 'menu');
  $('page-back').onclick = () => menu('clash');
  $('sl-again').onclick = () => menu('clash');
  $('sl-lb2').onclick = () => duelBoard(room.size === 4 ? 'v2' : 'v1');
  void body;
}
async function duelBoard(bucket) {
  const body = page(t('sl.duelboard'), `<div class="seg" id="sl-tabs"><button data-b="v1" class="${bucket === 'v1' ? 'sel' : ''}">1 c 1</button><button data-b="v2" class="${bucket === 'v2' ? 'sel' : ''}">2 c 2</button></div><div id="sl-rows" class="fine">…</div><div class="row"><button id="sl-bk2" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu');
  $('sl-bk2').onclick = () => menu('clash'); $('page-back').onclick = () => menu('clash');
  body.querySelector('#sl-tabs').onclick = (e) => { const b = e.target.closest('[data-b]'); if (b) duelBoard(b.dataset.b); };
  try {
    const r = await RK.leaderboard('duel', bucket), me = RK.rkState().name;
    $('sl-rows').innerHTML = r.rows.length ? `<table class="bk-t"><thead><tr><th>#</th><th>${esc(t('rk.pseudo'))}</th><th>${esc(t('sl.rating'))}</th></tr></thead><tbody>${r.rows.map((x) => `<tr class="${x.name === me ? 'me' : ''}"><td>${x.rank}</td><td>${esc(x.name)}</td><td>${x.points}</td></tr>`).join('')}</tbody></table>` : esc(t('rk.empty'));
  } catch (e) { $('sl-rows').textContent = errMsg(e); }
}

// ---------- bilan d'équipe d'une coopération (mis à jour jusqu'à la fin des deux parties) ----------
export function coopTeam(box, roomId) {
  if (!box) return;
  const ico = { accepted: '✅', review: '🕵', rejected: '⛔', absent: '💤' };
  const tick2 = async () => {
    if (!box.isConnected) return;
    try {
      const r = await RK.roomGet(roomId, 0);
      box.innerHTML = `<div class="goal"><b>🤝 ${esc(t('sl.teamres'))}</b><table class="bk-t"><tbody>${r.results.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.verdict ? ico[x.verdict] ?? '' : '⏳'}</td><td>${x.points}</td></tr>`).join('')}</tbody></table>
        <p class="big">${esc(t('sl.total'))} : ${r.total} ${esc(t('rk.pts'))}</p>${r.state === 'done' ? '' : `<p class="fine">${esc(t('sl.waitmate'))}</p>`}</div>`;
      if (r.state !== 'done') setTimeout(tick2, 3000);
    } catch { setTimeout(tick2, 5000); }
  };
  tick2();
}

// ---------- monde animé et équipe ----------
let geom = [], W = 0, H = 0, dpr = 1, lastDraw = 0, duels = [{ i: 0, side: -1, t0: 0 }, { i: 3, side: 1, t0: 4.5 }], lastDuel = [0, 4.5];
function resize() {
  const el = $('salon'), r = el.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  for (const id of ['sl-world', 'sl-hero']) { const cv = $(id); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
}
function actorOf(key) { return (S.actors[key] ??= newActor()); }
// Qui est affiché : ma place, les autres joueurs de la salle (leurs vraies apparences), sinon des places libres
function figures() {
  const p = getProfile(), r = S.room, out = [];
  const me = { name: p.name || t('prof.name.ph'), color: p.color, outfit: p.outfit };
  if (!r) { out.push({ key: 'me', me: true, ...me, x: 0.5, face: 1 }); if (S.mode === 'battle') out.push({ key: 'g1', ghost: true, name: t('sl.freeseat'), x: 0.72, face: -1 }); return out; }
  const n = r.seats.length;
  if (r.kind === 'duel') {
    for (const s of r.seats) {
      const team = s.slot % 2, rank = s.slot >> 1, left = team === 0;
      const x = r.size === 2 ? (left ? 0.3 : 0.7) : (left ? (rank === 0 ? 0.2 : 0.37) : (rank === 0 ? 0.8 : 0.63));
      out.push({ key: 's' + s.slot, me: s.me, ...(s.me ? me : { name: s.name, ...lookOf(s) }), x, face: left ? 1 : -1 });
    }
    for (let slot = 0; slot < r.size; slot++) if (!r.seats.some((s) => s.slot === slot)) { const left = slot % 2 === 0, rank = slot >> 1; out.push({ key: 'g' + slot, ghost: true, name: t('sl.freeseat'), x: r.size === 2 ? (left ? 0.3 : 0.7) : (left ? (rank === 0 ? 0.2 : 0.37) : (rank === 0 ? 0.8 : 0.63)), face: left ? 1 : -1 }); }
    return out;
  }
  for (const s of r.seats) out.push({ key: 's' + s.slot, me: s.me, ...(s.me ? me : { name: s.name, ...lookOf(s) }), x: n === 1 ? 0.5 : s.slot === 0 ? 0.4 : 0.6, face: s.slot === 0 ? 1 : -1 });
  if (n < 2) out.push({ key: 'g1', ghost: true, name: t('sl.freeseat'), x: 0.62, face: -1 });
  return out;
}
function frame(now) {
  if ($('salon').classList.contains('hidden')) { raf = 0; return; }
  raf = requestAnimationFrame(frame);
  const low = settings().perf === 'low';
  if (now - lastDraw < (low ? 60 : 30)) return; lastDraw = now;
  const tm = now / 1000, wc = $('sl-world').getContext('2d'), hc = $('sl-hero').getContext('2d');
  wc.setTransform(dpr, 0, 0, dpr, 0, 0); hc.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let k = 0; k < 2; k++) if (tm - lastDuel[k] > 9) { lastDuel[k] = tm; duels[k] = { i: (duels[k].i + 2 + k) % DUELS.length, side: duels[k].side, t0: tm }; }
  drawWorld(wc, W, H, tm, duels, THEME[S.mode]);
  hc.clearRect(0, 0, W, H);
  const figs = figures(), many = figs.length > 2;
  const h = Math.min(H * (S.room ? 0.28 : 0.31), W * (many ? 0.2 : 0.26)), y = H * (S.room ? 0.4 : 0.45);   // le bas de l'écran est occupé par le panneau
  geom = [];
  for (const f of figs) {
    const x = W * f.x, a = actorOf(f.key);
    hc.fillStyle = 'rgba(0,0,0,.4)'; hc.beginPath(); hc.ellipse(x, y, h * 0.3, h * 0.07, 0, 0, 6.283); hc.fill();
    hc.globalAlpha = f.ghost ? 0.28 : 1;
    drawRig(hc, x, y, h, f.ghost ? '#8aa0c8' : f.color, f.ghost ? poseOf('idle', { t: tm }) : actorPose(a, tm), { outfit: f.outfit, quality: f.me ? 1 : 0, face: f.face, glow: f.me ? 0.1 : 0 });
    hc.globalAlpha = 1;
    hc.fillStyle = f.me ? '#fff' : '#cfe0ff'; hc.font = `${f.me ? 'bold ' : ''}13px system-ui`; hc.textAlign = 'center'; hc.fillText(f.name, x, y + 17);
    if (a.em && f.me) { hc.font = `${Math.round(h * 0.2)}px system-ui`; hc.fillText(a.em.ico, x + h * 0.28, y - h * 1.02 + Math.sin(tm * 6) * 4); }
    geom.push({ x, h, me: !!f.me, actor: a });
  }
  if (S.room?.kind === 'duel') { hc.fillStyle = '#fde68a'; hc.font = 'bold 22px system-ui'; hc.textAlign = 'center'; hc.fillText('VS', W / 2, y - h * 0.5); }
}
