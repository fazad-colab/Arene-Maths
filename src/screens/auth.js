// Comptes : connexion obligatoire (pseudo + code secret), création de compte, code oublié, gestion du compte.
// La session reste sur l'appareil : après la première connexion, le jeu fonctionne hors ligne.
import { t } from '../i18n.js';
import { $, esc, show, page, dialog } from '../util.js';
import * as RK from '../ranked.js';
import { openLegal } from './legal.js';

const errText = (e) => ({ INSECURE: t('rk.badurl'), NO_SERVER: t('rk.err.nosrv'), OFFLINE: t('rk.err.offline'), TIMEOUT: t('rk.err.timeout') }[e.message] ?? e.message);
const codeErr = (c) => { const k = RK.codeProblem(c); return k ? t('au.' + k) : null; };
const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/;
const val = (id) => $(id).value.trim();
const msg = (s) => { const m = $('au-msg'); if (m) m.textContent = s; };
const pw = (id, label) => `<label class="field">${esc(label)}<input id="${id}" type="password" inputmode="numeric" autocomplete="off" maxlength="10" pattern="[0-9]*"></label>`;
const txt = (id, label, extra = '') => `<label class="field">${esc(label)}<input id="${id}" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" ${extra}></label>`;
const mail = (id, label) => `<label class="field">${esc(label)}<input id="${id}" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="254"></label>`;
const eye = (ids) => `<label class="fine au-eye"><input type="checkbox" data-eye="${ids}"> ${esc(t('au.show'))}</label>`;
const wireEye = (root) => root.querySelectorAll('[data-eye]').forEach((c) => { c.onchange = () => c.dataset.eye.split(',').forEach((id) => { $(id).type = c.checked ? 'text' : 'password'; }); });

let done = null;   // action à lancer une fois connecté
export function gate(onReady) {
  if (onReady) done = onReady;
  view('login');
}
const finish = () => { show('menu'); if (done) { const f = done; done = null; f(); } };

// Écran d'accueil (v2.3) : le compte n'est PAS obligatoire. On joue tout de suite en invité (en ligne ou hors ligne), et on pourra créer un compte plus tard.
export function welcome(onReady) {
  if (onReady) done = onReady;
  show('auth');
  $('auth').innerHTML = `<div class="au-card au-wel"><div class="brand"><div class="logo">∑∫</div><h1>${esc(t('app.title'))}</h1><p class="sub">${esc(t('au.w.sub'))}</p></div>
    <button id="au-guest" class="primary au-big">▶ ${esc(t('au.w.guest'))}<small>${esc(t('au.w.guest.hint'))}</small></button>
    <div class="au-two"><button id="au-wl" class="au-big">🔑 ${esc(t('au.w.login'))}</button><button id="au-ws" class="au-big">✨ ${esc(t('au.w.signup'))}</button></div>
    <label class="fine au-consent"><input id="au-ok" type="checkbox" ${RK.consented() ? 'checked' : ''}> ${esc(t('au.consent'))}</label>
    <div class="row"><button id="au-legal" class="ghost">${esc(t('au.legal'))}</button></div>
    <div id="au-msg" class="fine left au-msg" role="alert"></div></div>`;
  $('au-legal').onclick = () => { openLegal(); $('page-back').onclick = () => welcome(); };
  $('au-guest').onclick = async () => {
    if (!$('au-ok').checked) return msg(t('au.err.consent'));
    RK.markWelcomed(true); msg('…'); $('au-guest').disabled = true;
    const job = RK.guestStart().catch(() => {});   // hors ligne : on joue quand même, l'invité sera créé plus tard
    if (!done) await job;   // Duel éclair (hors ligne) : aucune attente du serveur
    finish();
  };
  $('au-wl').onclick = () => { if (!$('au-ok').checked) return msg(t('au.err.consent')); view('login'); };
  $('au-ws').onclick = () => { if (!$('au-ok').checked) return msg(t('au.err.consent')); view('signup'); };
}
// Une fonction qui a besoin du serveur : sans compte, l'invité est créé tout seul (si les conditions sont déjà acceptées), sinon on montre l'accueil
export function need(onReady) { if (RK.loggedIn() || RK.consented()) return onReady?.(); welcome(onReady); }

function shell(inner, tab) {
  show('auth');
  const tabs = tab ? `<div class="seg" id="au-tabs"><button data-v="login" class="${tab === 'login' ? 'sel' : ''}">${esc(t('au.tab.login'))}</button><button data-v="signup" class="${tab === 'signup' ? 'sel' : ''}">${esc(t('au.tab.signup'))}</button></div>` : '';
  $('auth').innerHTML = `<div class="au-card"><div class="brand"><div class="logo">∑∫</div><h1>${esc(t('app.title'))}</h1><p class="sub">${esc(t('au.sub'))}</p></div>${tabs}${inner}${tab ? `<div class="row"><button id="au-nog" class="ghost">← ${esc(t('au.w.back'))}</button></div>` : ''}<div id="au-msg" class="fine left au-msg" role="alert"></div></div>`;
  if (tab) $('au-nog').onclick = () => welcome();
  if (tab) $('au-tabs').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) view(b.dataset.v); };
  wireEye($('auth'));
}

function view(v) {
  if (v === 'signup') return signup();
  if (v === 'recover') return recover();
  login();
}

function login() {
  shell(`${txt('au-p', t('au.pseudo'), 'maxlength="16"')}${pw('au-c', t('au.code'))}${eye('au-c')}
    <div class="row"><button id="au-go" class="primary">${esc(t('au.login.go'))}</button><button id="au-forgot" class="ghost">${esc(t('au.forgot'))}</button></div>`, 'login');
  const go = async () => {
    const p = val('au-p'), c = val('au-c');
    if (p.length < 3 || !/^\d{6,10}$/.test(c)) return msg(t('au.err.pseudo') + ' / ' + t('au.code.fmt'));
    msg('…'); $('au-go').disabled = true;
    try { await RK.login(p, c); finish(); } catch (e) { msg(errText(e)); $('au-go').disabled = false; }
  };
  $('au-go').onclick = go; $('au-c').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  $('au-forgot').onclick = () => view('recover');
}

function signup() {
  shell(`${txt('au-p', t('au.pseudo'), 'maxlength="16"')}${pw('au-c', t('au.code'))}${pw('au-c2', t('au.code2'))}${eye('au-c,au-c2')}
    ${mail('au-e', t('au.email'))}${mail('au-e2', t('au.email2'))}
    <label class="fine au-consent"><input id="au-ok" type="checkbox"> ${esc(t('au.consent'))}</label>
    <div class="row"><button id="au-go" class="primary">${esc(t('au.signup.go'))}</button><button id="au-legal" class="ghost">${esc(t('au.legal'))}</button></div>`, 'signup');
  $('au-legal').onclick = () => { openLegal(); $('page-back').onclick = () => signup(); };
  $('au-go').onclick = async () => {
    const p = val('au-p'), c = val('au-c'), e = val('au-e').toLowerCase();
    if (p.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return msg(t('au.err.pseudo'));
    const ce = codeErr(c); if (ce) return msg(ce);
    if (c !== val('au-c2')) return msg(t('au.err.code2'));
    if (!EMAIL.test(e)) return msg(t('au.err.email'));
    if (e !== val('au-e2').toLowerCase()) return msg(t('au.err.email2'));
    if (!$('au-ok').checked) return msg(t('au.err.consent'));
    msg('…'); $('au-go').disabled = true;
    try { await RK.signup({ pseudo: p, code: c, email: e }); finish(); dialog(`<h3>${esc(t('au.welcome.t'))}</h3><p>${esc(t('au.welcome'))}</p>`); $('dlg-close').textContent = t('au.ok'); }
    catch (er) { msg(errText(er)); $('au-go').disabled = false; }
  };
}

function recover(step = 1) {
  const s1 = `<p class="fine left">${esc(t('au.rec.sub'))}</p>${txt('au-p', t('au.pseudo'), 'maxlength="16"')}${mail('au-e', t('au.email'))}
    <div class="row"><button id="au-send" class="primary">${esc(t('au.rec.send'))}</button><button id="au-have" class="ghost">${esc(t('au.rec.have'))}</button><button id="au-back" class="ghost">${esc(t('au.back'))}</button></div>`;
  const s2 = `${txt('au-p', t('au.pseudo'), 'maxlength="16"')}${txt('au-t', t('au.rec.token'), 'inputmode="numeric" maxlength="8"')}${pw('au-c', t('au.rec.newcode'))}${pw('au-c2', t('au.code2'))}${eye('au-c,au-c2')}
    <div class="row"><button id="au-go" class="primary">${esc(t('au.rec.go'))}</button><button id="au-back" class="ghost">${esc(t('au.back'))}</button></div>`;
  shell(`<h2>${esc(t('au.rec.title'))}</h2>${step === 1 ? s1 : s2}`, null);
  $('au-back').onclick = () => view('login');
  if (step === 1) {
    $('au-have').onclick = () => recover(2);
    $('au-send').onclick = async () => {
      const p = val('au-p'), e = val('au-e').toLowerCase();
      if (p.length < 3 || !EMAIL.test(e)) return msg(t('au.err.email'));
      msg('…'); $('au-send').disabled = true;
      try { await RK.recoverRequest(p, e); recover(2); msg(t('au.rec.sent')); $('au-p').value = p; }
      catch (er) { msg(errText(er)); $('au-send').disabled = false; }
    };
  } else {
    $('au-go').onclick = async () => {
      const c = val('au-c'), ce = codeErr(c);
      if (ce) return msg(ce);
      if (c !== val('au-c2')) return msg(t('au.err.code2'));
      msg('…'); $('au-go').disabled = true;
      try { await RK.recoverConfirm(val('au-p'), val('au-t'), c); finish(); } catch (er) { msg(errText(er)); $('au-go').disabled = false; }
    };
  }
}

// ---------- Mon compte ----------
function guestAccount() {
  const s = RK.rkState();
  const body = page(t('au.acc.title'), `<div class="goal">👤 <b>${esc(s.name ?? '?')}</b> · ${esc(t('au.g.is'))}</div><p class="fine left">${esc(t('au.g.why'))}</p>
    <h3>${esc(t('au.g.up'))}</h3>${txt('au-p', t('au.pseudo'), 'maxlength="16"')}${pw('au-c', t('au.code'))}${pw('au-c2', t('au.code2'))}${eye('au-c,au-c2')}${mail('au-e', t('au.email'))}
    <label class="fine au-consent"><input id="au-ok" type="checkbox" checked> ${esc(t('au.consent'))}</label>
    <div class="row"><button id="au-go" class="primary">${esc(t('au.g.upgo'))}</button></div>
    <div class="row"><button id="ac-login" class="ghost">${esc(t('au.w.login'))}</button><button id="ac-del" class="ghost danger">${esc(t('au.g.del'))}</button></div>
    <div id="au-msg" class="fine left au-msg" role="alert"></div><p class="fine left">${esc(t('rk.privacy'))}</p>`, 'menu');
  wireEye(body);
  $('au-go').onclick = async () => {
    const p = val('au-p'), c = val('au-c'), e = val('au-e').toLowerCase();
    if (p.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return msg(t('au.err.pseudo'));
    const ce = codeErr(c); if (ce) return msg(ce);
    if (c !== val('au-c2')) return msg(t('au.err.code2'));
    if (!EMAIL.test(e)) return msg(t('au.err.email'));
    if (!$('au-ok').checked) return msg(t('au.err.consent'));
    msg('…'); $('au-go').disabled = true;
    try { await RK.upgrade({ pseudo: p, code: c, email: e }); document.dispatchEvent(new Event('omnimath:signed')); openAccount(); }
    catch (er) { msg(errText(er)); $('au-go').disabled = false; }
  };
  $('ac-login').onclick = () => { if (confirm(t('au.g.loginq'))) view('login'); };
  $('ac-del').onclick = async () => { if (!confirm(t('au.g.delq'))) return; try { await RK.deleteAccount(''); } catch (er) { return msg(errText(er)); } welcome(); };
}

export async function openAccount() {
  const s = RK.rkState();
  if (s.guest) return guestAccount();
  if (!s.id) return welcome(() => {});
  const body = page(t('au.acc.title'), `<p class="fine left">👤 <b>${esc(s.name ?? '?')}</b></p><p id="ac-mail" class="fine left">…</p>
    <details class="bk-toc"><summary>${esc(t('au.acc.chcode'))}</summary>${pw('ac-old', t('au.acc.old'))}${pw('ac-new', t('au.acc.new'))}${eye('ac-old,ac-new')}<div class="row"><button id="ac-code" class="primary">${esc(t('au.acc.save'))}</button></div></details>
    <details class="bk-toc"><summary>${esc(t('au.acc.chmail'))}</summary>${pw('ac-mc', t('au.acc.old'))}${mail('ac-me', t('au.email'))}<div class="row"><button id="ac-mailgo" class="primary">${esc(t('au.acc.save'))}</button></div></details>
    <div class="row"><button id="ac-out" class="ghost">${esc(t('au.acc.out'))}</button></div>
    <details class="bk-toc"><summary>${esc(t('au.acc.del'))}</summary><p class="fine left">${esc(t('au.acc.delq'))}</p>${pw('ac-dc', t('au.acc.delcode'))}<div class="row"><button id="ac-del" class="ghost danger">${esc(t('au.acc.del'))}</button></div></details>
    <div id="au-msg" class="fine left au-msg" role="alert"></div>
    <p class="fine left">${esc(t('rk.privacy'))}</p>`, 'menu');
  wireEye(body);
  RK.me().then((m) => { $('ac-mail').textContent = t('au.acc.email', { e: m.email || '—' }) + (m.mail ? '' : ' · ' + t('au.acc.mail.off')); }).catch((e) => { $('ac-mail').textContent = errText(e); });
  const run = async (fn, btn) => { msg('…'); $(btn).disabled = true; try { await fn(); msg(t('au.acc.done')); } catch (e) { msg(errText(e)); } $(btn).disabled = false; };
  $('ac-code').onclick = () => { const n = val('ac-new'), ce = codeErr(n); if (ce) return msg(ce); run(async () => { await RK.changeCode(val('ac-old'), n); $('ac-old').value = ''; $('ac-new').value = ''; }, 'ac-code'); };
  $('ac-mailgo').onclick = () => { const e = val('ac-me').toLowerCase(); if (!EMAIL.test(e)) return msg(t('au.err.email')); run(async () => { const r = await RK.changeEmail(val('ac-mc'), e); $('ac-mail').textContent = t('au.acc.email', { e: r.email }); }, 'ac-mailgo'); };
  $('ac-out').onclick = async () => { if (confirm(t('au.acc.outq'))) { await RK.logout(); welcome(); } };
  $('ac-del').onclick = () => { if (confirm(t('au.acc.delq'))) run(async () => { await RK.deleteAccount(val('ac-dc')); welcome(); }, 'ac-del'); };
}
