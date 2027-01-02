// Client du serveur de l'Arène : comptes (pseudo + code secret + e-mail de récupération), graines signées, certification des armes, parties classées, classements.
// Ce qui est envoyé au serveur est listé dans docs/LEGAL.fr.md. La session (identifiant + clé) reste sur l'appareil : le jeu fonctionne ensuite hors ligne.
import { RANKED_URL } from './config.js';
import { getProfile } from './store.js';

const KEY = 'omnimath.rk';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* stockage indisponible */ } };

export const rkState = () => { const s = load(); return { url: RANKED_URL || s.url || '', id: s.id ?? null, key: s.key ?? null, name: s.name ?? null, guest: !!s.guest, fixed: !!RANKED_URL }; };
// Seules les adresses https:// sont acceptées : aucune requête http
export const isSecureUrl = (u) => /^https:\/\/[^\s/]+/i.test(u);
export const setServer = (url) => { const s = load(); const u = String(url || '').trim().replace(/\/+$/, ''); if (u !== (s.url ?? '')) { save({ url: u }); } else save({ ...s, url: u }); };
export const CONSENT = '2026-12';   // version des conditions acceptées (doit correspondre au serveur)
const clearSession = () => { const s = load(); save({ url: s.url, consent: s.consent, welcomed: s.welcomed }); };
// Conditions acceptées sur cet appareil (une fois) et écran d'accueil déjà vu : le jeu se lance ensuite sans compte
export const consented = () => load().consent === CONSENT;
export const welcomed = () => !!load().welcomed;
export const markWelcomed = (accepted) => save({ ...load(), welcomed: true, ...(accepted ? { consent: CONSENT } : {}) });
export const loggedIn = () => !!rkState().id;

async function call(method, path, { body, auth = true, timeout = 15000 } = {}) {
  const st = rkState();
  if (!st.url) throw new Error('NO_SERVER');
  if (!isSecureUrl(st.url)) throw new Error('INSECURE');
  const h = { 'content-type': 'application/json' };
  if (auth && !st.id && consented() && path !== '/api/guest') { try { await ensureSession(); } catch { /* hors ligne : l'appel échouera ci-dessous */ } }
  const st2 = rkState();
  if (auth && st2.id) { h['x-player'] = st2.id; h['x-key'] = st2.key; }
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(st.url + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    let j = {}; try { j = await r.json(); } catch { /* corps vide */ }
    if (!r.ok) {
      const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; e.data = j;
      if (r.status === 401 && auth && st2.id) { clearSession(); if (!st2.guest) document.dispatchEvent(new Event('omnimath:auth')); }   // un vrai compte expiré : retour à la connexion ; un invité est simplement recréé au besoin   // session expirée ou supprimée : retour à la connexion
      throw e;
    }
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('TIMEOUT');
    if (e instanceof TypeError) throw new Error('OFFLINE');
    throw e;
  } finally { clearTimeout(to); }
}

export const quickStart = (from) => call('POST', '/api/quick/start', { body: from ? { from } : {}, timeout: 9000 });
export const quickAnswer = (id, choice, ms, bet) => call('POST', '/api/quick/answer', { body: { id, choice, ms, bet } });
export const season = () => call('GET', '/api/season', { timeout: 9000 });
export const seasonClaim = (month, tier) => call('POST', '/api/season/claim', { body: { month, tier } });
export const buy = (item) => call('POST', '/api/shop/buy', { body: { item } });
export const missions = () => call('GET', '/api/quick/missions', { timeout: 9000 });
export const claim = (key) => call('POST', '/api/quick/claim', { body: { key } });
export const quickShare = (id) => call('POST', '/api/quick/share', { body: { id }, timeout: 6000 });
export const health = () => call('GET', '/api/health', { auth: false, timeout: 8000 });
const startSession = (r) => { save({ ...load(), id: r.id, key: r.key, name: r.name, guest: !!r.guest, welcomed: true, consent: CONSENT, lookSent: null }); try { document.dispatchEvent(new Event('omnimath:signed')); } catch { /* hors navigateur */ } return rkState(); };
// Invité (v2.3) : une session serveur sans pseudo choisi ni code ni e-mail ; on peut jouer en ligne tout de suite et créer un compte plus tard (upgrade)
let guestJob = null;
export const guestStart = () => (guestJob ??= call('POST', '/api/guest', { auth: false, body: { consent: CONSENT }, timeout: 9000 }).then(startSession).finally(() => { guestJob = null; }));
export const ensureSession = async () => { if (loggedIn()) return rkState(); if (!consented()) throw new Error('NO_CONSENT'); return guestStart(); };
export async function upgrade({ pseudo, code, email }) { const r = await call('POST', '/api/upgrade', { body: { pseudo, code, email, consent: CONSENT } }); save({ ...load(), name: r.name, guest: false }); return rkState(); }
export const signup = async ({ pseudo, code, email }) => startSession(await call('POST', '/api/signup', { auth: false, body: { pseudo, code, email, consent: CONSENT } }));
export const login = async (pseudo, code) => startSession(await call('POST', '/api/login', { auth: false, body: { pseudo, code } }));
export async function logout() { try { await call('POST', '/api/logout', { timeout: 6000 }); } catch { /* hors ligne : on oublie quand même la session locale */ } clearSession(); }
export const recoverRequest = (pseudo, email) => call('POST', '/api/recover/request', { auth: false, body: { pseudo, email } });
export const recoverConfirm = async (pseudo, token, code) => startSession(await call('POST', '/api/recover/confirm', { auth: false, body: { pseudo, token, code } }));
export const changeCode = (old, neu) => call('POST', '/api/code', { body: { old, new: neu } });
export const changeEmail = (code, email) => call('POST', '/api/email', { body: { code, email } });
export async function deleteAccount(code) { await call('POST', '/api/account/delete', { body: { code } }); clearSession(); }
// Règles côté appareil (le serveur revérifie tout) : 6 à 10 chiffres, pas de suite évidente
export const codeProblem = (c) => (!/^\d{6,10}$/.test(c) ? 'code.fmt' : /^(\d)\1+$/.test(c) || ['123456', '654321', '121212', '112233', '123123', '1234567', '12345678', '123456789', '1234567890', '0123456789', '9876543210'].includes(c) ? 'code.weak' : null);
export const me = () => call('GET', '/api/me');
export const issueSeed = (mode, params) => call('GET', `/api/seed?mode=${mode}&${new URLSearchParams(params)}`);
export const submit = (token, rec) => call('POST', '/api/submit', { body: { token, rec }, timeout: 40000 });
export const leaderboard = (mode, bucket) => call('GET', `/api/leaderboard?mode=${mode}${bucket ? '&bucket=' + bucket : ''}`, { auth: false });
export const certify = (weapon) => call('POST', '/api/certify', { body: { weapon } });
// Statistiques publiques et guildes (v1.9) : tout passe par le serveur, réservé aux joueurs connectés
export const player = (pseudo) => call('GET', '/api/player' + (pseudo ? '?pseudo=' + encodeURIComponent(pseudo) : ''));
export const say = (o) => call('POST', '/api/say', { body: o });
export const block = (uid, on = true) => call('POST', '/api/block', { body: { uid, on } });
export const profile = () => call('GET', '/api/profile');
export const guilds = (q) => call('GET', '/api/guilds' + (q ? '?q=' + encodeURIComponent(q) : ''));
export const guild = (id) => call('GET', '/api/guild?id=' + encodeURIComponent(id));
export const guildCreate = (name, tag, motto) => call('POST', '/api/guild/create', { body: { name, tag, motto } });
export const guildJoin = (id) => call('POST', '/api/guild/join', { body: { id } });
export const guildLeave = () => call('POST', '/api/guild/leave', { body: {} });
export const guildKick = (pseudo) => call('POST', '/api/guild/kick', { body: { pseudo } });

// Avatar synchronisé (v2.0) : seulement la couleur et la tenue (jamais le nom réel ni rien de privé). Envoyé quand il change, une fois la session ouverte.
const lookNow = () => { const p = getProfile(); return { color: p.color, outfit: p.outfit }; };
export const sendLook = (look) => call('POST', '/api/look', { body: look });
let lookTimer = 0;
export function syncLook(force = false) {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(async () => {
    if (!loggedIn()) return;
    const l = lookNow(), h = JSON.stringify(l), s = load();
    if (!force && s.lookSent === h) return;
    try { await sendLook(l); save({ ...load(), lookSent: h }); } catch { /* hors ligne : on réessaie au prochain changement ou à la prochaine connexion */ }
  }, force ? 50 : 1500);
}
try { document.addEventListener('omnimath:look', () => syncLook()); document.addEventListener('omnimath:signed', () => syncLook(true)); } catch { /* hors navigateur */ }

// Salles en ligne (v2.0)
export const roomCreate = (o) => call('POST', '/api/room/create', { body: o });
export const roomJoin = (o) => call('POST', '/api/room/join', { body: o });
export const roomSeat = (id, slot) => call('POST', '/api/room/seat', { body: { id, slot } });
export const roomMine = () => call('GET', '/api/room/mine');
export const roomLeave = () => call('POST', '/api/room/leave', { body: {}, timeout: 6000 });
export const roomStart = (id) => call('POST', '/api/room/start', { body: { id } });
export const roomList = (kind, size) => call('GET', `/api/rooms?kind=${kind}&size=${size}`);
export const roomGet = (id, since = 0) => call('GET', `/api/room?id=${id}&since=${since}`, { timeout: 9000 });
export const roomMove = (id, evs, since) => call('POST', '/api/room/move', { body: { id, evs, since }, timeout: 12000 });
export const matchJoin = (o) => call('POST', '/api/match/join', { body: o });
export const matchLeave = () => call('POST', '/api/match/leave', { body: {}, timeout: 6000 });
export const matchPoll = () => call('GET', '/api/match', { timeout: 9000 });
export const roomBot = (id, o) => call('POST', '/api/room/bot', { body: { id, ...o } });
export const roomPublic = (id, on) => call('POST', '/api/room/public', { body: { id, public: !!on } });
export const roomSeed = (id) => call('POST', '/api/room/seed', { body: { id } });

// Identité, amis et invitations (v2.1)
export const social = () => call('GET', '/api/social', { timeout: 9000 });
export const findPlayers = (q) => call('GET', '/api/find?q=' + encodeURIComponent(q));
export const invite = (kind, uid) => call('POST', '/api/invite', { body: { kind, uid } });
export const inviteAnswer = (id, accept) => call('POST', '/api/invite/answer', { body: { id, accept } });
export const friendRemove = (uid) => call('POST', '/api/friend/remove', { body: { uid } });
