// Client du serveur de l'Arène : comptes (pseudo + code secret + e-mail de récupération), graines signées, certification des armes, parties classées, classements.
// Ce qui est envoyé au serveur est listé dans docs/LEGAL.fr.md. La session (identifiant + clé) reste sur l'appareil : le jeu fonctionne ensuite hors ligne.
import { RANKED_URL } from './config.js';

const KEY = 'omnimath.rk';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* stockage indisponible */ } };

export const rkState = () => { const s = load(); return { url: RANKED_URL || s.url || '', id: s.id ?? null, key: s.key ?? null, name: s.name ?? null, fixed: !!RANKED_URL }; };
// Seules les adresses https:// sont acceptées (http:// uniquement pour des essais sur la machine locale)
export const isSecureUrl = (u) => /^https:\/\/[^\s/]+/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u);
export const setServer = (url) => { const s = load(); const u = String(url || '').trim().replace(/\/+$/, ''); if (u !== (s.url ?? '')) { save({ url: u }); } else save({ ...s, url: u }); };
export const CONSENT = '2026-12';   // version des conditions acceptées (doit correspondre au serveur)
const clearSession = () => { const s = load(); save({ url: s.url }); };
export const loggedIn = () => !!rkState().id;

async function call(method, path, { body, auth = true, timeout = 15000 } = {}) {
  const st = rkState();
  if (!st.url) throw new Error('NO_SERVER');
  if (!isSecureUrl(st.url)) throw new Error('INSECURE');
  const h = { 'content-type': 'application/json' };
  if (auth && st.id) { h['x-player'] = st.id; h['x-key'] = st.key; }
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(st.url + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    let j = {}; try { j = await r.json(); } catch { /* corps vide */ }
    if (!r.ok) {
      const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status;
      if (r.status === 401 && auth && st.id) { clearSession(); document.dispatchEvent(new Event('omnimath:auth')); }   // session expirée ou supprimée : retour à la connexion
      throw e;
    }
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('TIMEOUT');
    if (e instanceof TypeError) throw new Error('OFFLINE');
    throw e;
  } finally { clearTimeout(to); }
}

export const health = () => call('GET', '/api/health', { auth: false, timeout: 8000 });
const startSession = (r) => { save({ ...load(), id: r.id, key: r.key, name: r.name }); return rkState(); };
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
export const guilds = (q) => call('GET', '/api/guilds' + (q ? '?q=' + encodeURIComponent(q) : ''));
export const guild = (id) => call('GET', '/api/guild?id=' + encodeURIComponent(id));
export const guildCreate = (name, tag, motto) => call('POST', '/api/guild/create', { body: { name, tag, motto } });
export const guildJoin = (id) => call('POST', '/api/guild/join', { body: { id } });
export const guildLeave = () => call('POST', '/api/guild/leave', { body: {} });
export const guildKick = (pseudo) => call('POST', '/api/guild/kick', { body: { pseudo } });
