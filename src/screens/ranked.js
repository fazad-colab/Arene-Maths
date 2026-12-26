// Mode Classé : parties vérifiées par le serveur du Robot Chérif (graine imposée, armes certifiées, rejeu complet).
import { t, L } from '../i18n.js';
import { $, esc, T, page } from '../util.js';
import { progress, saveProgress, getProfile } from '../store.js';
import { CLASSES, classIndex } from '../classes.js';
import { SKILLS } from '../battle/engine.js';
import { clashWeapons, battleWeapons, forgeStore } from './forge.js';
import { playBattle } from './battle.js';
import * as RK from '../ranked.js';

const errMsg = (e) => ({ INSECURE: t('rk.badurl'), NO_SERVER: t('rk.err.nosrv'), OFFLINE: t('rk.err.offline'), TIMEOUT: t('rk.err.timeout') }[e.message] ?? e.message);
const certOf = (w) => !!w.cert && w.certFor === RK.rkState().id;
export const certifiedBattle = (ci) => battleWeapons(ci).filter(certOf);
export const certifiedClash = (level) => clashWeapons().filter(certOf);

let ctx = null;
export function openRanked(c) { ctx = c ?? ctx; home(); }

// ---------- accueil / connexion ----------
async function home() {
  const st = RK.rkState();
  if (!st.url) return setup();
  const body = page(t('rk.title'), `<p class="fine">${esc(t('rk.connecting'))}</p>`, 'menu');
  try { await RK.health(); } catch (e) { return fail(body, e); }
  if (!st.id) return register();
  menu();
}
function fail(body, e) {
  body.innerHTML = `<p class="goal">⚠ ${esc(errMsg(e))}</p><div class="row"><button id="rk-retry" class="primary">${esc(t('rk.retry'))}</button>${RK.rkState().fixed ? '' : `<button id="rk-srv" class="ghost">${esc(t('rk.changesrv'))}</button>`}</div>`;
  $('rk-retry').onclick = home; if ($('rk-srv')) $('rk-srv').onclick = setup;
}
function setup() {
  const st = RK.rkState();
  const body = page(t('rk.title'), `<div class="sh-hello"><span class="sh-bot big">🤖</span><p class="fine left">${esc(t('rk.intro'))}</p></div>
    <p class="goal">${esc(t('rk.nosrv'))}</p>
    <label class="field">${esc(t('rk.srvurl'))}<input id="rk-url" type="text" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://…" value="${esc(st.url)}"></label>
    <div class="row"><button id="rk-go" class="primary">${esc(t('rk.connect'))}</button></div><div id="rk-msg" class="fine left"></div>
    <details class="bk-toc"><summary>${esc(t('rk.rules.t'))}</summary><div class="bk">${rulesHTML()}</div></details>`, 'menu');
  $('rk-go').onclick = async () => {
    const u = $('rk-url').value.trim();
    if (!RK.isSecureUrl(u)) { $('rk-msg').textContent = t('rk.badurl'); return; }
    RK.setServer(u); $('rk-msg').textContent = t('rk.connecting');
    try { await RK.health(); home(); } catch (e) { $('rk-msg').textContent = errMsg(e); }
  };
  void body;
}
function register() {
  const pf = getProfile();
  const body = page(t('rk.title'), `<p class="fine left">${esc(t('rk.reg.intro'))}</p>
    <label class="field">${esc(t('rk.pseudo'))}<input id="rk-name" type="text" maxlength="16" autocomplete="off" value="${esc(pf.name || '')}"></label>
    <div class="row"><button id="rk-reg" class="primary">${esc(t('rk.reg.go'))}</button></div><div id="rk-msg" class="fine left"></div>`, 'menu');
  $('rk-reg').onclick = async () => {
    $('rk-msg').textContent = '…';
    try { await RK.ensurePlayer($('rk-name').value.trim()); menu(); } catch (e) { $('rk-msg').textContent = errMsg(e); }
  };
  void body;
}
const RULES = ['rk.rule.1', 'rk.rule.2', 'rk.rule.3', 'rk.rule.4', 'rk.rule.5', 'rk.rule.6', 'rk.rule.7'];
const rulesHTML = () => `<ul>${RULES.map((k) => `<li>${esc(t(k))}</li>`).join('')}</ul>`;

function menu() {
  const s = RK.rkState();
  const body = page(t('rk.title'), `<p class="fine left">${esc(t('rk.hello', { n: s.name ?? '?' }))}</p>
    <div class="hub">
      <button id="rk-b" class="primary">${esc(t('rk.battle'))}</button>
      <button id="rk-c" class="primary">${esc(t('rk.clash'))}</button>
      <button id="rk-lb">${esc(t('rk.lb'))}</button>
      <button id="rk-w">${esc(t('rk.weapons'))}</button>
      <button id="rk-acc" class="ghost">${esc(t('rk.account'))}</button>
      <button id="rk-r" class="ghost">${esc(t('rk.rules.t'))}</button>
    </div>`, 'menu');
  $('rk-b').onclick = pickBattle; $('rk-c').onclick = pickClash; $('rk-lb').onclick = () => board('battle');
  $('rk-w').onclick = weaponsPage; $('rk-acc').onclick = account;
  $('rk-r').onclick = () => { const b = page(t('rk.rules.t'), `<div class="bk">${rulesHTML()}</div><div class="row"><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu'); $('rk-back').onclick = menu; void b; };
}
const back = (id = 'rk-back') => { const b = $(id); if (b) b.onclick = menu; };

// ---------- Battle classé ----------
function pickBattle() {
  const pr = progress(), mine = classIndex(getProfile().cls);
  const unlocked = (i) => i <= mine || (pr.battle?.[CLASSES[i - 1].id]?.stars ?? 0) > 0;
  const body = page(t('rk.battle'), `<p class="fine left">${esc(t('rk.battle.sub'))}</p>
    <div class="tiles">${CLASSES.map((c, i) => `<button class="tile ${unlocked(i) ? '' : 'far'}" data-i="${i}" ${unlocked(i) ? '' : 'disabled'}><span class="ti-k">${unlocked(i) ? '🏆' : '🔒'}</span><span class="ti-t">${esc(L(c.name))}</span><span class="st">⚒ ${certifiedBattle(i).length}</span></button>`).join('')}</div>
    <div class="row"><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu');
  back();
  body.onclick = async (e) => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return;
    const ci = Number(b.dataset.i);
    try {
      b.disabled = true;
      const s = await RK.issueSeed('battle', { ci });
      playBattle({ ci, team: false, role: 'alg', ranked: { seed: s.seed, done: (rec, st) => send(s.token, rec, 'battle', st) } });
    } catch (er) { b.disabled = false; alertBox(errMsg(er)); }
  };
}
// ---------- Clash classé ----------
function pickClash() {
  let level = Math.min(3, Math.max(0, classIndex(getProfile().cls) >= 7 ? 2 : 1)), diff = 'normal';
  const body = page(t('rk.clash'), `<p class="fine left">${esc(t('rk.clash.sub'))}</p>
    <div class="seg" id="rk-lv">${[0, 1, 2, 3].map((l) => `<button data-l="${l}" class="${l === level ? 'sel' : ''}">${esc(t('lvl.' + l))}</button>`).join('')}</div>
    <div class="seg" id="rk-df"><button data-d="normal" class="sel">${esc(t('diff.normal'))}</button><button data-d="difficile">${esc(t('diff.difficile'))}</button></div>
    <p id="rk-wn" class="fine left"></p>
    <div class="row"><button id="rk-go" class="primary">${esc(t('rk.play'))}</button><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu');
  back();
  const paint = () => { body.querySelectorAll('#rk-lv button').forEach((b) => b.classList.toggle('sel', +b.dataset.l === level)); body.querySelectorAll('#rk-df button').forEach((b) => b.classList.toggle('sel', b.dataset.d === diff)); $('rk-wn').textContent = t('rk.weapons.n', { n: certifiedClash(level).length }); };
  paint();
  body.addEventListener('click', (e) => { const l = e.target.closest('[data-l]'), d = e.target.closest('[data-d]'); if (l) level = +l.dataset.l; if (d) diff = d.dataset.d; if (l || d) paint(); });
  $('rk-go').onclick = async () => {
    try {
      $('rk-go').disabled = true;
      const s = await RK.issueSeed('clash', { level, diff });
      const weapons = certifiedClash(level).map((w) => ({ src: w.src.trim(), name: w.name, cert: w.cert }));
      ctx.startClash({ level, diff, seed: s.seed, weapons, done: (rec) => send(s.token, rec, 'clash') });
    } catch (er) { $('rk-go').disabled = false; alertBox(errMsg(er)); }
  };
}
const alertBox = (m) => { const d = document.createElement('div'); d.className = 'goal'; d.textContent = '⚠ ' + m; const b = $('page-body'); b.prepend(d); setTimeout(() => d.remove(), 6000); };

// ---------- envoi et verdict ----------
async function send(token, rec, mode, st = null) {
  const body = page(t('rk.verdict'), `<div class="sh-hello"><span class="sh-bot big">🤖</span><p class="fine left">${esc(t('rk.sending'))}</p></div>`, 'menu');
  try {
    const r = await RK.submit(token, rec);
    let h;
    if (r.verdict === 'accepted') h = `<div class="result win"><h3>✅ ${esc(t('rk.accepted'))}</h3><p class="big">+${r.points} ${esc(t('rk.pts'))}</p><p class="fine">${esc(t('rk.accepted.tx'))}</p></div>`;
    else if (r.verdict === 'review') h = `<div class="result"><h3>🕵 ${esc(t('rk.review'))}</h3><p class="fine">${esc(t('rk.review.tx'))}</p></div>`;
    else h = `<div class="result lose"><h3>⛔ ${esc(t('rk.rejected'))}</h3><p class="fine">${esc(t('rk.rejected.tx'))}</p><ul>${(r.reasons ?? []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    body.innerHTML = h + lessonsHTML(st) + `<div class="row"><button id="rk-lb2" class="primary">${esc(t('rk.lb'))}</button><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`;
    $('rk-lb2').onclick = () => board(mode); back();
  } catch (e) {
    body.innerHTML = `<p class="goal">⚠ ${esc(errMsg(e))}</p><p class="fine">${esc(t('rk.sendfail'))}</p><div class="row"><button id="rk-again" class="primary">${esc(t('rk.retry'))}</button><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`;
    $('rk-again').onclick = () => send(token, rec, mode, st); back();
  }
}

// Bilan pédagogique : ce que la partie t'a appris (lois nouvelles, erreurs et la loi violée)
function lessonsHTML(st) {
  const ls = st?.lessons; if (!ls) return '';
  const fails = Object.entries(ls.fails).sort((a, b) => b[1].n - a[1].n).slice(0, 4);
  const laws = ls.laws.slice(0, 5);
  if (!fails.length && !laws.length) return '';
  return `<div class="goal"><b>📘 ${esc(t('rk.lessons'))}</b>`
    + (laws.length ? `<p class="fine left">✨ ${esc(t('rk.newlaws'))}</p><ul>${laws.map((id) => `<li><b class="sk-tex">${esc(SKILLS[id].tex)}</b> ${esc(L(SKILLS[id].law))}</li>`).join('')}</ul>` : '')
    + (fails.length ? `<p class="fine left">⚠ ${esc(t('rk.mistakes'))}</p><ul>${fails.map(([id, f]) => `<li><b class="sk-tex">${esc(SKILLS[id].tex)}</b> ×${f.n} — ${esc(f.why)}</li>`).join('')}</ul>` : '')
    + '</div>';
}

// ---------- classements ----------
async function board(mode) {
  const body = page(t('rk.lb'), `<div class="seg" id="rk-tabs"><button data-m="battle" class="${mode === 'battle' ? 'sel' : ''}">${esc(t('rk.battle'))}</button><button data-m="clash" class="${mode === 'clash' ? 'sel' : ''}">${esc(t('rk.clash'))}</button></div><div id="rk-rows" class="fine">…</div><div class="row"><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu');
  back();
  body.querySelector('#rk-tabs').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) board(b.dataset.m); };
  try {
    const r = await RK.leaderboard(mode), me = RK.rkState().name;
    $('rk-rows').innerHTML = r.rows.length ? `<table class="bk-t"><thead><tr><th>#</th><th>${esc(t('rk.pseudo'))}</th><th>${esc(t('rk.pts'))}</th></tr></thead><tbody>${r.rows.map((x) => `<tr class="${x.name === me ? 'me' : ''}"><td>${x.rank}</td><td>${esc(x.name)}</td><td>${x.points}</td></tr>`).join('')}</tbody></table>` : esc(t('rk.lb.empty'));
  } catch (e) { $('rk-rows').textContent = errMsg(e); }
}

// ---------- armes certifiées ----------
function weaponsPage() {
  const p = forgeStore(), id = RK.rkState().id;
  const row = (tab, w, i) => `<div class="fg-item"><div><b>${esc(w.name)}</b> <span class="fine">⚡${w.cost}</span><br>${tab === 'clash' ? T('f(x)=' + w.src.replace(/\*/g, '\\cdot ')) : esc(w.steps.map((s) => SKILLS[s]?.tex ?? '?').join(' → '))}</div>
    <div class="fg-act">${w.cert && w.certFor === id ? '🔒✅' : `<button class="ghost" data-c="${tab}:${i}">${esc(t('rk.certify'))}</button>`}</div></div>`;
  const body = page(t('rk.weapons'), `<p class="fine left">${esc(t('rk.weapons.sub'))}</p>
    <h3>${esc(t('fg.tab.clash'))}</h3>${p.forge.clash.map((w, i) => row('clash', w, i)).join('') || `<p class="fine">${esc(t('fg.none'))}</p>`}
    <h3>${esc(t('fg.tab.battle'))}</h3>${p.forge.battle.map((w, i) => row('battle', w, i)).join('') || `<p class="fine">${esc(t('fg.none'))}</p>`}
    <div id="rk-msg" class="fine left"></div><div class="row"><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu');
  back();
  body.onclick = async (e) => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    const [tab, i] = b.dataset.c.split(':'), q = forgeStore(), w = q.forge[tab][+i];
    b.disabled = true; $('rk-msg').textContent = '…';
    try {
      const r = await RK.certify(tab === 'chain' || tab === 'battle' ? { kind: 'chain', id: w.id, name: w.name, steps: w.steps, ci: w.ci } : { kind: 'expr', src: w.src, name: w.name });
      if (!r.ok) { $('rk-msg').textContent = t('rk.cert.no') + ' ' + (r.reason ?? ''); b.disabled = false; return; }
      if (r.weapon.cost !== w.cost || (r.weapon.cd !== undefined && Math.abs(r.weapon.cd - w.cd) > 1e-6)) { $('rk-msg').textContent = t('rk.cert.diff'); b.disabled = false; return; }
      w.cert = r.cert; w.certFor = RK.rkState().id; saveProgress(q); weaponsPage();
    } catch (er) { $('rk-msg').textContent = errMsg(er); b.disabled = false; }
  };
}

// ---------- compte ----------
function account() {
  const s = RK.rkState();
  const body = page(t('rk.account'), `<p class="fine left">${esc(t('rk.srv'))} : <b>${esc(s.url)}</b></p>
    <label class="field">${esc(t('rk.pseudo'))}<input id="rk-name" type="text" maxlength="16" value="${esc(s.name ?? '')}"></label>
    <div class="row"><button id="rk-save" class="primary">${esc(t('rk.save'))}</button>${s.fixed ? '' : `<button id="rk-srv" class="ghost">${esc(t('rk.changesrv'))}</button>`}<button id="rk-forget" class="ghost danger">${esc(t('rk.forget'))}</button><button id="rk-back" class="ghost">${esc(t('puz.back'))}</button></div><div id="rk-msg" class="fine left"></div>
    <p class="fine left">${esc(t('rk.privacy'))}</p>`, 'menu');
  back();
  $('rk-save').onclick = async () => { try { await RK.rename($('rk-name').value.trim()); $('rk-msg').textContent = '✓'; } catch (e) { $('rk-msg').textContent = errMsg(e); } };
  if ($('rk-srv')) $('rk-srv').onclick = setup;
  $('rk-forget').onclick = () => { if (confirm(t('rk.forgetq'))) { RK.forget(); home(); } };
  void body;
}
