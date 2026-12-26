// Client du serveur du Robot Chérif : inscription anonyme, graines signées, certification des armes, envoi des parties, classements.
// Rien n'est envoyé hors du mode Classé, et seulement ce qui est listé dans docs/LEGAL.fr.md (identifiant anonyme, pseudo, parties classées).
import { RANKED_URL } from './config.js';

const KEY = 'omnimath.rk';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* stockage indisponible */ } };

export const rkState = () => { const s = load(); return { url: RANKED_URL || s.url || '', id: s.id ?? null, key: s.key ?? null, name: s.name ?? null, fixed: !!RANKED_URL }; };
// Seules les adresses https:// sont acceptées (http:// uniquement pour des essais sur la machine locale)
export const isSecureUrl = (u) => /^https:\/\/[^\s/]+/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u);
export const setServer = (url) => { const s = load(); const u = String(url || '').trim().replace(/\/+$/, ''); if (u !== (s.url ?? '')) { save({ url: u }); } else save({ ...s, url: u }); };
export const forget = () => { const s = load(); save({ url: s.url }); };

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
    if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; throw e; }
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('TIMEOUT');
    if (e instanceof TypeError) throw new Error('OFFLINE');
    throw e;
  } finally { clearTimeout(to); }
}

export const health = () => call('GET', '/api/health', { auth: false, timeout: 8000 });
export async function ensurePlayer(name) {
  let st = rkState();
  if (st.id) return st;
  const r = await call('POST', '/api/register', { auth: false });
  save({ url: st.url, id: r.id, key: r.key, name: r.name });
  if (name) await rename(name);
  return rkState();
}
export async function rename(name) {
  const r = await call('POST', '/api/profile', { body: { name } });
  const s = load(); save({ ...s, name: r.name }); return r.name;
}
export const me = () => call('GET', '/api/me');
export const issueSeed = (mode, params) => call('GET', `/api/seed?mode=${mode}&${new URLSearchParams(params)}`);
export const submit = (token, rec) => call('POST', '/api/submit', { body: { token, rec }, timeout: 40000 });
export const leaderboard = (mode, bucket) => call('GET', `/api/leaderboard?mode=${mode}${bucket ? '&bucket=' + bucket : ''}`, { auth: false });
export const certify = (weapon) => call('POST', '/api/certify', { body: { weapon } });
