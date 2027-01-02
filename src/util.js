// Aides d'interface partagées par tous les écrans.
import { t, cardName } from './i18n.js';
import { astTex, setTex, holes, pvF, MAX_ENERGY, ROLES, CARDS } from './engine/game.js';
import { MAX_PV } from './engine/props.js';
import { music } from './music.js';
import { PROP_COLORS } from './arena.js';
import { isNative, nativeSave, toBase64 } from './native.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const T = (s) => {
  if (window.katex) { try { return window.katex.renderToString(s, { throwOnError: false, strict: false }); } catch { /* repli ci-dessous */ } }
  return `<code>${esc(s)}</code>`;
};

const SCREENS = ['menu', 'setup', 'game', 'end', 'page', 'battle', 'auth', 'salon', 'duel', 'missions'];
export function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  document.body.classList.toggle('ingame', id === 'game');
  if (id === 'menu') document.dispatchEvent(new Event('menu-shown'));
  document.body.dataset.screen = id;
  document.dispatchEvent(new CustomEvent('omnimath:screen', { detail: id }));
  music.lobby?.(id === 'menu' || id === 'salon');
  music.go(id === 'game' || id === 'battle' ? 'battle' : 'menu');
  window.scrollTo(0, 0);
}
export function dialog(html) {
  $('dlg-body').innerHTML = html;
  if (!$('dlg').open) $('dlg').showModal();
}
// Page générique : titre, contenu HTML, écran de retour. Renvoie l'élément du corps pour y brancher des événements.
export function page(title, html, back = 'menu', onBack = null) {
  $('page-title').textContent = title;
  $('page-body').innerHTML = html;
  $('page-back').onclick = () => { if (onBack) onBack(); show(back); };
  show('page');
  return $('page-body');
}

export const SYMS = { N: 'ℕ', Z: 'ℤ', Q: 'ℚ', R: 'ℝ', C: 'ℂ' };

// Carte d'un combattant (partie libre, puzzles, replay)
export function fighterHTML(f, { sel = false, cur = false, foe = f.team === 1, showEnergy = true } = {}) {
  const dom = f.alive ? setTex(f.D) : '\\varnothing';
  const hs = holes(f.D);
  const ser = f.series.map((s) => `<span class="tag">Σ ${s.kind === 'geo' ? 'q=' : 'p='}${s.param}${s.cert === 'conv' ? ' ✓' : s.cert === 'div' ? ' ✗' : ''}</span>`).join(' ');
  return `<div class="fighter ${foe ? 'foe' : 'ally'} ${sel ? 'sel' : ''} ${cur && f.alive ? 'cur' : ''} ${f.alive ? '' : 'dead'}" data-id="${f.id}">
    <div class="hd"><span class="nm">${esc(f.name)} <span class="badge ${f.S}">${SYMS[f.S]}</span></span><span class="rl">${esc(ROLES[f.role]?.name ?? '')}</span></div>
    <div class="g">${T('g(x)=' + astTex(f.g))}</div>
    <div class="dom">${T('D=' + dom)}${hs.length ? ` · ${t('hole')}` : ''}</div>
    <div class="bar"><i style="width:${Math.max(0, pvF(f) / 2).toFixed(1)}%"></i></div>
    <div class="meta"><span>${pvF(f).toFixed(1)} PV · x₀ ${parseFloat(f.x0.toPrecision(3))}</span>${showEnergy ? `<span class="pips">⚡ ${f.energy}/${MAX_ENERGY}</span>` : ''}${ser}</div>
  </div>`;
}

export const paramLabel = (c, v) => (c.param.labels ? c.param.labels[Math.round(v)] : v);

// Pastille d'une carte
export function chipHTML(id, cost, { on = false, off = false, tag = '' } = {}) {
  const c = CARDS[id];
  return `<button class="chip ${on ? 'on' : ''} ${off ? 'off' : ''}" data-card="${id}">${T(c.tex)} <span>${esc(cardName(id))}</span> <span class="c">${cost}</span> ${tag}</button>`;
}

export function stars(n, max = 3) {
  return '★'.repeat(n) + '☆'.repeat(max - n);
}

export function downloadText(name, text, mime = 'text/plain') {
  if (isNative()) { nativeSave(name, text); return true; }
  try {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    return true;
  } catch { return false; }
}
// Télécharge un fichier binaire déjà présent dans l'application (ex. le PDF du livre)
export async function downloadFile(name, url, mime = 'application/octet-stream') {
  try {
    const r = await fetch(url);
    if (!r.ok) return false;
    const buf = await r.arrayBuffer();
    if (isNative()) return nativeSave(name, toBase64(buf), { base64: true });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: mime }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    return true;
  } catch { return false; }
}
export async function shareOrCopy(text, title) {
  try { if (navigator.share) { await navigator.share({ title, text }); return 'shared'; } } catch { /* annulé */ }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'none'; }
}

// Jauge compacte d'un combattant (HUD de jeu)
export function gaugeHTML(f, { cur = false } = {}) {
  const ser = f.series.map((s) => `<span class="tag">Σ ${s.kind === 'geo' ? 'q=' : 'p='}${s.param}${s.cert === 'conv' ? ' ✓' : s.cert === 'div' ? ' ✗' : ''}</span>`).join(' ');
  return `<div class="gg ${f.team === 1 ? 'foe' : 'ally'} ${cur ? 'cur' : ''}">
    <div class="hd"><span class="nm">${esc(f.name)} <span class="badge ${f.S}">${SYMS[f.S]}</span></span><span class="pvn">${pvF(f).toFixed(0)} PV</span></div>
    <div class="bar"><i style="width:${Math.max(0, pvF(f) / 2).toFixed(1)}%"></i></div>
    <div class="g">${T('g(x)=' + astTex(f.g))}</div>
    <div class="dom">${T('D=' + (f.alive ? setTex(f.D) : '\\varnothing'))}</div>
    <div class="meta"><span class="xz">x₀ ${parseFloat(f.x0.toPrecision(3))}</span><span class="pips">⚡ ${f.energy}/${MAX_ENERGY}</span>${ser}</div>
  </div>`;
}

// Décomposition de l'impact d'un coup : barre segmentée + une pastille par propriété touchée
export function impactHTML(im, name = '') {
  if (!im) return '';
  const seg = (v, col, tip) => (Math.abs(v) < 0.05 ? '' : `<i style="width:${(Math.abs(v) / MAX_PV) * 100}%;background:${col}" title="${esc(tip)}"></i>`);
  const losses = im.parts.filter((p) => p.loss > 0.05);
  const bar = `<div class="hpbar"><i class="now" style="width:${(im.b / MAX_PV) * 100}%"></i>${losses.map((p) => seg(p.loss, PROP_COLORS[p.key] ?? '#888', t('prop.' + p.key))).join('')}</div>`;
  const chips = im.parts.map((p) => `<span class="pchip"><i style="background:${PROP_COLORS[p.key] ?? '#888'}"></i>${esc(t('prop.' + p.key))} <b class="${p.loss > 0 ? 'bad' : 'good'}">${p.loss > 0 ? '−' : '+'}${Math.abs(p.loss).toFixed(1)}</b></span>`).join('');
  return `<div class="it">${esc(t('impact.title', { n: name, a: im.a.toFixed(1), b: im.b.toFixed(1) }))}</div>${bar}<div class="pchips">${chips || esc(t('impact.none'))}</div>`;
}
