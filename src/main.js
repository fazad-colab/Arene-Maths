// Contrôleur de la partie libre et de la campagne ; tout est local, rien ne part sur le réseau.
import { copyExtra,
  MAX_ROUNDS, CARDS, ROLES, TURN_SECONDS, MAX_ENERGY, availableCards, newGame, applyMove, startTurn, advance,
  byId, currentFighter, pvF, moveCost, levelOfAst, winner, astTex, setTex, moveTo, MAX_PV,
} from './engine/game.js';
import { contains } from './engine/intervals.js';
import { DANCES } from './rig.js';
import { createArena, EMOTES, snapToDomain, setPerfMode } from './arena.js';
import { openProfile } from './screens/profile.js';
import { initLobby } from './lobby.js';
import { parse } from './engine/parser.js';
import { explainMove } from './engine/explain.js';
import { chooseMove, makeRng, aiPosition } from './ai.js';
import { STAGES, starsFor, stageById } from './campaign.js';
import { t, L, initLang, applyI18n, cardName, cardLaw, getLang } from './i18n.js';
import { setSink, say, cry, stopVoice, msgsFor, QUICK, assignVoices } from './chat.js';
import { $, esc, T, show, fighterHTML, gaugeHTML, impactHTML, chipHTML, paramLabel, dialog, stars, SYMS } from './util.js';
import { progress, saveProgress, stats, bumpStats, discover, pushHistory, getTeacher, settings, saveSettings, getProfile } from './store.js';
import { music } from './music.js';
import { applyHud, enterGameView } from './hud.js';
import { packFighters } from './snap.js';
import { sfx, buzz, feedback } from './fx.js';
import { openCampaign } from './screens/campaign.js';
import { openBattleMenu } from './screens/battle.js';
import { openRanked } from './screens/ranked.js';
import { clashOpts } from './verify.js';
import { openForge, clashWeapons } from './screens/forge.js';
import { openBook } from './screens/book.js';
import { auditGame } from './sheriff.js';
import { openPuzzleList, openTuto, openDaily, rankBanner } from './screens/puzzles.js';
import { openCounter } from './screens/counter.js';
import { gate, welcome, openAccount } from './screens/auth.js';
import { loggedIn, welcomed as welcomedOnce } from './ranked.js';
import * as RKC from './ranked.js';
import { pvpLocal, slotId } from './pvp.js';
import { sanitizeOutfit } from './wardrobe.js';
import { duelResult } from './screens/salon.js';
import { initFriends } from './friends.js';
import { initTour } from './tour.js';
import { openDuel } from './screens/quick.js';
import { openMissions } from './screens/missions.js';
import { installMaths } from './maths.js';
import { acceptFriendLink } from './friends.js';
import { steppers } from './steppers.js';
import { challengeIdFrom } from './quick/duel.js';
import { isNative } from './native.js';
import { openReplay, openHistory } from './screens/replay.js';
import { openSettings, openSheet, openCodex, openHelp } from './screens/settings.js';

installMaths();

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

let G = null, cfg = load('omnimath.cfg', { mode: 'solo', level: 1, role: 'analyste', diff: 'normal' });
let forged = null, rng = makeRng(1), sel = null, selCard = null, param = null, exprAst = null, timer = null, left = 0, humanTurn = false;
let stage = null, REC = null, whyList = [], lastRec = null;
let PV = null;   // PV : duel en ligne entre joueurs (salle du serveur, journal de coups rejoué des deux côtés)
let RK = null, turnT0 = 0;   // RK : partie classée en cours (graine du serveur, enregistrement des coups pour le rejeu)
const HUMAN = 't0p0';
let ST = null, LAST = [], tense = false, lastProgress = 0, folded = false, coachOn = true;
const mkStats = () => ({ dealt: {}, taken: {}, best: { v: 0, who: '', card: '' }, cards: {} });
let arena = null;
const Xu = (u) => Math.tan((Math.PI * u) / 2), Uf = (x) => (2 / Math.PI) * Math.atan(x);
const PTS = [-10, -5, -3, -2, -1, -0.5, 0, 0.5, 1, 2, 3, 5, 10];
const speed = () => (byId(G, HUMAN)?.alive ? 1 : 0.25);
// Durée laissée à l'animation d'un coup avant de passer au tour suivant (le tour ne reprend qu'après l'impact)
const ANIM_MS = 2900;
const S = (f, cat, o = {}) => (PV ? undefined : say(f, cat, getLang(), { humanId: HUMAN, ...o }));   // pas de répliques automatiques dans la bouche de vrais joueurs
// Dialogues automatiques d'après le coup joué (menaces, cris, encouragements, railleries, PV bas)
function chatFor(actor, target, bT, aT, result, hitAt) {
  const lang = getLang(), foes = actor.team !== target.team, dmg = result.dPV ?? 0;
  const mate = (f) => G.fighters.find((x) => x.team === f.team && x.alive && x.id !== f.id && x.id !== HUMAN);
  if (foes && actor.id !== HUMAN && Math.random() < 0.5) S(actor, 'threat', { n: target.name });
  if (!result.ok || result.rupture) later(() => S(actor, 'fail'), 600);
  if (dmg >= 0.5) later(() => cry(aT, dmg, lang), Math.max(0, hitAt - 250));
  if (dmg >= 15 && Math.random() < 0.4) later(() => S(aT, 'hurt'), hitAt + 900);
  if (foes && dmg >= 15) later(() => { const m = mate(actor); if (m && Math.random() < 0.5) S(m, 'cheer'); else if (Math.random() < 0.45) S(actor, 'taunt', { n: target.name }); }, hitAt + 700);
  if (aT.alive && pvF(bT) >= 40 && pvF(aT) < 40) later(() => S(aT, 'lowhp'), hitAt + 1500);
}
function chatFeed(f, msg) {
  const box = $('chatfeed');
  const d = document.createElement('div');
  d.className = `cf ${f.team === 1 ? 'foe' : 'ally'}`;
  d.innerHTML = `<b>${esc(f.name)}</b> ${esc(msg)}`;
  box.appendChild(d);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => d.remove(), 6500);
}
function openQuick(cat = 'greet') {
  if (!G || G.done) return;
  if (!paused) setPaused(true);
  const foe = byId(G, sel) ?? G.fighters.find((f) => f.team === 1);
  $('qchat').classList.remove('hidden');
  $('qc-tabs').innerHTML = QUICK.map((c) => `<button data-c="${c}" class="${c === cat ? 'sel' : ''}">${esc(t('chat.cat.' + c))}</button>`).join('');
  $('qc-emotes').innerHTML = ['👍', '😅', '🔥', '😂', '😡', '🙏', '👏', '🤔'].map((e) => `<button data-e="${e}">${e}</button>`).join('');
  $('qc-emotes').onclick = (ev) => { const b = ev.target.closest('[data-e]'); if (b) sendQuick('emote', b.dataset.e); };
  $('qc-list').innerHTML = msgsFor(getLang(), cat).map((x, i) => `<button data-i="${i}">${esc(x.replace(/\{n\}/g, foe?.name ?? ''))}</button>`).join('');
  $('qc-tabs').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) openQuick(b.dataset.c); };
  $('qc-list').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) sendQuick(cat, msgsFor(getLang(), cat)[+b.dataset.i].replace(/\{n\}/g, foe?.name ?? '')); };
}
// Menu de jeu : réglages rapides sans quitter la partie (met en pause)
function openGameMenu() {
  if (!G || G.done || paused) return;
  setPaused(true);
  const s = settings(), box = $('gm-body');
  const chk = (id, key, label, def = true) => `<label class="check"><input type="checkbox" id="${id}" ${(s[key] ?? def) !== false ? 'checked' : ''}> ${esc(t(label))}</label>`;
  box.innerHTML = `
    ${chk('gm-music', 'music', 'set.music')}
    <label class="field">${esc(t('set.musicvol'))}<input type="range" id="gm-mvol" min="0" max="100" step="5" value="${Math.round((s.musicVol ?? 0.6) * 100)}"></label>
    ${chk('gm-voice', 'voice', 'set.voice')}
    <label class="field">${esc(t('set.voicevol'))}<input type="range" id="gm-vvol" min="0" max="100" step="5" value="${Math.round((s.voiceVol ?? 0.9) * 100)}"></label>
    ${chk('gm-cteam', 'chatTeam', 'set.chatteam')}${chk('gm-cfoe', 'chatFoe', 'set.chatfoe')}
    <label class="field">${esc(t('set.react'))} : <b id="gm-rv">${s.react} s</b><input type="range" id="gm-react" min="0" max="10" step="1" value="${s.react}"></label>
    <label class="field">${esc(t('set.perf'))}<select id="gm-perf">${['auto', 'high', 'low'].map((q) => `<option value="${q}" ${s.perf === q ? 'selected' : ''}>${esc(t('perf.' + q))}</option>`).join('')}</select></label>
    <div class="field">${esc(t('set.hud'))}<div class="hudsel">${[1, 2, 3, 4].map((i) => `<button data-hud="${i}" class="${s.hud === i ? 'sel' : ''}">${i} · ${esc(t('hud.' + i))}</button>`).join('')}</div></div>`;
  $('gm-music').onchange = () => { saveSettings({ music: $('gm-music').checked }); music.refresh(); };
  $('gm-mvol').oninput = () => { saveSettings({ musicVol: Number($('gm-mvol').value) / 100 }); music.refresh(); };
  $('gm-voice').onchange = () => { saveSettings({ voice: $('gm-voice').checked }); if (!$('gm-voice').checked) stopVoice(); };
  $('gm-vvol').oninput = () => saveSettings({ voiceVol: Number($('gm-vvol').value) / 100 });
  $('gm-cteam').onchange = () => saveSettings({ chatTeam: $('gm-cteam').checked });
  $('gm-cfoe').onchange = () => saveSettings({ chatFoe: $('gm-cfoe').checked });
  $('gm-react').oninput = () => { const v = Number($('gm-react').value); $('gm-rv').textContent = `${v} s`; saveSettings({ react: v }); };
  $('gm-perf').onchange = () => { saveSettings({ perf: $('gm-perf').value }); setPerfMode($('gm-perf').value); };
  box.querySelectorAll('[data-hud]').forEach((b) => { b.onclick = () => { saveSettings({ hud: Number(b.dataset.hud) }); applyHud(); box.querySelectorAll('[data-hud]').forEach((x) => x.classList.toggle('sel', x === b)); }; });
  const nx = document.createElement('button'); nx.className = 'ghost'; nx.textContent = t('gm.next'); nx.onclick = () => { music.next(); nx.textContent = `${t('gm.next')} · ${music.trackName()}`; }; box.appendChild(nx);
  steppers(box);
  $('gmenu').classList.remove('hidden');
}
function closeGameMenu() { $('gmenu').classList.add('hidden'); setPaused(false); }
function quitGame() {
  if (!confirm(t(PV ? 'pv.quitq' : 'game.quitq'))) return;
  if (PV) { PV.ended = true; RKC.roomLeave().catch(() => {}); PV = null; }
  $('gmenu').classList.add('hidden');
  gen++; pendingQ.length = 0; paused = false; stopTimer(); arena.stop(); stopVoice(); show('menu');
}
// Emotes et danse libre : ne mettent pas la partie en pause ; chacun (allié ou adversaire) peut aussi en faire de lui-même
function toggleEmo() {
  const box = $('emo');
  if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
  box.innerHTML = `<div class="emo-g">${EMOTES.map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div>
    <div class="emo-d"><b>${esc(t('emo.dance'))}</b>${DANCES.map((d) => `<button data-d="${d}">${esc(t('dance.' + d))}</button>`).join('')}<button data-d="stop" class="ghost">${esc(t('emo.stop'))}</button></div>`;
  box.classList.remove('hidden');
  box.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b || !G) return;
    if (b.dataset.e) { arena.emote(HUMAN, b.dataset.e); reactToEmote(b.dataset.e); }
    else if (b.dataset.d === 'stop') arena.stopDance(HUMAN);
    else if (b.dataset.d) arena.dance(HUMAN, b.dataset.d, 12000);
  };
}
function reactToEmote(e) {
  const mates = G.fighters.filter((f) => f.alive && f.id !== HUMAN);
  if (!mates.length || Math.random() < 0.3) return;
  const who = mates[Math.floor(Math.random() * mates.length)];
  later(() => { if (G && !G.done) arena.emote(who.id, e === '😡' ? '😅' : e); }, 500 + Math.random() * 900);
}
// Les autres combattants dansent ou font des emotes de leur propre initiative
let nextAmbient = 0;
function ambientFun() {
  if (!G || G.done || paused || settings().dance === false) return;
  const now = performance.now();
  if (now < nextAmbient) return;
  nextAmbient = now + 7000 + Math.random() * 11000;
  const cand = G.fighters.filter((f) => f.alive && f.id !== HUMAN);
  if (!cand.length) return;
  const f = cand[Math.floor(Math.random() * cand.length)];
  if (Math.random() < 0.55) arena.emote(f.id, EMOTES[Math.floor(Math.random() * EMOTES.length)]); else arena.dance(f.id, null, 5000 + Math.random() * 5000);
}
function closeQuick() { $('qchat').classList.add('hidden'); setPaused(false); }
function sendQuick(cat, text) {
  const me = byId(G, HUMAN);
  closeQuick();
  S(me, 'chat', { text, force: true });
  const lang = getLang();
  const foe = G.fighters.filter((f) => f.team === 1 && f.alive), mates = G.fighters.filter((f) => f.team === 0 && f.alive && f.id !== HUMAN);
  const one = (a) => a[Math.floor(Math.random() * a.length)];
  if (cat === 'threat' || cat === 'taunt') { if (foe.length) later(() => S(one(foe), Math.random() < 0.5 ? 'threat' : 'taunt', { n: me.name, force: true }), 1400); if (mates.length && Math.random() < 0.6) later(() => S(one(mates), 'cheer', { force: true }), 3200); }
  else if (cat === 'greet') { if (foe.length) later(() => S(one(foe), 'greet', { force: true }), 1400); if (mates.length) later(() => S(one(mates), 'greet', { force: true }), 3000); }
  else if (mates.length && Math.random() < 0.85) later(() => S(one(mates), 'reply', { force: true }), 1500);
  void lang;
}
// Pause (explications) : tout ce qui est différé attend la reprise ; « gen » invalide les rappels d'une partie abandonnée.
let paused = false, gen = 0, reactLeft = 0, incoming = false, gaugeTimer = 0, gaugeHold = 0;
const pendingQ = [];
function later(fn, ms) {
  const g = gen;
  setTimeout(() => { if (g !== gen) return; if (paused) pendingQ.push([g, fn]); else fn(); }, ms);
}
function setPaused(v) {
  paused = v;
  if (!v) { const q = pendingQ.splice(0); for (const [g, fn] of q) if (g === gen) fn(); }
}
function openExplain() {
  if (!G || paused) return;
  setPaused(true);
  $('explain').classList.remove('hidden');
  $('ex-empty').classList.toggle('hidden', !!($('log').children.length || $('ex-impact').textContent.trim()));
  document.querySelector('#explain .ex-card').scrollTop = 0;
}
function closeExplain() { $('explain').classList.add('hidden'); setPaused(false); }
const turnSeconds = () => G.turnSeconds ?? TURN_SECONDS[G.level];

// ---------- Menu et réglages de partie ----------
function teacherPreset() { const p = getTeacher(); return p && p.on ? p : null; }

function openSetup() {
  const tp = teacherPreset();
  $('cfg-mode').value = cfg.mode; $('cfg-level').value = tp ? tp.level : cfg.level; $('cfg-role').value = cfg.role; $('cfg-diff').value = cfg.diff;
  $('cfg-level').disabled = !!tp;
  $('role-field').classList.toggle('hidden', $('cfg-mode').value === 'solo');
  $('teacher-badge').classList.toggle('hidden', !tp);
  if (tp) $('teacher-badge').textContent = t('setup.teacher', { n: tp.allowed ? tp.allowed.length : Object.keys(CARDS).length, s: tp.seconds, e: tp.noExpr ? t('setup.noexpr') : '' });
  show('setup');
}

function initMenu() {
  initLobby();
  const rk = () => { try { $('m-rank').innerHTML = rankBanner(); } catch { /* ignoré */ } };
  document.addEventListener('menu-shown', rk); rk();
  $('m-tuto').onclick = () => openTuto(true);
  $('m-camp').onclick = () => openCampaign({ startStage });
  $('m-free').onclick = openSetup;
  $('m-puz').onclick = openPuzzleList;
  $('m-battle').onclick = openBattleMenu;
  const rankedCtx = { startClash: (rk) => startGame(null, rk), startDuel };
  $('m-ranked').onclick = () => openRanked(rankedCtx, 'battle');
  document.addEventListener('omnimath:ranked', (e) => { const d = e.detail; if (typeof d === 'string') openRanked(rankedCtx, d); else openRanked(rankedCtx, d.mode, { match: !!d.match }); });   // salons classés (un par mode), depuis le lobby
  $('m-forge').onclick = () => openForge();
  $('m-book').onclick = openBook;
  $('m-daily').onclick = openDaily;
  $('m-counter').onclick = openCounter;
  $('m-hist').onclick = openHistory;
  $('m-codex').onclick = openCodex;
  $('m-sheet').onclick = openSheet;
  $('m-set').onclick = openSettings;
  $('m-prof').onclick = openProfile;
  $('lb-quick').onclick = () => openDuel();
  $('lb-mis').onclick = openMissions;
  $('m-acc').onclick = openAccount;
  $('m-help').onclick = openHelp;
  $('setup-back').onclick = () => show('menu');
  $('cfg-mode').onchange = () => $('role-field').classList.toggle('hidden', $('cfg-mode').value === 'solo');
  $('btn-start').onclick = () => {
    cfg = { mode: $('cfg-mode').value, level: Number($('cfg-level').value), role: $('cfg-role').value, diff: $('cfg-diff').value };
    save('omnimath.cfg', cfg);
    startGame(null);
  };
  $('btn-again').onclick = () => startGame(stage);
  $('btn-next').onclick = () => { const i = STAGES.findIndex((s) => s.id === stage.id); if (STAGES[i + 1]) startGame(STAGES[i + 1]); };
  $('btn-replay').onclick = () => lastRec && openReplay(lastRec, () => show('end'));
  $('btn-menu').onclick = () => show('menu');
  $('btn-quit').onclick = openGameMenu;
  $('gm-resume').onclick = closeGameMenu; $('gm-quit').onclick = quitGame;
  $('btn-explain').onclick = openExplain;
  $('btn-chat').onclick = () => openQuick();
  $('btn-emote').onclick = toggleEmo;
  try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* ignoré */ }
  $('qc-close').onclick = closeQuick;
  $('btn-resume').onclick = closeExplain;
  $('rot-go').onclick = () => document.body.classList.add('nolock');
  $('dlg-close').onclick = () => $('dlg').close();
}

const startStage = (s) => startGame(s);

// ---------- Partie ----------
function startGame(st, rk = null, pv = null) {
  coachOn = !rk && !pv && settings().coach !== false;   // pas de conseils du coach dans les parties classées ni en duel
  stopTimer();
  gen++; pendingQ.length = 0; paused = false; reactLeft = 0; incoming = false; gaugeHold = 0;
  ST = mkStats(); LAST = []; tense = false; folded = false; lastProgress = performance.now();
  stopVoice(); $('chatfeed').innerHTML = ''; $('qchat').classList.add('hidden');
  $('explain').classList.add('hidden');
  stage = st;
  PV = pv ? { room: pv.room, P: pv.P, since: pv.since, queue: [], pos: null, looks: pv.looks, ended: false, resyncing: false, fails: 0 } : null;
  let opts;
  RK = rk ? { ...rk, rec: { v: 1, kind: 'clash', level: rk.level, seed: rk.seed, diff: rk.diff, weapons: rk.weapons.map((w) => ({ src: w.src, name: w.name, cert: w.cert })), ev: [], claim: null } } : null;
  if (pv) opts = { mode: pv.room.size === 2 ? 'solo' : 'duo', level: pv.room.level };
  else if (rk) opts = { mode: 'solo', level: rk.level };
  else if (st) opts = { mode: st.mode, level: st.level, humanRole: st.role ?? 'analyste', allowed: st.allowed ?? null };
  else {
    const tp = teacherPreset();
    opts = { mode: cfg.mode, level: tp ? tp.level : cfg.level, humanRole: cfg.role, allowed: tp ? tp.allowed : null, noExpr: tp ? tp.noExpr : false, turnSeconds: tp ? tp.seconds : null };
  }
  G = pv ? pv.G : rk ? newGame(clashOpts({ level: rk.level, seed: rk.seed, weapons: rk.weapons })) : newGame(opts);
  const diff = rk ? rk.diff : st ? st.diff : cfg.diff;
  G.diff = diff;
  { // personnalisation : nom du joueur, noms des alliés, voix
    const pf = getProfile();
    const me = G.fighters.find((f) => f.id === HUMAN); if (pf.name) me.name = pf.name;
    if (!PV) G.fighters.filter((f) => f.team === 0 && f.id !== HUMAN).forEach((f, i) => { if (pf.allies[i]) f.name = pf.allies[i]; });
    assignVoices(G.fighters, HUMAN, pf.pitch);
    G.teamName = pf.teamName;
  }
  rng = makeRng(rk ? rk.seed : Date.now() & 0xffffffff);
  sel = G.fighters.find((f) => f.team === 1).id; selCard = null; param = null; exprAst = null; whyList = [];
  REC = { id: Date.now(), date: new Date().toLocaleString(), title: st ? L(st.title) : `${t('mode.' + opts.mode)} · ${t('lvl.' + opts.level)}`, mode: opts.mode, level: opts.level, steps: [], result: '' };
  $('log').innerHTML = '';
  $('expr-in').value = ''; $('expr-box').classList.toggle('hidden', !!G.noExpr); $('expr-in').readOnly = !!rk; $('btn-explain').classList.toggle('hidden', !!rk || !!pv);
  show('game');
  enterGameView();
  applyHud();
  $('hb-me').dataset.fid = ''; $('hb-foe').dataset.fid = '';
  arena.start();
  $('impact').innerHTML = ''; $('hb-impact').classList.add('hidden'); $('ex-impact').innerHTML = '';
  setSink({ bubble: (id, text, team) => arena.bubble(id, text, team), feed: chatFeed });
  beginTurn();
  later(() => {
    const ally = G.fighters.find((f) => f.team === 0 && f.id !== HUMAN), enemy = G.fighters.find((f) => f.team === 1);
    if (ally) S(ally, 'greet', { force: true });
    later(() => enemy && S(enemy, 'greet', { force: true }), 2200);
  }, 900);
}

const snap = () => G.fighters.map((f) => ({ n: f.name, team: f.team, S: f.S, sym: SYMS[f.S], pv: Number(pvF(f).toFixed(1)), g: astTex(f.g), d: f.alive ? setTex(f.D) : '\\varnothing', alive: f.alive }));

function beginTurn() {
  lastProgress = performance.now();
  const r = startTurn(G);
  G = r.state;
  const cur = currentFighter(G);
  if (r.proof.length) logEntry({ title: t('log.turnstart', { n: cur.name }), cls: 'sys', lines: r.proof });
  render();
  if (G.done) return finish();
  if (!cur.alive) return later(endTurn, 400 * speed());
  if (cur.id === HUMAN) startHuman();
  else if (PV) { humanTurn = false; $('turn-msg').textContent = t('pv.wait', { n: cur.name }); remoteTurn(cur); }
  else { humanTurn = false; $('turn-msg').textContent = t('game.aiturn', { n: cur.name }); later(() => aiPlay(cur), 900 * speed()); }
}

function endTurn() {
  stopTimer();
  if (G.done) return;
  G = advance(G);
  beginTurn();
}

function aiPlay(cur) {
  G = aiPosition(G, cur);
  render();
  const mv = chooseMove(G, cur, G.diff ?? cfg.diff, rng);
  const T0 = doMove(mv)?.animMs ?? 0;
  later(endTurn, Math.max(900, T0 + 700) * Math.max(speed(), 0.4));
}

function chatSheriff(txt) { const m = $('turn-msg'); if (m) m.textContent = '🤖 ' + t('sh.anom') + ' ' + txt; }
function doMove(mv) {
  const actor = byId(G, mv.actor), target = byId(G, mv.target ?? mv.actor);
  const beforeT = byId(G, target.id), beforeA = byId(G, actor.id);
  const { state, result } = applyMove(G, mv);
  if (result.illegal) return result;
  G = state;
  { const an = auditGame(G); if (an.length && !G.flagged) { G.flagged = true; const q = progress(); q.sheriff = q.sheriff ?? { flags: 0 }; q.sheriff.flags++; saveProgress(q); chatSheriff(L(an[0])); } }
  if (PV && mv.actor === HUMAN) pvSend(mv);
  if (RK && mv.actor === HUMAN) { const m = { kind: mv.kind, target: mv.target ?? mv.actor }; if (mv.kind === 'card') { m.card = mv.card; m.param = mv.param ?? null; } if (mv.kind === 'expr') { m.src = mv.src; m.name = mv.name ?? null; } RK.rec.ev.push(['mv', m, Math.round(performance.now() - turnT0)]); }
  if (mv.actor !== HUMAN && target.team === 0) incoming = true;
  const afterT = byId(G, target.id);
  const removed = PTS.filter((x) => contains(beforeT.D, x) && !contains(afterT.D, x));
  const fell = [beforeT, beforeA].filter((b, i, a) => a.indexOf(b) === i).filter((b) => byId(G, b.id).x0 !== b.x0).map((b) => ({ id: b.id, from: b.x0 }));
  result.animMs = arena.play({ actorId: actor.id, targetId: target.id, removed, dPV: result.dPV ?? 0, fell, rupture: !!result.rupture, blocked: !!result.blocked, dead: !afterT.alive, text: mv.kind === 'card' ? cardName(mv.card) : '' });
  chatFor(actor, target, beforeT, afterT, result, arena.hitMs ?? 0);
  showImpact(result, target);
  if (mv.kind === 'card') { discover(mv.card); }
  const mine = mv.actor === HUMAN;
  if (mine) {
    bumpStats((s) => { s.moves++; if (!result.ok) s.fails[result.reason ?? '?'] = (s.fails[result.reason ?? '?'] ?? 0) + 1; });
    feedback(result);
  } else if (target.id === HUMAN && result.dPV >= 5) feedback(result);
  const label = mv.kind === 'card' ? cardName(mv.card) : result.label;
  { const d = result.dPV ?? 0;
    if (ST) {
      if (d > 0.05) { ST.dealt[actor.id] = (ST.dealt[actor.id] ?? 0) + d; ST.taken[target.id] = (ST.taken[target.id] ?? 0) + d; if (d > ST.best.v) ST.best = { v: d, who: actor.name, card: label }; }
      if (mv.actor === HUMAN && label) ST.cards[label] = (ST.cards[label] ?? 0) + 1;
    }
    LAST.unshift({ a: actor, t: target, label, d, ok: result.ok, mine: actor.team === 0 }); LAST.length = Math.min(LAST.length, 3);
    lastProgress = performance.now(); }
  logEntry({ title: `${actor.name} → ${target.name} : ${label}${result.cost ? ` (⚡${result.cost})` : ''}`, cls: result.ok ? '' : 'fail', lines: result.proof, result });
  gaugeHold = performance.now() + (result.animMs ?? 0) + 120;
  render();
  if (G.done) later(finish, (result.animMs ?? 0) + 900);
  return result;
}

function renderEndStats() {
  const box = $('end-stats');
  if (!box || !ST) return;
  const nm = (id) => byId(G, id)?.name ?? id;
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  const dealt = top(ST.dealt), taken = top(ST.taken), cards = Object.entries(ST.cards).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const me = HUMAN;
  box.innerHTML = [
    `<div class="pchip">${esc(t('end.dealt'))} : <b>${(ST.dealt[me] ?? 0).toFixed(1)}</b></div>`,
    `<div class="pchip">${esc(t('end.taken'))} : <b>${(ST.taken[me] ?? 0).toFixed(1)}</b></div>`,
    ST.best.v > 0 ? `<div class="pchip">${esc(t('end.best'))} : <b>${esc(ST.best.who)} · ${esc(ST.best.card)} · −${ST.best.v.toFixed(1)}</b></div>` : '',
    dealt ? `<div class="pchip">${esc(t('end.mvp'))} : <b>${esc(nm(dealt[0]))} (${dealt[1].toFixed(0)})</b></div>` : '',
    taken ? `<div class="pchip">${esc(t('end.tank'))} : <b>${esc(nm(taken[0]))} (${taken[1].toFixed(0)})</b></div>` : '',
    cards.length ? `<div class="pchip">${esc(t('end.laws'))} : <b>${cards.map(([c, n]) => `${esc(c)} ×${n}`).join(' · ')}</b></div>` : '',
  ].join('');
}
function finish() {
  stopTimer();
  if (PV) return pvEnd();
  if (RK) {
    const rk = RK; RK = null;
    rk.rec.claim = { winner: winner(G), rounds: G.round, pv: Math.round(pvF(byId(G, HUMAN)) * 10) / 10 };
    sfx(winner(G) === 0 ? 'win' : 'lose'); arena.stop(); stopVoice(); music.go('menu');
    later(() => rk.done(rk.rec, G), 400);
    return;
  }
  const w = winner(G);
  const win = w === 0;
  $('end-title').textContent = t(w === 0 ? 'end.win' : w === 1 ? 'end.lose' : 'end.draw');
  $('end-sub').textContent = G.verdict !== undefined ? t('end.limit', { n: MAX_ROUNDS })
    : t(w === 0 ? 'end.winsub' : w === 1 ? 'end.losesub' : 'end.drawsub');
  let st = 0;
  if (stage) {
    st = starsFor(G);
    const pr = progress();
    pr.stages[stage.id] = Math.max(st, pr.stages[stage.id] ?? 0);
    saveProgress(pr);
  }
  $('end-stars').textContent = stage ? stars(st) : '';
  const i = stage ? STAGES.findIndex((s) => s.id === stage.id) : -1;
  $('btn-next').classList.toggle('hidden', !(stage && win && STAGES[i + 1]));
  bumpStats((s) => { s.games++; if (win) s.wins++; });
  REC.result = t(w === 0 ? 'end.win' : w === 1 ? 'end.lose' : 'end.draw');
  lastRec = REC;
  if (REC.steps.length) pushHistory({ ...REC, steps: REC.steps.slice(0, 160) });
  sfx(win ? 'win' : 'lose'); buzz(win ? [40, 30, 90] : [100, 50, 100]);
  { const W2 = G.fighters.find((f) => f.team === w && f.alive) ?? G.fighters.find((f) => f.team === w), L2 = G.fighters.find((f) => f.team === 1 - w); if (W2 && w !== undefined && w >= 0) S(W2, 'win', { force: true }); if (L2 && w >= 0) later(() => S(L2, 'lose', { force: true }), 1500); }
  arena.stop();
  show('end');
  music.go(win ? 'victory' : w === 1 ? 'defeat' : 'menu');
  renderEndStats();
}

// ---------- Tour humain ----------
function startHuman() {
  humanTurn = true; lastProgress = performance.now(); turnT0 = performance.now();
  if (PV) PV.pos = null;
  { const m2 = G.fighters.find((f) => f.team === 0 && f.alive && f.id !== HUMAN); if (m2 && Math.random() < 0.3) S(m2, Math.random() < 0.7 ? 'tactic' : 'chat'); }
  selCard = null; param = null; exprAst = null; $('expr-in').value = '';
  const foe = G.fighters.find((f) => f.team === 1 && f.alive);
  if (!sel || !byId(G, sel).alive) sel = foe ? foe.id : HUMAN;
  left = turnSeconds();
  reactLeft = incoming && !PV ? Math.max(0, Math.min(10, Number(settings().react) || 0)) : 0;   // en duel, le serveur compte le temps : pas de temps de réaction en plus
  incoming = false;
  stopTimer();
  sfx('turn');
  timer = setInterval(() => {
    if (paused) return;
    if (reactLeft > 0) reactLeft = Math.max(0, reactLeft - 0.25);
    else left -= 0.25;
    if (left <= 0) { stopTimer(); $('turn-msg').textContent = t('game.timeup'); humanTurn = false; doMove({ kind: 'id', actor: HUMAN, target: HUMAN }); later(endTurn, 900); }
    renderTimer();
  }, 250);
  render();
}
function stopTimer() { if (timer) clearInterval(timer); timer = null; }
function renderTimer() {
  const rt = settings().react || 0;
  const on = humanTurn && reactLeft > 0 && rt > 0;
  $('react').classList.toggle('hidden', !on);
  if (on) { $('react-bar').style.width = `${(reactLeft / rt) * 100}%`; $('react-txt').textContent = `${Math.ceil(reactLeft)} s`; }
  const total = turnSeconds();
  $('timer-bar').style.width = humanTurn ? `${Math.max(0, (left / total) * 100)}%` : '0%';
  $('timer-txt').textContent = humanTurn ? `${Math.max(0, Math.ceil(left))} s` : '';
  $('timer-wrap').classList.toggle('low', humanTurn && left < 10);
}

function play() {
  if (!humanTurn) return;
  let mv;
  if (exprAst) mv = { kind: 'expr', src: $('expr-in').value, actor: HUMAN, target: sel, extra: extraOf(), name: forged ? forged.name : null };
  else if (selCard) mv = { kind: 'card', card: selCard, param, actor: HUMAN, target: sel };
  else return;
  const r = doMove(mv);
  if (r.illegal) { $('expr-prev').className = 'expr-prev err'; $('expr-prev').textContent = r.reason; return; }
  humanTurn = false; stopTimer(); reactLeft = 0;
  $('turn-msg').textContent = '';
  later(endTurn, Math.max(1100, (r.animMs ?? 0) + 700));
}

// ---------- Rendu ----------
// Surcharge d'énergie décidée par le Robot Chérif pour une arme forgée ou recopiée (recalculée par le moteur : non falsifiable)
const extraOf = () => (forged && exprAst ? copyExtra($('expr-in').value) : 0);
function renderChips() {
  const box = $('forge-chips');
  if (!G || G.noExpr) { box.innerHTML = ''; return; }
  const mine = clashWeapons().filter((w) => { try { return levelOfAst(parse(w.src)) <= G.level && (!G.weaponsOnly || (G.armory?.[0] ?? []).includes(w.src.trim())); } catch { return false; } });
  const cp = (G.copied ?? []).filter((x) => x.team !== 0);
  box.innerHTML = (mine.length ? `<span class="fc-t" title="${esc(t('fg.chips'))}">⚒</span>${mine.map((w) => `<button class="fc" data-w="${w.id}">${esc(w.name)} <small>⚡${w.cost}</small></button>`).join('')}` : '')
    + (cp.length ? `<span class="fc-t" title="${esc(t('fg.copied'))}">📋</span>${cp.map((c, i) => `<button class="fc cp" data-c="${i}">${esc(c.name || c.src)}</button>`).join('')}` : '');
}
function render() {
  if (!G) return;
  renderChips();
  const cur = currentFighter(G);
  $('round').textContent = `${t('game.round')} ${Math.min(G.round, MAX_ROUNDS)}/${MAX_ROUNDS} · ${t('lvl.' + G.level)}`;
  const fh = (f) => fighterHTML(f, { sel: f.id === sel, cur: f.id === cur.id });
  $('foes').innerHTML = G.fighters.filter((f) => f.team === 1).map(fh).join('');
  $('allies').innerHTML = G.fighters.filter((f) => f.team === 0).map(fh).join('');
  renderPanel();
  renderTimer();
  renderArena();
  renderMoves();
  { const me = byId(G, HUMAN); if (me && me.alive) { const pv = pvF(me); if (!tense && pv < 50) { tense = true; music.go('tension'); } else if (tense && pv >= 80) { tense = false; music.go('battle'); } } }
  $('hb-teams').classList.toggle('hidden', G.fighters.length <= 2);
}

// Jauges HUD : mises à jour au moment de l'impact (après l'animation), la barre descend ensuite en douceur
function setGauge(el, f, cur) {
  const newW = `${Math.max(0, pvF(f) / 2).toFixed(1)}%`;
  if (el.dataset.fid !== f.id) { el.innerHTML = gaugeHTML(f, { cur }); el.dataset.fid = f.id; el._sig = ''; el._sig = sigOf(f, cur); return; }
  const sig = sigOf(f, cur);
  if (sig !== el._sig) {
    const oldW = el.querySelector('.bar>i')?.style.width;
    el.innerHTML = gaugeHTML(f, { cur });
    const nb = el.querySelector('.bar>i');
    if (nb && oldW) { nb.style.transition = 'none'; nb.style.width = oldW; void nb.offsetWidth; nb.style.transition = ''; }
    el._sig = sig;
  }
  const bar = el.querySelector('.bar>i');
  if (bar) bar.style.width = newW;
  const pv = el.querySelector('.pvn'); if (pv) pv.textContent = `${pvF(f).toFixed(0)} PV`;
}
const sigOf = (f, cur) => astTex(f.g) + '|' + (f.alive ? setTex(f.D) : '') + '|' + f.series.length + '|' + f.energy + '|' + f.x0 + '|' + (f.alive ? 1 : 0) + '|' + cur;
function renderGauges() {
  if (!G) return;
  const me = byId(G, HUMAN), cur = currentFighter(G);
  const lf = me && me.alive ? me : (G.fighters.find((f) => f.team === 0 && f.alive) ?? me);
  let rf = byId(G, sel);
  const foeAlive = G.fighters.find((f) => f.team === 1 && f.alive);
  if (!rf || !rf.alive || rf.id === lf.id) rf = foeAlive ?? rf;
  if (lf) setGauge($('hb-me'), lf, cur.id === lf.id);
  if (rf) setGauge($('hb-foe'), rf, cur.id === rf.id);
  $('hb-me').classList.toggle('tsel', !!lf && sel === lf.id); $('hb-foe').classList.toggle('tsel', !!rf && sel === rf.id);
}
function scheduleGauges() {
  clearTimeout(gaugeTimer);
  const d = Math.max(0, gaugeHold - performance.now());
  gaugeTimer = setTimeout(renderGauges, d);
}

function renderArena() {
  const me = byId(G, HUMAN), cur = currentFighter(G);
  const foeAlive = G.fighters.find((f) => f.team === 1 && f.alive);
  const left = me && me.alive ? me : (G.fighters.find((f) => f.team === 0 && f.alive) ?? me);
  let right = byId(G, sel);
  if (!right || !right.alive || right.id === left.id) right = foeAlive ?? right;
  arena.set(G, { leftId: left.id, rightId: right.id, curId: cur.id, canPick: humanTurn && left.id === HUMAN, pickId: HUMAN });
  scheduleGauges();
  const showPos = !!me && me.alive;
  $('hb-pos').classList.toggle('hidden', !showPos);
  if (showPos) {
    $('pos').value = String(Math.round(Uf(me.x0) * 100));
    $('pos').disabled = !humanTurn;
    $('pos-v').textContent = `x₀ = ${parseFloat(me.x0.toPrecision(3))}`;
  }
}

function renderMoves() {
  const box = $('moves');
  if (!box) return;
  box.innerHTML = LAST.map((m) => `<span class="mv ${m.mine ? 'ally' : 'foe'} ${m.ok ? '' : 'bad'}"><b>${esc(m.a.name.slice(0, 8))}</b>→${esc(m.t.name.slice(0, 8))} ${esc(String(m.label ?? '').slice(0, 12))} ${m.d >= 0.5 ? `<i>−${m.d.toFixed(0)}</i>` : m.d <= -0.5 ? `<i class="h">+${(-m.d).toFixed(0)}</i>` : ''}</span>`).join('');
}
function showImpact(result, target) {
  const im = result.impact;
  if (!im) return;
  const html = impactHTML(im, target.name);
  // Le panneau d'impact apparaît au moment où le coup touche (après l'animation)
  setTimeout(() => { $('impact').innerHTML = html; $('hb-impact').classList.remove('hidden'); }, result.animMs ?? 0);
  $('ex-impact').innerHTML = html;
}

const ATTACK_TYPES = ['compose', 'threshold', 'deriv', 'integral', 'inverse', 'powser', 'factor'];

function renderPanel() {
  const me = byId(G, HUMAN);
  const dead = !me || !me.alive;
  $('panel').classList.toggle('hidden', dead);
  $('watch').classList.toggle('hidden', !dead);
  if (dead) { $('watch').textContent = t('game.dead', { n: MAX_ROUNDS }); return; }
  const tm = $('turn-msg');
  if (humanTurn) tm.textContent = t('game.yourturn');
  else if (tm.textContent === t('game.yourturn')) tm.textContent = '';
  const tgtNow = byId(G, sel);
  const dmgOf = (mv) => {
    if (!humanTurn || !tgtNow || !tgtNow.alive) return null;
    const r = applyMove(G, mv, { free: true });
    if (r.result.illegal) return null;
    if (!r.result.ok) return { fail: true, reason: r.result.reason, rupture: r.result.rupture };
    return { d: pvF(tgtNow) - pvF(byId(r.state, tgtNow.id)), blocked: r.result.blocked, fell: byId(r.state, tgtNow.id).x0 !== tgtNow.x0 };
  };
  const ids = availableCards(G.level, G.allowed);
  // évaluation de chaque carte par le moteur (mêmes règles que le vrai coup) : dégâts à l'adversaire choisi, PV gagnés pour soi, ou échec + raison
  const evalCard = (id) => {
    const c = CARDS[id];
    if (!humanTurn) return null;
    if (ATTACK_TYPES.includes(c.type) && tgtNow && tgtNow.alive && tgtNow.team !== me.team) {
      const x = dmgOf({ kind: 'card', card: id, param: c.param ? c.param.def : undefined, actor: HUMAN, target: tgtNow.id });
      if (!x) return null;
      return x.fail ? { fail: true, reason: x.reason } : x.blocked ? { blocked: true } : { score: x.d, kind: 'atk' };
    }
    if (c.selfOnly) {
      const r = applyMove(G, { kind: 'card', card: id, param: c.param ? c.param.def : undefined, actor: HUMAN, target: HUMAN }, { free: true });
      if (r.result.illegal) return null;
      if (!r.result.ok) return { fail: true, reason: r.result.reason };
      return { score: pvF(byId(r.state, HUMAN)) - pvF(me), kind: 'self' };
    }
    return null;
  };
  const evals = new Map(ids.map((id) => [id, evalCard(id)]));
  let bestId = null, bestScore = 0.5;
  if (coachOn) for (const [id, e] of evals) if (e && e.score > bestScore && me.energy >= moveCost(me, { kind: 'card', card: id })) { bestScore = e.score; bestId = id; }
  $('hand').innerHTML = ids.map((id) => {
    const c = CARDS[id];
    const cost = moveCost(me, { kind: 'card', card: id });
    const off = !humanTurn || me.energy < cost;
    const e = evals.get(id);
    let tag = '';
    if (e && e.fail) tag = '<span class="no">✕</span>';
    else if (e && e.blocked) tag = '<span class="no">🛡</span>';
    else if (e && e.kind === 'atk' && e.score >= 0.5) tag = `<span class="dmg">−${e.score.toFixed(0)}</span>`;
    else if (e && e.kind === 'self' && e.score >= 0.5) tag = `<span class="dmg heal">+${e.score.toFixed(0)}</span>`;
    else if (c.type === 'series') tag = '<span class="no">Σ</span>';
    if (id === bestId) tag += '<span class="star">⭐</span>';
    return chipHTML(id, cost, { on: selCard === id, off, tag });
  }).join('');
  // conseil : la meilleure carte et la loi qui la justifie (valeurs calculées par le moteur, pas estimées)
  const ch = $('coach');
  if (ch) {
    if (bestId && !selCard && !exprAst) {
      const e = evals.get(bestId);
      ch.innerHTML = `💡 ${esc(t(e.kind === 'self' ? 'coach.self' : 'coach.atk', { c: cardName(bestId), v: e.score.toFixed(0) }))} `;
      ch.classList.remove('hidden');
    } else ch.classList.add('hidden');
  }
  // cibles : n'importe quel combattant vivant, moi compris
  const tg = $('tgt');
  if (tg) tg.innerHTML = G.fighters.filter((f) => f.alive).map((f) => `<button class="tg ${f.team === 1 ? 'foe' : 'ally'} ${f.id === sel ? 'sel' : ''}" data-id="${f.id}">${esc(f.id === HUMAN ? t('tgt.me') : f.name.slice(0, 10))}</button>`).join('');
  $('game').classList.toggle('hand-off', !humanTurn || folded);
  $('hand-fold').textContent = folded ? '⌃' : '⌄';

  const det = $('card-detail');
  if (selCard) {
    const c = CARDS[selCard];
    let prm = '';
    if (c.param) prm = `<div class="prm"><span>${T(c.param.name + '=')}</span><input type="range" id="prm" min="${c.param.min}" max="${c.param.max}" step="${c.param.step}" value="${param}"><b id="prm-v">${esc(paramLabel(c, param))}</b></div>`;
    det.innerHTML = `<div>${esc(cardLaw(selCard))}</div>${prm}`;
    det.classList.remove('hidden');
    const r = $('prm');
    if (r) { r.oninput = () => { param = Number(r.value); if (c.param.nonzero && param === 0) param = c.param.step; $('prm-v').textContent = paramLabel(c, param); }; r.onchange = renderPanel; }
  } else det.classList.add('hidden');

  const tgt = byId(G, sel);
  let pv = '';
  const sc = selCard ? CARDS[selCard] : null;
  if (tgt && tgt.alive && (selCard || exprAst) && humanTurn) {
    if (sc && !ATTACK_TYPES.includes(sc.type)) pv = esc(sc.type === 'series' ? t('prev.series') : sc.type === 'criterion' ? t('prev.criterion') : t('prev.shield'));
    else {
      const x = dmgOf(exprAst ? { kind: 'expr', src: $('expr-in').value, actor: HUMAN, target: tgt.id } : { kind: 'card', card: selCard, param, actor: HUMAN, target: tgt.id });
      if (x && x.fail) pv = `<span class="bad">${esc(t(x.rupture ? 'prev.rupture' : 'prev.fail'))} ${esc(x.reason ?? '')}</span>`;
      else if (x && x.blocked) pv = esc(t('prev.blocked', { n: tgt.name }));
      else if (x) pv = t('prev.effect', { n: esc(tgt.name), a: pvF(tgt).toFixed(1), b: (pvF(tgt) - x.d).toFixed(1) }) + ' ' + (x.fell ? ` <span class="bad">${esc(t('prev.fall', { n: tgt.name }))}</span> ` : '') + (x.d >= 0.05 ? `(<span class="dmg">−${x.d.toFixed(1)}</span>)` : x.d <= -0.05 ? `(<span class="dmg heal">+${(-x.d).toFixed(1)}</span>)` : `(${esc(t('prev.none'))})`);
    }
  }
  $('preview').innerHTML = pv;
  const bad = selCard && CARDS[selCard].selfOnly && tgt && tgt.team !== me.team;
  const cost = exprAst ? moveCost(me, { kind: 'expr' }, exprAst) + extraOf() : selCard ? moveCost(me, { kind: 'card', card: selCard }) : 0;
  $('btn-play').disabled = !humanTurn || !tgt || !tgt.alive || bad || (!exprAst && !selCard) || me.energy < cost;
  $('btn-play').textContent = exprAst || selCard ? t('game.playon', { n: tgt ? tgt.name : '…', c: cost }) : t('game.choose');
  $('btn-id').disabled = !humanTurn;
}

function logEntry({ title, cls = '', lines, result = null }) {
  const d = document.createElement('div');
  d.className = `entry ${cls}`;
  const wi = result ? whyList.push(result) - 1 : -1;
  d.innerHTML = `<div class="t">${esc(title)}</div>` + lines.map((l) =>
    `<div class="l ${l.law ? 'law' : ''}">${esc(l.txt)}</div>${l.tex ? `<div class="tx">${T(l.tex)}</div>` : ''}`).join('')
    + (wi >= 0 ? `<button class="why" data-w="${wi}">${esc(t('log.why'))}</button>` : '');
  $('log').prepend(d);
  if (REC && REC.steps.length < 400) REC.steps.push({ title, cls, lines: lines.map((l) => ({ txt: l.txt, tex: l.tex, law: l.law })), snap: snap(), fs: packFighters(G) });
}

// ---------- Événements ----------
function wire() {
  const pick = (e) => {
    const el = e.target.closest('.fighter');
    if (!el) return;
    const f = byId(G, el.dataset.id);
    if (f && f.alive) { sel = f.id; sfx('click'); render(); }
  };
  $('foes').onclick = pick; $('allies').onclick = pick;
  $('log').onclick = (e) => {
    const b = e.target.closest('.why');
    if (!b) return;
    const lines = explainMove(whyList[Number(b.dataset.w)]);
    dialog(`<h3>${esc(t('why.title'))}</h3>` + (lines.length ? lines.map((l) => `<p class="${l.law ? 'law' : ''}">${esc(l.txt)}</p>${l.tex ? `<div class="tx">${T(l.tex)}</div>` : ''}`).join('') : `<p>${esc(t('why.none'))}</p>`));
  };
  $('hand').onclick = (e) => {
    const b = e.target.closest('[data-card]');
    if (!b || !humanTurn) return;
    const id = b.dataset.card, me = byId(G, HUMAN);
    if (me.energy < moveCost(me, { kind: 'card', card: id })) return;
    selCard = selCard === id ? null : id;
    param = selCard && CARDS[selCard].param ? CARDS[selCard].param.def : null;
    exprAst = null; forged = null; $('expr-in').value = ''; $('expr-prev').textContent = ''; $('expr-prev').className = 'expr-prev';
    const c = selCard && CARDS[selCard];
    if (c && c.selfOnly) sel = HUMAN;
    else if (c && byId(G, sel).team === 0 && ['series', 'threshold', 'powser'].includes(c.type)) sel = G.fighters.find((f) => f.team === 1 && f.alive).id;
    sfx('click');
    render();
  };
  $('expr-in').oninput = (ev) => {
    if (ev && typeof ev === 'object') forged = null;
    const v = $('expr-in').value.trim();
    const p = $('expr-prev');
    exprAst = null;
    if (!v) { forged = null; p.textContent = ''; p.className = 'expr-prev'; render(); return; }
    try {
      const ast = parse(v);
      if (levelOfAst(ast) > G.level) throw new Error(t('game.locked'));
      exprAst = ast; selCard = null; param = null;
      p.className = 'expr-prev';
      p.innerHTML = `${T('f(x)=' + astTex(ast))} · ${esc(t('game.cost'))} ⚡${moveCost(byId(G, HUMAN), { kind: 'expr' }, ast) + extraOf()}`;
    } catch (e) { p.className = 'expr-prev err'; p.textContent = e.message; }
    render();
  };
  $('forge-chips').onclick = (e) => {
    const b = e.target.closest('[data-w],[data-c]'); if (!b || !humanTurn) return;
    const w = b.dataset.w ? clashWeapons().find((x) => x.id === b.dataset.w) : null, c = b.dataset.c ? (G.copied ?? []).filter((x) => x.team !== 0)[+b.dataset.c] : null;
    const src = w ? w.src : c ? c.src : null; if (!src) return;
    $('expr-in').value = src; $('expr-in').oninput(); forged = w ?? (c ? { name: c.name, src: c.src } : null); $('expr-in').oninput(true); sfx('click'); render();
  };
  $('tgt').onclick = (e) => { const b = e.target.closest('[data-id]'); if (!b || !G) return; const f = byId(G, b.dataset.id); if (f && f.alive) { sel = f.id; sfx('click'); render(); } };
  $('hand-fold').onclick = () => { folded = !folded; renderPanel(); };
  const gaugeSel = (el) => () => { const f = G && byId(G, el.dataset.fid); if (f && f.alive) { sel = f.id; sfx('click'); render(); } };
  $('hb-me').onclick = gaugeSel($('hb-me')); $('hb-foe').onclick = gaugeSel($('hb-foe'));
  $('btn-play').onclick = play;
  $('btn-id').onclick = () => {
    if (!humanTurn) return;
    humanTurn = false; stopTimer(); reactLeft = 0;
    doMove({ kind: 'id', actor: HUMAN, target: HUMAN });
    later(endTurn, 900);
  };
}

// ---------- Duel en ligne ----------
// Le journal de coups (identique pour tous) est la seule source de vérité : chaque client rejoue ce que le serveur a validé.
function ffState(G0, P, log) {
  let G = G0, k = 0, guard = 0;
  while (guard++ < 900) {
    const probe = startTurn(G).state;
    if (probe.done) return G;
    const cur = currentFighter(probe);
    if (!cur.alive) { G = advance(probe); continue; }
    if (k >= log.length) return G;
    let S2 = probe, played = false;
    while (k < log.length && !played) {
      const e = log[k++], id = P.to(e.a);
      if (e.ev[0] === 'pos') { const r = moveTo(S2, id, e.ev[1]); if (r.ok) S2 = r.state; }
      else { const m = e.ev[1]; S2 = applyMove(S2, { ...m, target: P.to(m.target), actor: id }).state; played = true; }
    }
    if (S2.done) return S2;
    G = advance(S2);
  }
  return G;
}
export function startDuel(room) {
  const names = []; room.seats.forEach((s) => { names[s.slot] = s.name; });
  const { G: G0, P } = pvpLocal({ level: room.level, seed: room.seed, size: room.size, names }, room.mySlot);
  const G1 = ffState(G0, P, room.log ?? []);
  const looks = {};
  for (const s of room.seats) looks[P.to(slotId(s.slot))] = s.look ? { color: s.look.color, outfit: sanitizeOutfit(s.look.outfit) } : {};
  startGame(null, null, { room, P, G: G1, since: room.n ?? 0, looks });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function pvSend(mv) {
  const pv = PV; if (!pv) return;
  const m = { kind: mv.kind, target: pv.P.from(mv.target ?? mv.actor) };
  if (mv.kind === 'card') { m.card = mv.card; m.param = mv.param ?? null; }
  const evs = []; if (pv.pos !== null && pv.pos !== undefined) evs.push(['pos', pv.pos]); evs.push(['mv', m]);
  const sinceBefore = pv.since; pv.since += evs.length;   // mes propres entrées ne doivent pas me revenir au prochain sondage
  (async () => {
    for (let a = 0; a < 3; a++) {
      if (PV !== pv) return;
      try { await RKC.roomMove(pv.room.id, evs, sinceBefore); return; } catch (e) { if (e.status === 400 || e.status === 409) return pvResync(); await sleep(1200); }
    }
    pvResync();
  })();
}
async function pvResync() {
  const pv = PV; if (!pv || pv.resyncing || pv.ended) return; pv.resyncing = true;
  $('turn-msg').textContent = t('pv.resync');
  for (let a = 0; a < 6 && PV === pv; a++) {
    try {
      const room = await RKC.roomGet(pv.room.id, 0);
      if (room.state === 'done') { pv.resyncing = false; return pvEnd(); }
      room.mySlot = pv.room.mySlot; room.seats = room.seats.length ? room.seats : pv.room.seats; room.log = room.log ?? [];
      return startDuel(room);
    } catch { await sleep(1500); }
  }
  pv.resyncing = false;
}
function remoteTurn(cur) {
  const pv = PV, my = gen; if (!pv) return;
  const poll = async () => {
    if (PV !== pv || gen !== my || pv.ended) return;
    if (pv.queue.length) return playRemote(cur);
    try {
      const r = await RKC.roomGet(pv.room.id, pv.since);
      if (PV !== pv || gen !== my) return;
      pv.fails = 0;
      if (r.log.length) { pv.queue.push(...r.log); pv.since = r.n; return playRemote(cur); }
      if (r.state === 'done') return pvEnd();
      $('turn-msg').textContent = t('pv.wait', { n: cur.name }) + (r.left_ms ? ` · ${Math.ceil(r.left_ms / 1000)} s` : '');
    } catch (e) {
      if (++pv.fails >= 8) { $('turn-msg').textContent = t('rk.err.offline'); }
    }
    later(poll, 1800);
  };
  poll();
}
function playRemote(cur) {
  const pv = PV; if (!pv) return;
  let mv = null;
  while (pv.queue.length) {
    const e = pv.queue.shift();
    if (pv.P.to(e.a) !== cur.id) return pvResync();
    if (e.ev[0] === 'pos') { const r = moveTo(G, cur.id, e.ev[1]); if (r.ok) G = r.state; continue; }
    mv = { ...e.ev[1], target: pv.P.to(e.ev[1].target), actor: cur.id }; break;
  }
  if (!mv) return remoteTurn(cur);
  render();
  const r = doMove(mv);
  if (r?.illegal) return pvResync();
  later(endTurn, Math.max(900, (r?.animMs ?? 0) + 700) * Math.max(speed(), 0.4));
}
async function pvEnd() {
  const pv = PV; if (!pv || pv.ended) return; pv.ended = true;
  arena.stop(); stopVoice(); stopTimer();
  let room = null;
  for (let i = 0; i < 10; i++) { try { room = await RKC.roomGet(pv.room.id, 0); if (room.state === 'done') break; } catch { /* nouvelle tentative */ } await sleep(900); }
  PV = null;
  const w = room?.winner;
  sfx(w === pv.room.mySlot % 2 ? 'win' : 'lose'); music.go('menu');
  duelResult(room ?? pv.room, pv.room.mySlot);
}

function moveHuman(x) {
  if (!humanTurn || !G) return;
  const me = byId(G, HUMAN);
  const p = snapToDomain(me.D, x);
  if (p === null) return;
  const r = moveTo(G, HUMAN, p);
  if (r.ok) {
    G = r.state; sfx('click'); render();
    if (PV) PV.pos = p;
    if (RK) { const ev = RK.rec.ev; if (ev.length && ev[ev.length - 1][0] === 'pos') ev.pop(); ev.push(['pos', p]); }
  }
}

function boot() {
  initLang();
  initFriends();
  initTour();
  RKC.syncLook();   // apparence synchronisée avec le serveur (envoyée seulement si elle a changé)
  arena = createArena($('arena'), { onPick: moveHuman, beat: () => (settings().dance === false ? null : music.beat()), look: (f) => { const p = getProfile(); if (f.id === HUMAN) return { color: p.color, outfit: p.outfit }; if (PV) return PV.looks[f.id] ?? {}; if (f.team !== 0) return {}; const i = Math.max(0, G.fighters.filter((x) => x.team === 0 && x.id !== HUMAN).findIndex((x) => x.id === f.id)); const a = p.alliesLook[i] ?? {}; return { color: a.color || p.teamColor, outfit: a.outfit }; } });
  window.__arena = arena;
  setPerfMode(settings().perf ?? 'auto'); coachOn = settings().coach !== false;
  $('pos').oninput = () => moveHuman(Xu(Number($('pos').value) / 100));
  window.addEventListener('resize', () => arena.resize());
  // Toute l'application est en paysage : au premier toucher, on tente le plein écran + verrouillage (le navigateur peut refuser)
  const arm = () => { if (['duel', 'auth', 'missions'].includes(document.body.dataset.screen)) return; document.removeEventListener('pointerdown', arm); enterGameView(); music.arm(); };   // l’accueil et le Duel éclair restent jouables en portrait
  document.addEventListener('pointerdown', arm);
  applyI18n();
  initMenu();
  wire();
  document.addEventListener('omnimath:lang', () => { applyI18n(); });
  // Compte facultatif (v2.3) : au tout premier lancement, un écran d'accueil propose « Jouer en invité ». Un vrai compte dont la session a expiré revient à la connexion.
  document.addEventListener('omnimath:auth', () => gate());
  // Duel éclair (v2.4) : piège immédiat au tout premier lancement, et pour tout lien de défi « ?d=… »
  const challenge = new URLSearchParams(location.search).get('d');
  const friend = /^\d{4,7}$/.exec(new URLSearchParams(location.search).get('ami') ?? '')?.[0];
  if (challenge !== null || friend) history.replaceState(null, '', location.pathname);
  const greet = () => { if (friend) acceptFriendLink(friend); };   // lien d'invitation : la demande d'ami part, l'autre l'accepte
  if (!loggedIn() && !welcomedOnce()) welcome(() => { greet(); openDuel({ challenge }); });
  else { greet(); if (challenge !== null) openDuel({ challenge }); }
  // Application Android : un lien de défi ouvre directement l'application (App Links)
  const App = isNative() ? window.Capacitor.Plugins?.App : null;
  if (App) {
    let last = null;
    const openUrl = (url) => {
      const id = challengeIdFrom(url);
      if (!id || id === last) return;
      if (['game', 'battle'].includes(document.body.dataset.screen) && !confirm(t('qd.leaveq'))) return;
      last = id;
      if (!loggedIn() && !welcomedOnce()) welcome(() => openDuel({ challenge: id })); else openDuel({ challenge: id });
    };
    App.addListener('appUrlOpen', (e) => openUrl(e.url));
    App.getLaunchUrl().then((r) => openUrl(r?.url)).catch(() => {});
  }
  // Garde-fou anti-blocage : si plus rien n'avance, on débloque la partie (pause oubliée, tour jamais terminé)
  setInterval(() => {
    if (!G || G.done || $('game').classList.contains('hidden')) return;
    ambientFun();
    const overlay = ['explain', 'gmenu', 'qchat'].some((id) => !$(id).classList.contains('hidden'));
    if (paused && !overlay) { if (!window.__pz) window.__pz = performance.now(); else if (performance.now() - window.__pz > 1500) { window.__pz = 0; setPaused(false); } } else window.__pz = 0;
    if (!paused && !humanTurn && !PV && performance.now() - lastProgress > 12000 + ANIM_MS)   // (en duel, l'attente de l'adversaire est gérée par le serveur)
     { lastProgress = performance.now(); try { endTurn(); } catch { /* ignoré */ } }
    if (!paused && humanTurn && performance.now() - lastProgress > (turnSeconds() + reactLeft + 15) * 1000) { lastProgress = performance.now(); humanTurn = false; stopTimer(); try { doMove({ kind: 'id', actor: HUMAN, target: HUMAN }); later(endTurn, 900); } catch { /* ignoré */ } }
  }, 1000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
boot();
window.__omniOK = true;
try { sessionStorage.removeItem('omni.healed'); } catch { /* ignoré */ }
void ROLES; void MAX_ENERGY; void stageById; void stats;
