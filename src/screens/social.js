// Statistiques d'un joueur (les siennes ou celles d'un autre) et guildes.
import { t, L, getLang } from '../i18n.js';
import { $, esc, page } from '../util.js';
import * as RK from '../ranked.js';
import { progress, stats, getCodex, getProfile } from '../store.js';
import { CARDS } from '../engine/game.js';
import { STAGES } from '../campaign.js';
import { PUZZLES } from '../engine/puzzles.js';
import { CLASSES } from '../classes.js';
import { stickPreview } from '../arena.js';
import { need } from './auth.js';
import { sanitizeOutfit } from '../wardrobe.js';

const errMsg = (e) => ({ INSECURE: t('rk.badurl'), NO_SERVER: t('rk.err.nosrv'), OFFLINE: t('rk.err.offline'), TIMEOUT: t('rk.err.timeout') }[e.message] ?? e.message);
const HUES = ['#93c5fd', '#fca5a5', '#86efac', '#fde68a', '#c4b5fd', '#f9a8d4', '#fdba74', '#e2e8f0'];
const colorOf = (name) => HUES[[...String(name)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % HUES.length];
const bucketName = (m, b) => {
  if (m === 'battle') { const c = CLASSES[Number(String(b).slice(2))]; return c ? L(c.name) : b; }
  const lv = Number(String(b).slice(2, 3));
  return `${t('lvl.' + lv)}${String(b).endsWith('d') ? ' ⚔' : ''}`;
};
const tile = (ico, v, k) => `<div class="stt"><span>${ico}</span><b>${esc(v)}</b><small>${esc(t(k))}</small></div>`;
const pct = (w, g) => (g ? Math.round((100 * w) / g) + ' %' : '—');

// Apparence réelle du joueur (synchronisée avec le serveur) ; moi : l'apparence locale ; sinon, une couleur tirée du pseudo
export const lookFor = (name, self, look) => {
  if (self) { const p = getProfile(); return { color: p.color, outfit: p.outfit }; }
  return look ? { color: look.color, outfit: sanitizeOutfit(look.outfit) } : { color: colorOf(name), outfit: null };
};
export function preview(id, name, self, look = null) {
  const cv = $(id); if (!cv) return;
  const lk = lookFor(name, self, look), t0 = performance.now();
  const iv = setInterval(() => {
    if (!cv.isConnected) { clearInterval(iv); return; }
    stickPreview(cv, lk.color, 'none', (performance.now() - t0) / 1000, null, lk.outfit);
  }, 60);
}

// Ce que l'appareil sait déjà (hors ligne) : l'apprentissage, c'est le plus important
function learningHTML() {
  const pr = progress(), st = stats(), cod = getCodex();
  const stars = STAGES.reduce((a, s) => a + (pr.stages[s.id] ?? 0), 0), ps = PUZZLES.reduce((a, p) => a + (pr.puzzles[p.id] ?? 0), 0);
  const laws = Object.keys(CARDS).filter((id) => cod.has(id)).length;
  return `<h3>${esc(t('st.learn'))}</h3><div class="stt-g">${tile('📖', `${laws}/${Object.keys(CARDS).length}`, 'st.laws')}${tile('⭐', `${stars}/${STAGES.length * 3}`, 'st.camp')}${tile('🧩', `${ps}/${PUZZLES.length * 3}`, 'st.puz')}${tile('🎮', st.games, 'st.local')}</div>`;
}

export async function openStats(pseudo = null) {
  if (!RK.loggedIn() && !RK.consented()) return need(() => openStats(pseudo));
  const body = page(t('st.title'), `<p class="fine">${esc(t('rk.connecting'))}</p>`, 'menu');
  if (pseudo) $('page-back').onclick = () => openStats();
  const search = `<div class="st-search"><input id="st-q" type="text" maxlength="16" autocomplete="off" autocapitalize="off" placeholder="${esc(t('st.search'))}"><button id="st-go" class="ghost">🔍</button></div>`;
  const wire = () => {
    const go = () => { const v = $('st-q').value.trim(); if (v) openStats(v); };
    $('st-go').onclick = go; $('st-q').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  };
  let d;
  try { d = await RK.player(pseudo); } catch (e) {
    body.innerHTML = `${search}<p class="goal">⚠ ${esc(errMsg(e))}</p>${pseudo ? '' : learningHTML()}`; wire(); return;
  }
  const games = d.battle.games + d.clash.games, wins = d.battle.wins + d.clash.wins;
  const mode = (m, k) => `<h3>${esc(t(k))}</h3><div class="stt-g">${tile('★', d[m].points, 'st.points')}${tile('🏅', d[m].rank ? '#' + d[m].rank : '—', 'st.rank')}${tile('🎮', d[m].games, 'st.games')}${tile('✔', pct(d[m].wins, d[m].games), 'st.winrate')}</div>`
    + (d[m].buckets.length ? `<ul class="st-b">${d[m].buckets.map((b) => `<li><span>${esc(bucketName(m, b.bucket))}</span><b>${b.best}</b><small>×${b.games}</small></li>`).join('')}</ul>` : '');
  body.innerHTML = `${search}
    <div class="st-head"><canvas id="st-cv" width="90" height="112"></canvas><div><h2>${esc(d.name)}</h2>
      ${d.guild ? `<button class="chip" id="st-guild">🛡 [${esc(d.guild.tag)}] ${esc(d.guild.name)}</button>` : `<small>${esc(t('st.noguild'))}</small>`}
      <small>${esc(t('st.since', { d: d.since }))}</small>
      <small class="st-uid">#${esc(d.uid ?? '')}</small>${d.self ? '' : `<div class="row"><button id="st-fr" class="ghost">＋ ${esc(t('fr.add'))}</button><button id="st-gi" class="ghost">🛡 ${esc(t('fr.inv.guild'))}</button></div><small id="st-fm"></small>`}</div></div>
    <div class="stt-g">${tile('★', d.points, 'st.points')}${tile('📅', d.weekly, 'st.week')}${tile('🏆', d.rank ? '#' + d.rank : '—', 'st.rank')}${tile('✔', `${wins}/${games}`, 'st.wins')}</div>
    ${mode('battle', 'rk.battle')}${mode('clash', 'rk.clash')}
    <h3>${esc(t('st.duel'))}</h3><div class="stt-g">${tile('⚔', d.duel.v1.rating, 'st.duel1')}${tile('🎮', d.duel.v1.games ? `${d.duel.v1.wins}/${d.duel.v1.games}` : '—', 'st.wins')}${tile('🤝', d.duel.v2.rating, 'st.duel2')}${tile('🎮', d.duel.v2.games ? `${d.duel.v2.wins}/${d.duel.v2.games}` : '—', 'st.wins')}</div>
    ${d.self ? learningHTML() : ''}<p class="fine left">${esc(t('st.note'))}</p>`;
  wire(); preview('st-cv', d.name, d.self, d.look);
  if (d.guild) $('st-guild').onclick = () => openGuild(d.guild.id);
  const inv = (kind, id) => { if (!$(id)) return; $(id).onclick = async () => { try { await RK.invite(kind, d.uid); $('st-fm').textContent = t(kind === 'friend' ? 'fr.requested' : 'fr.sent.guild', { n: d.name }); } catch (e) { $('st-fm').textContent = errMsg(e); } }; };
  inv('friend', 'st-fr'); inv('guild', 'st-gi');
  if (d.self) {
    const main = document.createElement('div'); main.className = 'pf-main';
    main.append(...body.childNodes); body.append(main);
    await mountProfile(body, main);
  }
}

// ---------- Mon profil (v2.6) : rubriques à gauche ----------
const TABS = [['all', '📊'], ['skills', '🕸'], ['hist', '🕘'], ['fair', '🤝']];
const AXIS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const RADAR_MIN = 3;   // sous 3 réponses, aucun pourcentage : trop peu pour être honnête

function radarSVG(radar) {
  const pt = (i, r) => `${(160 + AXIS[i][0] * r).toFixed(1)},${(130 + AXIS[i][1] * r).toFixed(1)}`;
  const ring = (r) => `<polygon points="${[0, 1, 2, 3].map((i) => pt(i, r)).join(' ')}" fill="none" stroke="#2a3550"/>`;
  const shape = radar.map((a, i) => pt(i, a.total >= RADAR_MIN ? (95 * a.right) / a.total : 0)).join(' ');
  const label = (a, i) => `<text x="${160 + AXIS[i][0] * 104}" y="${134 + AXIS[i][1] * 112}" fill="#cfe0ff" font-size="13" text-anchor="${['middle', 'start', 'middle', 'end'][i]}">${esc(t(`pf.ax.${a.k}`))}</text>`;
  return `<svg class="radar" viewBox="0 0 320 260" role="img" aria-label="${esc(t('pf.skills'))}">${[95, 63, 32].map(ring).join('')}<polygon points="${shape}" fill="#5ab0ff55" stroke="#5ab0ff" stroke-width="2"/>${radar.map(label).join('')}</svg>`;
}

function profileTab(tab, d, me) {
  const rate = (m, k) => tile('✔', m.games ? `${m.wins}/${m.games}` : '—', k);
  if (tab === 'all') return `<h3>${esc(t('pf.modes'))}</h3><div class="stt-g">${rate(d.solo, 'pf.solo')}${rate(d.duo, 'pf.duo')}${rate(d.team, 'pf.team')}${rate(d.quick, 'pf.quick')}</div>${me}`;
  if (tab === 'skills') return `<h3>${esc(t('pf.skills'))}</h3>${radarSVG(d.radar)}
    <ul class="st-b">${d.radar.map((a) => `<li><span>${esc(t(`pf.ax.${a.k}`))}</span><b>${a.total >= RADAR_MIN ? pct(a.right, a.total) : '—'}</b><small>${a.right}/${a.total}</small></li>`).join('')}</ul>
    <p class="fine left">${esc(t('pf.radarnote', { n: RADAR_MIN }))}</p>`;
  if (tab === 'hist') return `<h3>${esc(t('pf.hist'))}</h3>${d.history.length ? `<ul class="st-b">${d.history.map((h) => `<li><span>${esc(t(`pf.k.${h.kind}`))} · ${esc(new Date(h.at).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'fr-FR'))}</span><b>${esc(t(h.verdict && h.verdict !== 'accepted' ? 'pf.unverified' : h.draw ? 'pf.draw' : h.won ? 'pf.won' : 'pf.lost'))}</b><small>${h.points ?? ''}</small></li>`).join('')}</ul>` : `<p class="fine">${esc(t('pf.nohist'))}</p>`}`;
  return `<h3>${esc(t('pf.fair'))}</h3><div class="pf-score">${d.fair.score}<small>/100</small></div>
    <ul class="st-b"><li><span>${esc(t('pf.abandons'))}</span><b>${d.fair.abandons}</b><small>−5</small></li><li><span>${esc(t('pf.rejected'))}</span><b>${d.fair.rejected}</b><small>−10</small></li></ul>
    <p class="fine left">${esc(t('pf.fairnote'))}</p>`;
}

async function mountProfile(body, main) {
  let d = null;
  try { d = await RK.profile(); } catch { return; }   // ancien serveur : la vue d'ensemble reste affichée
  if (!body.isConnected || !main.isConnected) return;
  const me = main.innerHTML, split = document.createElement('div');
  split.className = 'split';
  split.innerHTML = `<nav class="split-nav">${TABS.map(([k, i]) => `<button data-t="${k}"><span>${i}</span><b>${esc(t(`pf.tab.${k}`))}</b></button>`).join('')}</nav><div class="split-main"></div>`;
  body.replaceChildren(split);
  const box = split.querySelector('.split-main');
  const show_ = (tab) => {
    split.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('sel', b.dataset.t === tab));
    if (tab === 'all') { box.replaceChildren(main); box.insertAdjacentHTML('afterbegin', profileTab('all', d, '')); } else box.innerHTML = profileTab(tab, d, me);
  };
  split.querySelector('nav').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) show_(b.dataset.t); };
  show_('all');
}

export async function openGuild(id = null) {
  if (!RK.loggedIn() && !RK.consented()) return need(() => openGuild(id));
  const body = page(t('gd.title'), `<p class="fine">${esc(t('rk.connecting'))}</p>`, 'menu');
  try {
    if (id === null) { const me = await RK.player(); if (me.guild) id = me.guild.id; else return guildList(body, ''); }
    return guildView(body, await RK.guild(id));
  } catch (e) { body.innerHTML = `<p class="goal">⚠ ${esc(errMsg(e))}</p>`; }
}

async function guildList(body, q) {
  $('page-back').onclick = () => import('../util.js').then((u) => u.show('menu'));
  let rows = [];
  try { rows = (await RK.guilds(q)).rows; } catch (e) { body.innerHTML = `<p class="goal">⚠ ${esc(errMsg(e))}</p>`; return; }
  body.innerHTML = `<p class="fine left">${esc(t('gd.intro'))}</p>
    <div class="st-search"><input id="gd-q" type="text" maxlength="20" value="${esc(q)}" autocomplete="off" placeholder="${esc(t('gd.search'))}"><button id="gd-go" class="ghost">🔍</button></div>
    <button id="gd-new" class="primary">➕ ${esc(t('gd.create'))}</button>
    <div class="gd-list">${rows.length ? rows.map((r) => `<button class="gd-row" data-id="${r.id}"><b>#${r.rank}</b><span>[${esc(r.tag)}] ${esc(r.name)}</span><small>👥 ${r.count}/${r.max} · 📅 ${r.weekly}</small></button>`).join('') : `<p class="fine">${esc(t('gd.none'))}</p>`}</div>`;
  $('gd-go').onclick = () => guildList(body, $('gd-q').value.trim());
  $('gd-new').onclick = () => guildForm(body);
  body.querySelectorAll('.gd-row').forEach((b) => { b.onclick = () => openGuild(Number(b.dataset.id)); });
}

function guildForm(body) {
  $('page-back').onclick = () => guildList(body, '');
  body.innerHTML = `<div class="prof-form"><label class="field">${esc(t('gd.name'))}<input id="gd-n" type="text" maxlength="20"></label>
    <label class="field">${esc(t('gd.tag'))}<input id="gd-t" type="text" maxlength="4" autocapitalize="characters"></label>
    <label class="field">${esc(t('gd.motto'))}<input id="gd-m" type="text" maxlength="60"></label>
    <button id="gd-ok" class="primary">${esc(t('gd.create'))}</button><div id="gd-msg" class="fine left"></div></div>`;
  $('gd-ok').onclick = async () => {
    try { const r = await RK.guildCreate($('gd-n').value, $('gd-t').value, $('gd-m').value); openGuild(r.id); } catch (e) { $('gd-msg').textContent = errMsg(e); }
  };
}

function guildView(body, g) {
  $('page-back').onclick = () => (g.mine ? import('../util.js').then((u) => u.show('menu')) : guildList(body, ''));
  const who = (m) => `<button class="gd-m" data-n="${esc(m.name)}"><canvas class="gd-av" width="30" height="38" data-n="${esc(m.name)}"></canvas><span>${m.role === 'owner' ? '👑' : '•'} ${esc(m.name)}</span><small>📅 ${m.weekly} · ★ ${m.points}</small>${g.owner && m.role !== 'owner' ? `<i class="gd-k" data-k="${esc(m.name)}" title="${esc(t('gd.kick'))}">✕</i>` : ''}</button>`;
  body.innerHTML = `<div class="gd-head"><h2>[${esc(g.tag)}] ${esc(g.name)}</h2>${g.motto ? `<p class="fine left">« ${esc(g.motto)} »</p>` : ''}</div>
    <div class="stt-g">${tile('🏅', '#' + g.rank, 'gd.rank')}${tile('📅', g.weekly, 'gd.weekly')}${tile('★', g.points, 'st.points')}${tile('👥', `${g.count}/${g.max}`, 'gd.members')}</div>
    <p class="fine left">${esc(t('gd.rule'))}</p>
    <div class="gd-list">${g.members.map(who).join('')}</div>
    <div class="row">${g.mine ? `<button id="gd-leave" class="ghost danger">${esc(t('gd.leave'))}</button>` : `<button id="gd-join" class="primary">${esc(t('gd.join'))}</button>`}</div><div id="gd-msg" class="fine left"></div>`;
  body.querySelectorAll('canvas.gd-av').forEach((cv) => { const m = g.members.find((x) => x.name === cv.dataset.n); if (!m) return; const lk = lookFor(m.name, false, m.look); stickPreview(cv, lk.color, 'none', 0, null, lk.outfit); });
  body.querySelectorAll('.gd-m').forEach((b) => { b.onclick = (e) => { if (e.target.closest('.gd-k')) return; openStats(b.dataset.n); }; });
  body.querySelectorAll('.gd-k').forEach((k) => { k.onclick = async () => { if (!confirm(t('gd.kickq', { n: k.dataset.k }))) return; try { await RK.guildKick(k.dataset.k); openGuild(g.id); } catch (e) { $('gd-msg').textContent = errMsg(e); } }; });
  if ($('gd-leave')) $('gd-leave').onclick = async () => { if (!confirm(t('gd.leaveq'))) return; try { await RK.guildLeave(); openGuild(); } catch (e) { $('gd-msg').textContent = errMsg(e); } };
  if ($('gd-join')) $('gd-join').onclick = async () => { try { await RK.guildJoin(g.id); openGuild(g.id); } catch (e) { $('gd-msg').textContent = errMsg(e); } };
}
