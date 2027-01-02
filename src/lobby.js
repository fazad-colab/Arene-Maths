// Lobby : un monde de maths animé, ton stick en grand au centre (tape dessus → roue d'emotes),
// tes 2 coéquipiers à côté, un petit robot qui donne des astuces vraies. Aucune dépendance.
import { t, L } from './i18n.js';
import { $, esc } from './util.js';
import { getProfile, settings, saveSettings } from './store.js';
import { drawRig, poseOf, DANCES } from './rig.js';
import { EMOTES } from './wardrobe.js';
import { petOf, drawPet, PET_TIPS } from './pet.js';
import { store as kv } from './store.js';
import { openSeason } from './screens/season.js';
import { sfx } from './fx.js';
import { openWho } from './screens/profile.js';
import { openStats, openGuild } from './screens/social.js';

// ---- Duels de nombres : chaque identité est vraie (et vérifiée par un test numérique) ----
const near = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const pts = (lo, hi, n = 40) => Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
export const DUELS = [
  { a: '√', b: 'x²', out: '√(x²) = |x|', law: { fr: 'Sur ℝ, pas « = x » !', en: 'On ℝ, not “= x”!' }, check: () => pts(-5, 5).every((x) => near(Math.sqrt(x * x), Math.abs(x))) && Math.sqrt((-3) ** 2) !== -3 },
  { a: 'exp', b: 'ln', out: 'e^(ln x) = x', law: { fr: 'Seulement pour x > 0', en: 'Only for x > 0' }, check: () => pts(0.01, 9).every((x) => near(Math.exp(Math.log(x)), x)) && Number.isNaN(Math.log(-1)) },
  { a: 'ln', b: 'exp', out: 'ln(e^x) = x', law: { fr: 'Vrai sur tout ℝ', en: 'True on all of ℝ' }, check: () => pts(-9, 9).every((x) => near(Math.log(Math.exp(x)), x)) },
  { a: 'd/dx', b: '∫', out: 'd/dx ∫₀ˣ t² dt = x²', law: { fr: 'Théorème fondamental', en: 'Fundamental theorem' }, check: () => { const F = (x) => { const n = 400, h = x / n; let s = 0; for (let i = 0; i < n; i++) { const m = (i + 0.5) * h; s += m * m * h; } return s; }; return [0.5, 1, 2, 3].every((x) => Math.abs((F(x + 1e-4) - F(x - 1e-4)) / 2e-4 - x * x) < 1e-3); } },
  { a: 'i', b: 'i', out: 'i² = −1', law: { fr: 'Dans ℂ, pas dans ℝ', en: 'In ℂ, not in ℝ' }, check: () => { const m = (p, q) => ({ r: p.r * q.r - p.i * q.i, i: p.r * q.i + p.i * q.r }); const z = m({ r: 0, i: 1 }, { r: 0, i: 1 }); return z.r === -1 && z.i === 0; } },
  { a: 'sin²', b: 'cos²', out: 'sin²x + cos²x = 1', law: { fr: 'Pour tout x réel', en: 'For every real x' }, check: () => pts(-7, 7).every((x) => near(Math.sin(x) ** 2 + Math.cos(x) ** 2, 1)) },
  { a: 'Σ', b: '½ᵏ', out: 'Σ (½)ᵏ = 2', law: { fr: 'Converge car |q| < 1', en: 'Converges as |q| < 1' }, check: () => { let s = 0; for (let k = 0; k < 60; k++) s += 0.5 ** k; return Math.abs(s - 2) < 1e-12; } },
  { a: 'arcsin', b: 'sin', out: 'arcsin(sin x) = x', law: { fr: 'Seulement sur [−π/2 ; π/2]', en: 'Only on [−π/2, π/2]' }, check: () => pts(-1.5, 1.5).every((x) => near(Math.asin(Math.sin(x)), x)) && Math.abs(Math.asin(Math.sin(3)) - 3) > 0.1 },
];

// astuces (toutes vraies) du petit robot : clés lb.tip.1 … lb.tip.8
export const TIPS = 8;

// ---- Monde : ciel, étoiles, courbes, immeubles à équations, sol trigonométrique ----
const EQS = ['x²+1', 'eˣ', 'ln x', '∫f', 'Σ', 'π', 'sin', '√x', 'f⁻¹', 'lim', 'i²', '∞'];
export function drawWorld(c, W, H, tm, duelState, theme = ['#070b1c', '#16204a', '#2a1f4f']) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, theme[0]); g.addColorStop(0.55, theme[1]); g.addColorStop(1, theme[2]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const gy = H * 0.68;
  for (let i = 0; i < 55; i++) { const x = (i * 97.3) % W, y = ((i * 61.7) % (gy * 0.7)); c.globalAlpha = 0.35 + 0.35 * Math.sin(tm * 1.4 + i); c.fillStyle = '#cfe0ff'; c.fillRect(x, y, 1.6, 1.6); }
  c.globalAlpha = 1;
  // repère cartésien en fond + courbes
  c.strokeStyle = 'rgba(120,160,255,.10)'; c.lineWidth = 1;
  for (let x = (tm * 8) % 48; x < W; x += 48) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, gy); c.stroke(); }
  for (let y = 0; y < gy; y += 48) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  const curve = (f, col, ph) => { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= W; x += 6) { const u = (x / W) * 12 - 6 + ph, y = gy * 0.38 - f(u) * gy * 0.12; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); };
  curve((u) => Math.sin(u), 'rgba(90,176,255,.35)', tm * 0.4);
  curve((u) => Math.cos(1.5 * u) * 0.7, 'rgba(192,132,252,.30)', -tm * 0.3);
  curve((u) => (u * u) / 9 - 0.8, 'rgba(74,222,128,.22)', 0);
  // immeubles
  for (let i = 0, x = -10; x < W; i++) {
    const bw = 46 + ((i * 37) % 40), bh = gy * (0.25 + (((i * 53) % 100) / 100) * 0.3);
    c.fillStyle = `rgba(14,20,48,${0.9})`; c.fillRect(x, gy - bh, bw, bh);
    c.fillStyle = 'rgba(250,204,21,.55)'; c.font = '10px system-ui'; c.textAlign = 'center';
    for (let r = 0; r < Math.floor(bh / 26); r++) for (let k = 0; k < Math.floor(bw / 36); k++) if (((i * 7 + r * 3 + k + Math.floor(tm / 3)) % 5) !== 0) c.fillText(EQS[(i + r * 2 + k) % EQS.length], x + 18 + k * 34, gy - bh + 18 + r * 26);
    x += bw + 6;
  }
  // sol : cercle trigonométrique qui tourne
  c.fillStyle = '#0d1230'; c.fillRect(0, gy, W, H - gy);
  c.strokeStyle = 'rgba(90,176,255,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke();
  const cx = W / 2, R = Math.min(W, H) * 0.2, cy = gy + (H - gy) * 0.5;
  c.save(); c.translate(cx, cy); c.scale(1, 0.28);
  c.strokeStyle = 'rgba(192,132,252,.55)'; c.beginPath(); c.arc(0, 0, R, 0, 6.283); c.stroke();
  c.beginPath(); c.moveTo(-R * 1.2, 0); c.lineTo(R * 1.2, 0); c.moveTo(0, -R * 1.2); c.lineTo(0, R * 1.2); c.stroke();
  const a = tm * 0.8; c.strokeStyle = '#fbbf24'; c.beginPath(); c.moveTo(0, 0); c.lineTo(R * Math.cos(a), -R * Math.sin(a)); c.stroke();
  c.restore();
  // duels de nombres
  for (const d of duelState) drawDuel(c, d, W, gy, tm);
}

function drawDuel(c, d, W, gy, tm) {
  const k = ((tm - d.t0) / 9) % 1, side = d.side, cx = W * (side < 0 ? 0.17 : 0.83), y = gy * 0.62 + Math.sin(tm * 2 + d.t0) * 5;
  const du = DUELS[d.i % DUELS.length];
  const sep = k < 0.35 ? (1 - k / 0.35) * W * 0.09 + 20 : 20;
  const clash = k > 0.33 && k < 0.5;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const tok = (x, s, col) => { c.fillStyle = col + '33'; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 24, 0, 6.283); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = `bold ${s.length > 3 ? 12 : 17}px system-ui`; c.fillText(s, x, y); };
  const sh = clash ? (Math.random() - 0.5) * 5 : 0;
  c.save(); c.translate(sh, 0); tok(cx - sep, du.a, '#5ab0ff'); tok(cx + sep, du.b, '#f472b6'); c.restore();
  if (clash) { c.globalAlpha = 0.6; c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, y, 18 + (k - 0.33) * 140, 0, 6.283); c.fill(); c.globalAlpha = 1; }
  if (k >= 0.45) {
    const al = k < 0.55 ? (k - 0.45) / 0.1 : k > 0.92 ? (1 - k) / 0.08 : 1;
    c.globalAlpha = Math.max(0, al); c.fillStyle = '#fde68a'; c.font = 'bold 14px system-ui'; c.fillText(du.out, cx, y - 42);
    c.fillStyle = '#a5b4d8'; c.font = '12px system-ui'; c.fillText(L(du.law), cx, y + 42); c.globalAlpha = 1;
  }
}

// ---- Acteurs : moi au centre (grand), coéquipiers de chaque côté (plus petits) ----
export function newActor() { return { next: 4 + Math.random() * 6, mv: null, em: null }; }
export function actorPose(a, tm) {
  if (a.em && tm > a.em.until) a.em = null;
  if (!a.em && a.mv && tm > a.mv.until) a.mv = null;
  if (!a.em && !a.mv && tm > a.next) { // mouvement volontaire à intervalle régulier
    const r = Math.random(), kind = r < 0.2 ? 'think' : r < 0.35 ? 'walk' : 'dance';
    a.mv = { kind, style: DANCES[(Math.random() * DANCES.length) | 0], until: tm + 3 + Math.random() * 2 };
    a.next = a.mv.until + 8 + Math.random() * 6;
  }
  const m = a.em ?? a.mv, b = tm * 2;
  if (!m) return poseOf('idle', { t: tm });
  if (m.kind === 'dance') return poseOf('dance', { ph: b % 1, b: Math.floor(b), style: m.style });
  if (m.kind === 'walk') return poseOf('walk', { ph: (tm * 1.4) % 1 });
  return poseOf(m.kind, { t: tm, k: (tm * 1.5) % 1, ph: b % 1, b: Math.floor(b) });
}

let raf = 0, started = false;
export function initLobby() {
  if (started) return; started = true;
  const world = $('lb-world'), hero = $('lb-hero'), wc = world.getContext('2d'), hc = hero.getContext('2d');
  const actors = [newActor(), newActor(), newActor()];
  const duels = [{ i: 0, side: -1, t0: 0 }, { i: 3, side: 1, t0: 4.5 }];
  let lastDuel = [0, 4.5], W = 0, H = 0, dpr = 1, last = 0, wheelOpen = false, geom = null;
  const resize = () => { dpr = Math.min(2, window.devicePixelRatio || 1); const r = $('menu').getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); for (const cv of [world, hero]) { cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; } };
  window.addEventListener('resize', () => { if (!$('menu').classList.contains('hidden')) resize(); });

  const frame = (now) => {
    if ($('menu').classList.contains('hidden')) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    const low = settings().perf === 'low';
    if (now - last < (low ? 60 : 30)) return; last = now;
    const tm = now / 1000;
    wc.setTransform(dpr, 0, 0, dpr, 0, 0); hc.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let k = 0; k < 2; k++) if (tm - lastDuel[k] > 9) { lastDuel[k] = tm; duels[k] = { i: (duels[k].i + 2 + k) % DUELS.length, side: duels[k].side, t0: tm }; }
    drawWorld(wc, W, H, tm, duels);
    hc.clearRect(0, 0, W, H);
    const p = getProfile(), gy = H * 0.68, big = Math.min(H * 0.5, W * 0.34), small = big * 0.62;
    const mates = [{ i: 1, x: W * 0.5 - big * 0.8, a: p.alliesLook[0], nm: p.allies[0] }, { i: 2, x: W * 0.5 + big * 0.8, a: p.alliesLook[1], nm: p.allies[1] }];
    geom = { cx: W / 2, y: H * 0.72, big, small, mates };
    const shadow = (x, y, r) => { hc.fillStyle = 'rgba(0,0,0,.4)'; hc.beginPath(); hc.ellipse(x, y, r, r * 0.22, 0, 0, 6.283); hc.fill(); };
    for (const m of mates) {
      shadow(m.x, geom.y, small * 0.28);
      drawRig(hc, m.x, geom.y, small, m.a.color, actorPose(actors[m.i], tm), { outfit: m.a.outfit, quality: 0, face: m.i === 1 ? 1 : -1 });
      hc.fillStyle = '#cfe0ff'; hc.font = '12px system-ui'; hc.textAlign = 'center'; hc.fillText(m.nm || t('prof.ally', { n: m.i }), m.x, geom.y + 16);
    }
    shadow(W / 2, geom.y, big * 0.3);
    drawRig(hc, W / 2, geom.y, big, p.color, actorPose(actors[0], tm), { outfit: p.outfit, quality: 1, glow: 0.12 });
    hc.fillStyle = '#fff'; hc.font = 'bold 14px system-ui'; hc.textAlign = 'center'; hc.fillText(p.name || t('prof.name.ph'), W / 2, geom.y + 18);
    const pet = petOf(settings().pet, kv.get('omnimath.owned', []));
    drawPet(hc, pet.id, W / 2 + big * 0.36, geom.y - big * 0.72, big * 0.13, tm);
    const em = actors[0].em; if (em) { hc.font = `${Math.round(big * 0.2)}px system-ui`; hc.fillText(em.ico, W / 2 + big * 0.28, geom.y - big * 1.02 + Math.sin(tm * 6) * 4); }
    if (wheelOpen) positionWheel();
  };

  // ---- roue d'emotes ----
  const wheel = $('lb-wheel');
  wheel.innerHTML = EMOTES.map((e, i) => `<button data-e="${i}" aria-label="${e.id}">${e.ico}</button>`).join('');
  function positionWheel() {
    if (!geom) return; const R = Math.min(W, H) * 0.3, cx = W / 2, cy = geom.y - geom.big * 0.5;
    wheel.querySelectorAll('button').forEach((b, i) => { const a = (i / EMOTES.length) * 6.283 - 1.5708; b.style.left = cx + R * Math.cos(a) + 'px'; b.style.top = cy + R * Math.sin(a) * 0.85 + 'px'; });
  }
  const closeWheel = () => { wheelOpen = false; wheel.classList.add('hidden'); };
  wheel.onclick = (e) => {
    const b = e.target.closest('[data-e]');
    if (b) { const em = EMOTES[Number(b.dataset.e)], tm = performance.now() / 1000; actors[0].em = { kind: em.kind, style: em.style, ico: em.ico, until: tm + 5 }; actors[0].next = tm + 14; sfx('click'); }
    closeWheel();
  };
  hero.addEventListener('pointerdown', (e) => {
    if (!geom) return; const r = hero.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = (cx, h) => Math.abs(x - cx) < h * 0.3 && y > geom.y - h * 1.1 && y < geom.y + 24;
    if (hit(geom.cx, geom.big)) { sfx('click'); wheelOpen = !wheelOpen; wheel.classList.toggle('hidden', !wheelOpen); positionWheel(); return; }
    for (const m of geom.mates) if (hit(m.x, geom.small)) { closeWheel(); openWho(m.i); return; }
    closeWheel();
  });

  // ---- robot compagnon ----
  let tip = 0;
  const say = () => {
    const pet = petOf(settings().pet, kv.get('omnimath.owned', []));
    $('lb-bubble').querySelector('.lb-bot-ico')?.replaceChildren(pet.ico);
    $('lb-tip').textContent = pet.price ? t(`sn.tip.${pet.id}.${1 + (tip++ % PET_TIPS)}`) : t('lb.tip.' + (1 + (tip++ % TIPS)));
  };
  document.addEventListener('omnimath:pet', () => { tip = 0; say(); });
  $('lb-bubble').onclick = say; say(); setInterval(() => { if (!$('menu').classList.contains('hidden')) say(); }, 14000);

  // ---- groupes de boutons (les boutons d'origine sont déplacés dans la feuille, leurs actions restent) ----
  const GROUPS = { learn: ['m-tuto', 'm-camp', 'm-puz', 'm-daily', 'm-counter'], know: ['m-book', 'm-codex', 'm-sheet', 'm-hist', 'm-help'], more: ['m-battle', 'm-free', 'm-ranked', 'm-prof'] };
  const store = document.querySelector('.lb-store'), box = $('lb-sh-b');
  const closeSheet = () => { [...box.children].forEach((b) => store.appendChild(b)); $('lb-sheet').classList.add('hidden'); };
  document.querySelectorAll('.lb-rail [data-g]').forEach((b) => { b.onclick = () => { sfx('click'); closeWheel(); $('lb-sh-t').textContent = b.querySelector('small').textContent; GROUPS[b.dataset.g].forEach((id) => box.appendChild($(id))); $('lb-sheet').classList.remove('hidden'); }; });
  $('lb-sh-x').onclick = closeSheet;
  $('lb-sheet').addEventListener('click', (e) => { if (e.target === $('lb-sheet') || e.target.closest('#lb-sh-b button')) setTimeout(closeSheet, 0); });
  $('lb-forge').onclick = () => $('m-forge').click();
  $('lb-team').onclick = () => $('m-prof').click();
  $('lb-season').onclick = () => openSeason('season');
  $('lb-stats').onclick = () => openStats();
  $('lb-guild').onclick = () => openGuild();
  import('./screens/profile.js').then((m) => { $('lb-wd').onclick = () => m.openWardrobe(0); });

  // ---- mode + JOUER ----
  // Modes du lobby (v2.3), comme le sélecteur de Free Fire : « JOUER » lance le mode choisi. Les deux premiers cherchent une partie EN LIGNE tout de suite
  // (même niveau, 30 s puis des bots étiquetés) ; les autres se jouent hors ligne ou ouvrent un salon classé (salles, amis, classement).
  const MODES = [
    { id: 'qc', k: 'm.quickC', d: 'm.quickC.d', on: true, ico: '⚔' }, { id: 'qb', k: 'm.quickB', d: 'm.quickB.d', on: true, ico: '🤝' },
    { id: 'rc', k: 'm.rankedC', d: 'm.rankedC.d', on: true, ico: '🏆' }, { id: 'rb', k: 'm.rankedB', d: 'm.rankedB.d', on: true, ico: '🏆' },
    { id: 'm-battle', k: 'm.battle', d: 'm.battle.d', on: false, ico: '🔥' }, { id: 'm-free', k: 'm.free', d: 'm.free.d', on: false, ico: '🎮' },
  ];
  const cur = () => MODES[(settings().lobbyMode2 ?? 0) % MODES.length];
  const modeLabel = () => { const m = cur(); $('lb-mode').textContent = `${m.ico} ${t(m.k)} ▾`; };
  const closeModes = () => { const o = $('lb-modes'); if (o) o.remove(); };
  $('lb-mode').onclick = () => {
    sfx('click'); closeModes();
    const o = document.createElement('div'); o.id = 'lb-modes';
    o.innerHTML = `<div class="lb-mcard"><div class="lb-mhead"><h3>${esc(t('lb.pickmode'))}</h3><button class="ghost" id="lb-mx" aria-label="${esc(t('common.close'))}">✕</button></div><div class="lb-mlist">${MODES.map((m, i) => `<button data-i="${i}" class="${i === (settings().lobbyMode2 ?? 0) % MODES.length ? 'sel' : ''}"><span class="mi">${m.ico}</span><span class="mt"><b>${esc(t(m.k))}</b><small>${esc(t(m.d))}</small></span><i class="${m.on ? 'on' : 'off'}">${esc(t(m.on ? 'lb.online' : 'lb.offline'))}</i></button>`).join('')}</div></div>`;
    $('menu').appendChild(o);
    o.onclick = (e) => { if (e.target === o || e.target.closest('#lb-mx')) return closeModes(); const b = e.target.closest('[data-i]'); if (b) { saveSettings({ lobbyMode2: Number(b.dataset.i) }); sfx('click'); modeLabel(); closeModes(); } };
  };
  $('lb-go').onclick = () => {
    sfx('click'); closeWheel(); closeModes(); const m = cur();
    if (m.id.startsWith('m-')) $(m.id).click();
    else if (m.id === 'qc' || m.id === 'qb') document.dispatchEvent(new CustomEvent('omnimath:ranked', { detail: { mode: m.id === 'qb' ? 'battle' : 'clash', match: true } }));
    else document.dispatchEvent(new CustomEvent('omnimath:ranked', { detail: m.id === 'rb' ? 'battle' : 'clash' }));
  };
  document.addEventListener('omnimath:lang', modeLabel);

  const start = () => { resize(); modeLabel(); if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('menu-shown', () => { closeWheel(); start(); });
  if (!$('menu').classList.contains('hidden')) start();
}
