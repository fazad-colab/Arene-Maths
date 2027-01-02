// Duel éclair : un piège, quatre choix au plus, un chrono, une justification.
// En ligne, le serveur tire le piège, chronomètre et note (seul ce résultat permet de défier). Hors ligne : entraînement non vérifié.
import { t, L, getLang } from '../i18n.js';
import { $, esc, show, T } from '../util.js';
import { progress, saveProgress, getProfile } from '../store.js';
import { sfx, buzz } from '../fx.js';
import { isNative, nativeSave } from '../native.js';
import * as RK from '../ranked.js';
import { trapFromSeed, CATS } from '../quick/traps.js';
import { DURATION, isChallengeId, challengeUrl, record, newSeed, emptyDuel } from '../quick/duel.js';
import { drawCard } from '../quick/card.js';
import { texQuestion, texChoice } from '../quick/tex.js';
import { rankBanner } from './puzzles.js';
import { openMissions } from './missions.js';
import { OMNIMATH_URL } from '../config.js';

let run = 0, ticker = null, recent = [], done = 0;   // duels finis depuis l'ouverture du jeu
const stop = () => { clearInterval(ticker); ticker = null; };
const secs = (ms) => (ms / 1000).toFixed(1).replace('.', ',');
const head = () => `<div class="qd-hd"><h2>⚡ ${esc(t('qd.title'))}</h2><button id="qd-out" class="ghost small">✕</button></div>`;
const leave = () => { run++; stop(); show('menu'); };

// Écrit les formules $…$ avec KaTeX ; sans KaTeX, on garde l'écriture simple
const maths = (rich, plain) => (window.katex ? rich.split('$').map((s, i) => (i % 2 ? T(s) : esc(s))).join('') : esc(plain));

const notice = (k, vars) => `<div class="qd-friend">${esc(t(k, vars))}</div>`;

// challenge : identifiant reçu par lien de défi
export async function openDuel({ challenge = null } = {}) {
  const me = ++run; stop();
  show('duel');
  const box = $('duel');
  box.innerHTML = `${head()}<p class="sub" role="status">${esc(t('qd.loading'))}</p>`;
  $('qd-out').onclick = leave;
  const from = isChallengeId(challenge) ? challenge : null;
  let note = challenge !== null && !from ? 'qd.bad' : null, srv = null;
  try {
    await RK.ensureSession();
    try { srv = await RK.quickStart(from); } catch (e) {
      if (!from || (e.status !== 404 && e.status !== 409)) throw e;
      note = e.status === 409 ? 'qd.own' : 'qd.bad';
      srv = await RK.quickStart(null);
    }
  } catch {
    if (me !== run) return;
    if (from) {   // un défi ne se joue pas hors ligne : le piège est sur le serveur
      box.innerHTML = `${head()}${notice('qd.need')}<div class="qd-row"><button id="qd-retry" class="primary">${esc(t('qd.retry'))}</button><button id="qd-arena" class="ghost">${esc(t('qd.arena'))}</button></div>`;
      $('qd-out').onclick = leave; $('qd-arena').onclick = leave; $('qd-retry').onclick = () => openDuel({ challenge });
      return;
    }
  }
  if (me !== run) return;
  play(me, srv, note);
}

function play(me, srv, note) {
  const box = $('duel'), seed = srv ? srv.seed : newSeed(recent), trap = trapFromSeed(seed);
  recent = [...recent, trap.family].slice(-8);
  const friend = srv?.vs ?? null;
  box.innerHTML = `${head()}
    ${friend ? notice('qd.friend', { s: friend.score, t: secs(friend.ms) }) : ''}
    ${note ? notice(note) : ''}
    ${srv ? '' : notice('qd.offline')}
    <p class="sub">${esc(t('qd.sub'))}</p>
    <div id="timer-qd" class="bar"><i style="width:100%"></i></div>
    <div class="qd-q"><div class="qd-cat">${esc(L(CATS[trap.cat]))}</div>${maths(L(texQuestion(trap)), L(trap.q))}</div>
    ${srv && !srv.result ? `<div class="qd-row qd-bet" role="group" aria-label="${esc(t('qd.bet'))}"><button data-bet="safe" class="on" aria-pressed="true">${esc(t('qd.safe'))}</button><button data-bet="risk" aria-pressed="false">${esc(t('qd.risk'))}</button></div><p class="fine">${esc(t('qd.betwhy'))}</p>` : ''}
    <div class="qd-ch">${trap.choices.map((c, i) => `<button data-i="${i}">${maths(L(texChoice(c)), L(c))}</button>`).join('')}</div>
    <div id="qd-res"></div>`;
  $('qd-out').onclick = leave;
  const t0 = performance.now() - (srv ? DURATION * 1000 - srv.left_ms : 0);
  let answered = false, bet = 'safe';
  const bets = box.querySelector('.qd-bet');
  if (bets) bets.onclick = (e) => {
    const b = e.target.closest('[data-bet]'); if (!b || answered) return;
    bet = b.dataset.bet;
    bets.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  };
  const lock = () => box.querySelectorAll('.qd-ch button, .qd-bet button').forEach((b) => { b.disabled = true; });
  const send = async (i, ms) => {
    $('qd-res').innerHTML = `<p class="sub" role="status">${esc(t('qd.checking'))}</p>`;
    try {
      const r = await RK.quickAnswer(srv.id, i, Math.round(ms), bet);
      if (me !== run) return;
      if (!r.again) { done++; keep((pr) => { pr.xp = Math.max(0, pr.xp + r.gain); }); }
      verdict(trap, r, friend, { id: srv.id, stats: r, xp: r.gain });
    } catch {
      if (me !== run) return;
      $('qd-res').innerHTML = `${notice('qd.lost')}<button id="qd-retry" class="primary">${esc(t('qd.retry'))}</button>`;
      $('qd-retry').onclick = () => send(i, ms);
    }
  };
  const answer = (i, ms) => {
    if (answered || me !== run) return;
    answered = true; stop(); lock();
    if (srv) return send(i, ms);
    const pr = progress();
    const { state, result } = record(pr.duel ?? emptyDuel(), seed, i, ms);
    pr.duel = state; saveProgress(pr);
    done++;
    verdict(trap, result, null, { id: null, stats: state, xp: result.xp });
  };
  if (srv?.result) { answered = true; lock(); return verdict(trap, srv.result, friend, { id: srv.id, stats: srv.result, xp: srv.result.gain }); }   // déjà joué : pas de seconde chance
  box.querySelector('.qd-ch').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) answer(Number(b.dataset.i), performance.now() - t0); };
  ticker = setInterval(() => {
    if (me !== run || $('duel').classList.contains('hidden')) return stop();
    const ms = performance.now() - t0, bar = box.querySelector('#timer-qd i');
    if (bar) bar.style.width = `${Math.max(0, 100 - ms / (DURATION * 10))}%`;
    if (ms >= DURATION * 1000) answer(-1, DURATION * 1000);
  }, 100);
}
// XP affichés sur l'appareil (division locale, visible de toi seul)
function keep(fn) { const pr = progress(); pr.duel = { ...emptyDuel(), ...pr.duel }; fn(pr.duel); saveProgress(pr); }

function verdict(trap, r, friend, { id, stats, xp }) {
  const box = $('duel'), ok = r.correct;
  sfx(ok ? 'win' : 'lose'); buzz(ok ? 30 : 120);
  box.querySelectorAll('.qd-ch button').forEach((b, i) => {
    b.disabled = true;
    if (trap.choices[i].ok) b.classList.add('ok'); else if (i === r.choice) b.classList.add('ko');
  });
  box.querySelector('#timer-qd').classList.add('hidden');
  const title = ok ? t('qd.right') : r.choice < 0 ? t('qd.late') : t('qd.wrong');
  const vs = friend ? t(r.total > friend.score ? 'qd.win' : r.total < friend.score ? 'qd.lose' : 'qd.tie', { a: r.total, b: friend.score }) : '';
  $('qd-res').innerHTML = `
    <div class="qd-v ${ok ? 'ok' : 'ko'}">${esc(title)}</div>
    ${r.again ? `<p class="fine">${esc(t('qd.again'))}</p>` : ''}
    <div class="qd-why">${esc(L(trap.why))}</div>
    <table class="qd-pts"><tbody>
      <tr><td>${esc(t('qd.victory'))}</td><td>${r.victory}</td></tr>
      <tr><td>${esc(t('qd.speed', { t: secs(r.ms) }))}</td><td>${r.speed}</td></tr>
      <tr><td>${esc(t('qd.total'))}</td><td>${r.total}</td></tr>
    </tbody></table>
    <p class="fine">${esc(t(id ? 'qd.verified' : 'qd.unverified'))}</p>
    ${vs ? `<div class="qd-friend">${esc(vs)}</div>` : ''}
    <p class="fine">🔥 ${esc(t('qd.streak', { n: stats.streak, b: stats.best }))} · ${esc(t('qd.acc', { r: stats.right, p: stats.played }))} · ${esc(t('qd.xp', { n: xp < 0 ? `−${-xp}` : `+${xp}` }))}</p>
    ${rankBanner()}
    <div class="qd-row">
      ${id ? `<button id="qd-chal" class="primary">${esc(t('qd.challenge'))}</button>` : ''}
      <button id="qd-next">${esc(t(friend ? 'qd.revenge' : 'qd.next'))}</button>
    </div>
    <div id="qd-share"></div>
    ${OMNIMATH_URL && done >= 3 ? `<p class="fine"><a href="${esc(OMNIMATH_URL)}" target="_blank" rel="noopener">${esc(t('qd.omni'))}</a></p>` : ''}
    <div class="qd-row"><button id="qd-mis">🎯 ${esc(t('ms.title'))}</button></div>
    <div class="qd-row"><button id="qd-arena" class="ghost">${esc(t('qd.arena'))}</button></div>`;
  $('qd-next').onclick = () => openDuel();
  $('qd-arena').onclick = leave;
  $('qd-mis').onclick = () => { run++; openMissions(); };
  if (id) $('qd-chal').onclick = () => { RK.quickShare(id).catch(() => {}); sharePanel(trap, r, id); };
  $('qd-res').scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
}

function sharePanel(trap, r, id) {
  const url = challengeUrl(RK.rkState().url, id);
  const canvas = document.createElement('canvas');
  const name = getProfile().name || RK.rkState().name || t('qd.c.me');
  let tall = true, art = null;
  if (r.img) {   // la question écrite comme au tableau (même image que l'aperçu du lien)
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { art = im; if ($('qd-img')) paint(); };
    im.src = `${RK.rkState().url}/og/q/${r.img}.png`;
  }
  const paint = () => {
    drawCard(canvas, { title: t('qd.c.title'), cat: L(CATS[trap.cat]), question: L(trap.q), art: getLang() === 'en' ? null : art, name, time: t('qd.c.ok', { t: secs(r.ms) }), points: t('qd.c.pts', { s: r.total }), cta: t('qd.c.cta'), url: url.replace(/^https?:\/\//, ''), proof: t('qd.c.proof'), tall });
    $('qd-img').src = canvas.toDataURL('image/png');
  };
  $('qd-share').innerHTML = `<div class="qd-row"><button id="qd-tall">${esc(t('qd.f.tall'))}</button><button id="qd-sq">${esc(t('qd.f.sq'))}</button></div>
    <img id="qd-img" class="qd-card" alt="${esc(t('qd.c.title'))}">
    <div class="qd-link">${esc(url)}</div>
    <div class="qd-row"><button id="qd-send" class="primary">${esc(t('qd.share'))}</button><button id="qd-copy">${esc(t('qd.copy'))}</button></div>
    <p id="qd-msg" class="fine" role="status"></p>`;
  const say = (k) => { const m = $('qd-msg'); if (m) m.textContent = t(k); };
  const copy = async () => { try { await navigator.clipboard.writeText(`${t('qd.msg')} ${url}`); say('qd.copied'); } catch { say('qd.nocopy'); } };
  $('qd-tall').onclick = () => { tall = true; paint(); };
  $('qd-sq').onclick = () => { tall = false; paint(); };
  $('qd-copy').onclick = copy;
  $('qd-send').onclick = async () => {
    const text = `${t('qd.msg')} ${url}`;
    if (isNative()) { try { await window.Capacitor.Plugins.Share.share({ text }); } catch { /* annulé */ } return; }
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    const file = blob && new File([blob], 'defi-eclair.png', { type: 'image/png' });
    try {
      if (file && navigator.canShare?.({ files: [file] })) return void (await navigator.share({ files: [file], text }));
      if (navigator.share) return void (await navigator.share({ text }));
    } catch (e) { if (e?.name === 'AbortError') return; }
    copy();
  };
  if (isNative()) {
    const save = document.createElement('button'); save.textContent = '🖼';
    save.onclick = async () => { if (await nativeSave('defi-eclair.png', canvas.toDataURL('image/png').split(',')[1], { base64: true })) say('qd.saved'); };
    $('qd-copy').after(save);
  }
  paint();
  $('qd-share').scrollIntoView?.({ behavior: 'smooth' });
}
