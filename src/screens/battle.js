// Mode Battle : combat en temps réel contre des nombres. Menu (solo / équipe, classe), briefing des lois, partie, bilan.
import { CLASSES, classIndex } from '../classes.js';
import { rkState } from '../ranked.js';
import { newBattle, start, tick, DT, input, recStart, cast, solve, heroSkills, SKILLS, skillsFor, show as showVal, targetOf, nextTarget, dist, starsOf, massOf, ROLES_B, MAX_ENERGY_B, RANGE, RADAR_R, ARENA_R, ZONES, ZSYM, ZLAW, ZR, maxZoneOf, ctxFor, pierce, PIERCE_COST, countIn, registerCustom } from '../battle/engine.js';
import { t, L, getLang } from '../i18n.js';
import { $, esc, page, show, stars } from '../util.js';
import { progress, saveProgress, getProfile, bumpStats, discover, getCodex, store } from '../store.js';
import { poseOf, drawRig, DANCES } from '../rig.js';
import { sfx, buzz } from '../fx.js';
import { battleWeapons } from './forge.js';
import { auditBattle } from '../sheriff.js';

const ZCOL = ['#4ade80', '#2dd4bf', '#fbbf24', '#60a5fa', '#e879f9'];
const GROUPS = [['alg', '＋', 'Algèbre', 'Algebra'], ['ana', '∫', 'Analyse', 'Analysis'], ['ens', 'ℂ', 'Ensembles', 'Sets'], ['cus', '★', 'Forge', 'Forge']];
const COL = { n: '#60a5fa', p: '#4ade80', c: '#e879f9', s: '#fbbf24', o: '#f87171', v: '#22d3ee', i: '#ef4444' };

export function openBattleMenu() {
  const pr = progress(), mine = classIndex(getProfile().cls);
  const unlocked = (i) => i <= mine || (pr.battle?.[CLASSES[i - 1].id]?.stars ?? 0) > 0;
  let team = false, role = 'alg';
  const body = page(t('bt.title'), `<p class="fine left">${esc(t('bt.sub'))}</p>
    <div class="seg" id="bt-mode"><button data-m="solo" class="sel">${esc(t('bt.solo'))}</button><button data-m="team">${esc(t('bt.team'))}</button></div>
    <div id="bt-role" class="seg hidden">${ROLES_B.map((r) => `<button data-r="${r.id}" class="${r.id === role ? 'sel' : ''}">${r.ico} ${esc(L(r.name))}</button>`).join('')}</div>
    <div class="tiles" id="bt-list">${CLASSES.map((c, i) => {
      const b = pr.battle?.[c.id], ok = unlocked(i);
      return `<button class="tile ${ok ? '' : 'far'} ${b?.stars ? 'done' : ''}" data-i="${i}" ${ok ? '' : 'disabled'}><span class="ti-k">${ok ? '⚔️' : '🔒'}</span><span class="ti-t">${esc(L(c.name))}</span><span class="st">${b ? stars(b.stars) : ok ? '☆☆☆' : ''}</span></button>`;
    }).join('')}</div>`, 'menu');
  body.onclick = (e) => {
    const m = e.target.closest('[data-m]'), r = e.target.closest('[data-r]'), c = e.target.closest('[data-i]');
    if (m) { team = m.dataset.m === 'team'; body.querySelectorAll('#bt-mode button').forEach((x) => x.classList.toggle('sel', x === m)); $('bt-role').classList.toggle('hidden', !team); }
    if (r) { role = r.dataset.r; body.querySelectorAll('#bt-role button').forEach((x) => x.classList.toggle('sel', x === r)); }
    if (c && !c.disabled) briefing(Number(c.dataset.i), team, role);
  };
}

// Briefing : les nouvelles compétences de la classe et la loi qui les gouverne
function briefing(ci, team, role) {
  const news = skillsFor(ci).filter((id) => SKILLS[id].min === ci);
  const cls = CLASSES[ci];
  const body = page(L(cls.name), `<p class="fine left">${esc(t(team ? 'bt.brief.team' : 'bt.brief.solo'))}</p>
    ${news.length ? `<h3>${esc(t('bt.new'))}</h3>` : ''}${news.map((id) => `<div class="goal"><b class="sk-tex">${esc(SKILLS[id].tex)}</b> ${esc(L(SKILLS[id].name))}<br><small>${esc(L(SKILLS[id].law))}</small></div>`).join('')}
    <p class="fine left">${esc(t('bt.rules'))} ${esc(t('bt.rules2'))}</p>
    <div class="row"><button id="bt-go" class="primary">${esc(t('bt.start'))}</button><button id="bt-back" class="ghost">${esc(t('puz.back'))}</button></div>`, 'menu');
  void body;
  $('bt-go').onclick = () => playBattle({ ci, team, role });
  $('bt-back').onclick = openBattleMenu;
}

// ranked = { seed, done(rec, st) } : partie classée — graine imposée par le serveur, solo, armes certifiées seulement, indices coupés,
// toutes les entrées sont enregistrées pour que le serveur rejoue la partie.
export function playBattle({ ci, team, role, ranked = null }) {
  if (ranked) team = false;
  const weapons = battleWeapons(ci).filter((w) => !ranked || (w.cert && w.certFor === rkState().id));
  const customs = weapons.map((w) => registerCustom(w));
  const st = newBattle({ ci, team, role, custom: customs, seed: ranked ? ranked.seed : (Date.now() & 0xfffff) + ci }); start(st);
  try { window.__battle = st; } catch { /* hors navigateur */ }   // accès de débogage / tests automatisés
  if (ranked) { recStart(st); st.rec.custom = weapons.map((w) => ({ id: w.id, name: w.name, steps: w.steps, ci: w.ci, cost: w.cost, cd: w.cd, cert: w.cert })); }
  let acc = 0;
  const root = $('battle'), cv = $('bt-canvas'), g = cv.getContext('2d');
  let W = 0, H = 0, raf = 0, last = 0, paused = false, running = true, hintId = null, toastUntil = 0, shake = 0, tab = 'alg', lastHz = -1;
  const cam = { x: st.hx, y: st.hy, lx: 0, ly: 0 };
  const parts = [], floats = [], flash = { c: 0, z: 0 }, anim = { cast: -9, hurt: -9, ph: 0 };
  const allIds = () => heroSkills(st);
  const groups = () => GROUPS.filter((gr) => allIds().some((id) => SKILLS[id].role === gr[0]));
  const skillIds = () => { const gs = groups(); if (gs.length <= 1) return allIds(); if (!gs.some((gr) => gr[0] === tab)) tab = gs[0][0]; return allIds().filter((id) => SKILLS[id].role === tab); };
  const prof = getProfile();
  const key = {};

  root.querySelectorAll(':scope > :not(canvas)').forEach((n) => n.remove());
  root.insertAdjacentHTML('beforeend', `
    <canvas id="bt-radar" class="bt-radar" width="116" height="116"></canvas>
    <div class="bt-top"><div class="bt-bar"><i id="bt-base"></i><b id="bt-basetx"></b></div><div class="bt-en"><i id="bt-en"></i><b id="bt-entx"></b></div>
      <span id="bt-wave"></span><span id="bt-score"></span><span id="bt-combo"></span><span id="bt-zone" class="bt-zone"></span></div>
    <div class="bt-tr"><button id="bt-hint" class="ghost">💡</button><button id="bt-cfg" class="ghost">⚙</button><button id="bt-pause" class="ghost">⏸</button><button id="bt-quit" class="ghost">✕</button></div>
    <div id="bt-heroes" class="bt-heroes"></div><div id="bt-msg" class="bt-msg"></div>
    <div class="bt-joy bt-l bt-ed" id="bt-joy" data-ed="mv"><i id="bt-knob"></i><em>${esc(t('bt.stickmove'))}</em></div>
    <div class="bt-joy bt-r bt-ed" id="bt-aim" data-ed="aim"><i id="bt-aknob"></i><em>${esc(t('bt.stickaim'))}</em></div>
    <div class="bt-aux bt-ed" id="bt-aux" data-ed="aux"><button id="bt-pierce" title="${esc(t('bt.dash'))}">⇥</button><button id="bt-tgt" title="${esc(t('bt.tgt'))}">🎯</button></div>
    <div id="bt-sets" class="bt-sets hidden"></div>
    <div class="bt-skwrap bt-ed" id="bt-skwrap" data-ed="sk"><div id="bt-tabs" class="bt-tabs"></div><div id="bt-skills" class="bt-skills"></div></div>
    <div id="bt-edit" class="bt-edit hidden"></div>`);
  const heroesEl = $('bt-heroes');
  function drawHeroTabs() { heroesEl.innerHTML = team ? st.heroes.map((h, i) => `<button data-h="${i}" class="${i === st.hero ? 'sel' : ''}">${ROLES_B.find((r) => r.id === h.role).ico}</button>`).join('') : ''; }
  heroesEl.onclick = (e) => { const b = e.target.closest('[data-h]'); if (b) { st.heroes[st.hero].ai = true; st.hero = Number(b.dataset.h); st.heroes[st.hero].ai = false; drawHeroTabs(); drawSkills(); } };
  function drawSkills() {
    const gs = groups(), ids = skillIds();
    $('bt-tabs').innerHTML = gs.length > 1 ? gs.map((gr) => `<button data-tab="${gr[0]}" class="${gr[0] === tab ? 'sel' : ''}">${gr[1]}</button>`).join('') : '';
    $('bt-skills').innerHTML = ids.map((id) => `<button data-s="${id}" class="sk" id="sk-${id}"><span class="sk-t">${esc(SKILLS[id].tex)}</span>${SKILLS[id].cost ? `<small>${SKILLS[id].cost}⚡</small>` : ''}<i class="cdv"></i></button>`).join('');
  }
  $('bt-tabs').onpointerdown = (e) => { const b = e.target.closest('[data-tab]'); if (b) { e.preventDefault(); tab = b.dataset.tab; drawSkills(); } };
  $('bt-skills').onpointerdown = (e) => { const b = e.target.closest('[data-s]'); if (b) { e.preventDefault(); doCast(b.dataset.s); } };

  // ----- réglage des boutons (position, taille, transparence, sensibilité), mémorisé -----
  const ED = { mv: ['bt-joy', 'bt.edmove'], aim: ['bt-aim', 'bt.edaim'], aux: ['bt-aux', 'bt.edaux'], sk: ['bt-skwrap', 'bt.edsk'] };
  const DEF = { mv: { x: 13, y: 77, s: 1, o: 1, g: 1 }, aim: { x: 88, y: 77, s: 1, o: 1, g: 1 }, aux: { x: 73, y: 80, s: 1, o: 1 }, sk: { x: 46, y: 80, s: 1, o: 1 } };
  const ui = JSON.parse(JSON.stringify(DEF)); try { const sv = store.get('omnimath.btui', null); if (sv) for (const k of Object.keys(DEF)) Object.assign(ui[k], sv[k] ?? {}); } catch { /* valeurs par défaut */ }
  let editing = false, edSel = 'mv';
  const applyUi = () => { for (const [k, [id]] of Object.entries(ED)) { const el = $(id), c = ui[k]; el.style.left = c.x + '%'; el.style.top = c.y + '%'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = `translate(-50%,-50%) scale(${c.s})`; el.style.opacity = c.o; } };
  const saveUi = () => store.set('omnimath.btui', ui);
  applyUi();
  function drawEditor() {
    const c = ui[edSel], row = (key, lab, min, max, step, val) => `<label>${lab}<input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${key === 'x' || key === 'y' ? Math.round(val) + '%' : Math.round(val * 100) + '%'}</output></label>`;
    $('bt-edit').innerHTML = `<div class="bt-ed-t">${Object.entries(ED).map(([k, [, lab]]) => `<button data-e="${k}" class="${k === edSel ? 'sel' : ''}">${esc(t(lab))}</button>`).join('')}</div>
      ${row('x', t('bt.edx'), 0, 100, 1, c.x)}${row('y', t('bt.edy'), 0, 100, 1, c.y)}${row('s', t('bt.eds'), 0.5, 2, 0.05, c.s)}${row('o', t('bt.edo'), 0.2, 1, 0.05, c.o)}
      ${c.g !== undefined ? row('g', t('bt.edg'), 0.5, 2, 0.05, c.g) : ''}
      <div class="bt-ed-t"><button data-e="reset">${esc(t('bt.edreset'))}</button><button data-e="ok" class="primary">${esc(t('bt.edok'))}</button></div><p class="fine">${esc(t('bt.edhint'))}</p>`;
  }
  function setEditing(on) {
    editing = on; root.classList.toggle('editing', on); $('bt-edit').classList.toggle('hidden', !on);
    if (on) { paused = true; drawEditor(); } else { paused = false; saveUi(); }
  }
  $('bt-edit').oninput = (e) => { const k = e.target.dataset.k; if (!k) return; ui[edSel][k] = Number(e.target.value); e.target.nextElementSibling.textContent = Math.round(k === 'x' || k === 'y' ? ui[edSel][k] : ui[edSel][k] * 100) + '%'; applyUi(); };
  $('bt-edit').onclick = (e) => {
    const b = e.target.closest('[data-e]'); if (!b) return; const v = b.dataset.e;
    if (v === 'ok') setEditing(false); else if (v === 'reset') { Object.assign(ui[edSel], DEF[edSel]); applyUi(); drawEditor(); } else { edSel = v; drawEditor(); }
  };
  $('bt-cfg').onclick = () => setEditing(!editing);
  // glisser un bloc pendant l'édition
  let drag = null;
  root.addEventListener('pointerdown', (e) => { if (!editing) return; const el = e.target.closest('.bt-ed'); if (!el) return; edSel = el.dataset.ed; drawEditor(); drag = { id: e.pointerId }; e.preventDefault(); e.stopPropagation(); }, true);
  root.addEventListener('pointermove', (e) => { if (!editing || !drag) return; const r = root.getBoundingClientRect(); ui[edSel].x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)); ui[edSel].y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)); applyUi(); drawEditor(); });
  root.addEventListener('pointerup', () => { drag = null; });

  // ----- commandes : deux sticks (gauche = se déplacer, droite = tourner / viser), clavier, Percée -----
  const stick = (el, knob, onVec, gain) => {
    let id = null, c = null;
    const R = () => el.getBoundingClientRect().width * 0.42 / (ui[el === $('bt-joy') ? 'mv' : 'aim'].s || 1);
    const upd = (e) => { const rr = R(); let dx = (e.clientX - c.x) / rr, dy = (e.clientY - c.y) / rr; const l0 = Math.hypot(dx, dy); knob.style.transform = `translate(${Math.min(1, l0) * dx / (l0 || 1) * rr * 0.8}px, ${Math.min(1, l0) * dy / (l0 || 1) * rr * 0.8}px)`; dx *= gain(); dy *= gain(); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } if (l0 < 0.12) { dx = 0; dy = 0; } onVec(dx, dy, true); };
    el.onpointerdown = (e) => { if (editing) return; id = e.pointerId; el.setPointerCapture(e.pointerId); const r = el.getBoundingClientRect(); c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; upd(e); e.preventDefault(); };
    el.onpointermove = (e) => { if (e.pointerId === id) upd(e); };
    const end = (e) => { if (e.pointerId === id) { id = null; knob.style.transform = ''; onVec(0, 0, false); } };
    el.onpointerup = end; el.onpointercancel = end;
    return () => id !== null;
  };
  const moveHeld = stick($('bt-joy'), $('bt-knob'), (x, y) => { input(st, ['m', x, y]); }, () => ui.mv.g);
  const aimHeld = stick($('bt-aim'), $('bt-aknob'), (x, y, on) => { if (on && (x || y)) input(st, ['a', Math.atan2(y, x), 1, ui.aim.g || 1]); else input(st, ['a', 0, 0, ui.aim.g || 1]); }, () => ui.aim.g);
  const keyVec = () => { const x = (key.d ? 1 : 0) - (key.q || key.a ? 1 : 0), y = (key.s ? 1 : 0) - (key.z || key.w ? 1 : 0); const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const keyAim = () => { const x = (key.ArrowRight ? 1 : 0) - (key.ArrowLeft ? 1 : 0), y = (key.ArrowDown ? 1 : 0) - (key.ArrowUp ? 1 : 0); return [x, y]; };
  const keyUpdate = () => {
    if (!moveHeld()) { const [x, y] = keyVec(); input(st, ['m', x, y]); }
    if (!aimHeld()) { const [x, y] = keyAim(); if (x || y) input(st, ['a', Math.atan2(y, x), 1, ui.aim.g || 1]); else input(st, ['a', 0, 0, ui.aim.g || 1]); }
  };
  const kd = (e) => { key[e.key] = true; keyUpdate(); const ids = skillIds(); if (/^[1-9]$/.test(e.key) && ids[+e.key - 1]) doCast(ids[+e.key - 1]); if (e.key === 'Escape') togglePause(); if (e.key === ' ') { toggleSets(); e.preventDefault(); } if (e.key === 'Tab') { input(st, ['n']); e.preventDefault(); } if (e.key.startsWith('Arrow')) e.preventDefault(); };
  const ku = (e) => { key[e.key] = false; keyUpdate(); };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  $('bt-tgt').onclick = () => input(st, ['n']);
  // Percée : on choisit l'ensemble où l'on veut aller
  const setsEl = $('bt-sets');
  function drawSets() {
    setsEl.innerHTML = `<small>${esc(t('bt.pickset'))}</small><div>` + ZONES.slice(0, maxZoneOf(ci) + 1).map((z, i) => `<button data-z="${i}" class="${i === st.hz ? 'here' : ''}" style="--zc:${ZCOL[i]}"><b>${ZSYM[i]}</b><i>${i === st.hz ? '✓' : countIn(st, i) || ''}</i></button>`).join('') + '</div>';
  }
  function toggleSets() { if (paused || st.over) return; if (setsEl.classList.contains('hidden')) { drawSets(); setsEl.classList.remove('hidden'); } else setsEl.classList.add('hidden'); }
  $('bt-pierce').onpointerdown = (e) => { e.preventDefault(); if (!editing) toggleSets(); };
  setsEl.onpointerdown = (e) => {
    const b = e.target.closest('[data-z]'); if (!b) return; e.preventDefault(); const z = Number(b.dataset.z);
    if (z === st.hz) { setsEl.classList.add('hidden'); return; }
    const r = input(st, ['p', z]);
    if (!r.ok) { sfx('fail'); say(t(st.energy < PIERCE_COST ? 'bt.dashen' : 'bt.dashcd'), 'bad'); return; }
    setsEl.classList.add('hidden'); sfx('star'); buzz(30);
  };

  function say(txt, kind = '') { toastUntil = performance.now() + 4200; const m = $('bt-msg'); m.textContent = txt; m.className = 'bt-msg show ' + kind; }
  function doCast(id) {
    if (paused || st.over) return;
    const r = input(st, ['c', id, null]);
    if (r.cooling) return;
    if (!r.ok) { sfx('fail'); buzz(40); if (r.fail) { say(L(r.fail), 'bad'); const ls = (st.lessons = st.lessons ?? { fails: {}, laws: [] }); const f = (ls.fails[id] = ls.fails[id] ?? { n: 0, why: L(r.fail) }); f.n++; } return; }
    { const ls = (st.lessons = st.lessons ?? { fails: {}, laws: [] }); if (!getCodex().has('b:' + id) && !ls.laws.includes(id)) ls.laws.push(id); }
    anim.cast = st.t; sfx('click'); hintId = null; discover('b:' + id);
    if (!r.killed?.length) say(L(SKILLS[id].law), '');
  }
  function togglePause() { paused = !paused; $('bt-pause').textContent = paused ? '▶' : '⏸'; if (paused) say(t('bt.paused'), ''); else $('bt-msg').className = 'bt-msg'; }
  $('bt-pause').onclick = togglePause;
  $('bt-hint').onclick = () => {
    if (ranked) { say(t('rk.nohint'), 'bad'); return; }
    const e = targetOf(st); if (!e) { say(t('bt.nohint'), 'hint'); return; }
    const p = solve(e.val, allIds(), ctxFor(st, e), 6, 30000);
    if (p && p.length) { hintId = p[0]; { const r = SKILLS[p[0]].role; if (groups().length > 1 && r !== tab) { tab = r; drawSkills(); } } st.hintUsed = (st.hintUsed ?? 0) + 1; say(t('bt.hinttx', { s: SKILLS[p[0]].tex, n: p.length }), 'hint'); }
    else if (e.val.t === 'c' && st.hz < 4) say(t('bt.hintc'), 'hint');
    else say(t('bt.nohint'), 'hint');
  };

  // ----- projection 2,5D : l'axe réel est l'horizontale, l'axe imaginaire la profondeur -----
  const S = () => H / 44;
  const proj = (x, y) => { const k = Math.max(0.65, Math.min(1.45, 1 + (y - cam.y) * 0.011)); return { sx: W / 2 + (x - cam.x) * S() * k, sy: H * 0.56 + (y - cam.y) * S() * 0.5, k }; };
  cv.onpointerdown = (e) => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = null, bd = 1e9;
    for (const en of st.enemies) { if ((en.zone ?? st.hz) !== st.hz) continue; const p = proj(en.x, en.y); const d = Math.hypot(px - p.sx, py - (p.sy - 30 * p.k)); if (d < bd) { bd = d; best = en; } }
    if (best && bd < 70) input(st, ['t', best.id]);
  };
  function resize() { const d = Math.min(2, window.devicePixelRatio || 1); W = root.clientWidth; H = root.clientHeight; cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); }
  resize(); window.addEventListener('resize', resize);

  function burst(x, y, col, n = 18) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 40 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.7 + Math.random() * 0.4, col }); } }
  function consume() {
    for (const ev of st.events.splice(0)) {
      const en = st.enemies.find((x) => x.id === ev.enemy);
      if (ev.type === 'kill') { const p = proj(ev.x, ev.y); burst(p.sx, p.sy - 30 * p.k, '#fde047', ev.group ? 40 : 22); floats.push({ x: p.sx, y: p.sy - 50 * p.k, txt: `0 ✓  +${ev.pts}${ev.chain > 1 ? '  ×' + ev.chain : ''}`, life: 1.3, col: '#fde047' }); sfx('hit'); buzz(25); }
      else if (ev.type === 'hit' && en) { const p = proj(en.x, en.y); burst(p.sx, p.sy - 30 * p.k, COL[en.val.t] ?? '#fff', 8); }
      else if (ev.type === 'phase') { shake = 0.4; sfx('bighit'); say(t('bt.phase'), 'hint'); }
      else if (ev.type === 'breach') { shake = 0.5; flash.c = 1; anim.hurt = st.t; const p = proj(ev.x, ev.y); floats.push({ x: p.sx, y: p.sy - 60, txt: `−${Math.round(ev.dmg)}`, life: 1.2, col: '#f87171' }); sfx('bighit'); buzz([60, 30, 60]); }
      else if (ev.type === 'wave') { say(t('bt.wavetx', { n: ev.n }), 'hint'); sfx('star'); }
      else if (ev.type === 'pierce') { burst(W / 2, H * 0.5, ZCOL[ev.to], 60); flash.z = 1; cam.x = st.hx; cam.y = st.hy; cam.lx = 0; cam.ly = 0; drawSkills(); say(`${ZSYM[ev.to]} — ${L(ZLAW[ev.to])}`, 'hint'); }
      else if (ev.type === 'spawn' && ev.boss) say(t('bt.boss'), 'bad');
      else if (ev.type === 'over') finish();
    }
  }

  const chip = (e, k) => { const lab = e.lab ?? showVal(e.val), fs = (e.boss ? 24 : 18) * k; g.font = `bold ${fs}px system-ui`; return { lab, w: Math.max((e.boss ? 74 : 46) * k, g.measureText(lab).width + 22 * k), h: (e.boss ? 56 : 40) * k }; };
  const ring = (r, n = 96) => { for (let a = 0; a <= n; a++) { const th = (a / n) * 6.2832, p = proj(Math.cos(th) * r, Math.sin(th) * r); if (a) g.lineTo(p.sx, p.sy); else g.moveTo(p.sx, p.sy); } };
  // un seul ensemble est visible : celui où l'on se trouve (un disque entier à lui seul)
  function ground(now) {
    const sc = S(), z = st.hz, zc = ZCOL[z];
    g.fillStyle = '#060a16'; g.fillRect(-20, -20, W + 40, H + 40);
    g.fillStyle = zc + '14'; g.fillRect(-20, -20, W + 40, H + 40);   // l'ensemble remplit tout l'écran
    g.beginPath(); ring(ZR); g.closePath();
    const c0 = proj(0, 0), gr = g.createRadialGradient(c0.sx, c0.sy, 10, c0.sx, c0.sy, ZR * sc);
    gr.addColorStop(0, zc + '2a'); gr.addColorStop(1, zc + '18'); g.fillStyle = gr; g.fill();
    g.save(); g.beginPath(); ring(ZR); g.closePath(); g.clip();
    g.lineWidth = 1;
    const x0 = Math.floor((cam.x - W / sc / 1.3) / 10) * 10, x1 = cam.x + W / sc / 1.3, y0 = Math.floor((cam.y - 40) / 10) * 10, y1 = cam.y + 40;
    for (let x = x0; x <= x1; x += 10) { const a = proj(x, y0), b = proj(x, y1); g.strokeStyle = x === 0 ? 'rgba(232,121,249,.4)' : 'rgba(150,180,255,.08)'; g.beginPath(); g.moveTo(a.sx, a.sy); g.lineTo(b.sx, b.sy); g.stroke(); }
    for (let y = y0; y <= y1; y += 10) { const a = proj(x0, y), b = proj(x1, y); g.strokeStyle = y === 0 ? 'rgba(96,165,250,.55)' : 'rgba(150,180,255,.08)'; g.lineWidth = y === 0 ? 2 : 1; g.beginPath(); g.moveTo(a.sx, a.sy); g.lineTo(b.sx, b.sy); g.stroke(); }
    // symbole de l'ensemble au sol
    g.fillStyle = zc; g.globalAlpha = 0.16; g.font = `bold ${Math.min(H * 1.1, ZR * sc * 0.6)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ZSYM[z], c0.sx, c0.sy); g.globalAlpha = 1;
    g.restore();
    // la paroi de l'ensemble
    g.strokeStyle = zc; g.shadowColor = zc; g.shadowBlur = 16; g.lineWidth = 3; g.globalAlpha = 0.6 + 0.25 * Math.sin(now / 350);
    g.beginPath(); ring(ZR); g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1; g.lineWidth = 1;
  }
  function drawHeroes(now) {
    const list = team ? st.heroes.map((h, i) => ({ h, i })) : [{ h: st.heroes[0], i: 0 }];
    const moving = Math.hypot(st.vx, st.vy) > 1.2;
    anim.ph = (st.walked * 0.11) % 1;
    const order = list.map((o) => ({ ...o, ox: -st.face * o.i * 3.2, oy: (o.i - (list.length - 1) / 2) * 3.6 }));
    for (const o of order) {
      const p = proj(st.hx + o.ox, st.hy + o.oy), active = !team || o.i === st.hero, h = 92 * p.k;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(p.sx, p.sy, 22 * p.k, 8 * p.k, 0, 0, 6.28); g.fill();
      const casting = st.t - anim.cast < 0.35 && active, hurt = st.t - anim.hurt < 0.4;
      let P;
      if (hurt) P = poseOf('hit', { k: (st.t - anim.hurt) / 0.4 });
      else if (casting) P = poseOf('cast', { k: (st.t - anim.cast) / 0.35 });
      else if (moving) P = poseOf('walk', { ph: (anim.ph + o.i * 0.2) % 1 });
      else if (st.combo >= 3) P = poseOf('dance', { ph: (now / 500) % 1, b: Math.floor(now / 500), style: DANCES[(st.kills >> 3) % DANCES.length] });
      else P = poseOf('idle', { t: now / 1000, seed: o.i });
      drawRig(g, p.sx, p.sy, h, active ? (o.i === 0 ? prof.color || '#93c5fd' : prof.alliesLook[o.i - 1]?.color || prof.teamColor) : '#7c8aa5', P, { outfit: o.i === 0 ? prof.outfit : (prof.alliesLook[o.i - 1]?.outfit ?? {}), quality: 0, glow: casting ? 0.7 : 0, face: st.face });
      if (active && team) { g.fillStyle = '#fde047'; g.beginPath(); g.moveTo(p.sx, p.sy - h - 10); g.lineTo(p.sx - 6, p.sy - h - 20); g.lineTo(p.sx + 6, p.sy - h - 20); g.fill(); }
    }
    // portée + cône de visée (suit le stick droit)
    const hp = proj(st.hx, st.hy), zc = ZCOL[st.hz];
    g.strokeStyle = zc; g.globalAlpha = 0.5; g.lineWidth = 2; g.setLineDash([6, 7]); g.lineDashOffset = -now / 40;
    g.beginPath(); g.ellipse(hp.sx, hp.sy, RANGE * S() * hp.k, RANGE * S() * 0.5, 0, 0, 6.28); g.stroke(); g.setLineDash([]); g.lineWidth = 1; g.globalAlpha = 1;
    g.fillStyle = zc + '38'; g.beginPath(); g.moveTo(hp.sx, hp.sy);
    for (let a = -0.6; a <= 0.601; a += 0.1) { const q = proj(st.hx + Math.cos(st.aim + a) * RANGE, st.hy + Math.sin(st.aim + a) * RANGE); g.lineTo(q.sx, q.sy); }
    g.closePath(); g.fill();
  }
  function drawEnemies(now) {
    const list = st.enemies.filter((e) => (e.zone ?? st.hz) === st.hz).sort((a, b) => a.y - b.y);
    const tg = targetOf(st);
    for (const e of list) {
      const p = proj(e.x, e.y), age = Math.min(1, (st.t - e.born) / 0.45), k = p.k * (0.4 + 0.6 * age), c = chip(e, k), col = COL[e.val.t] ?? '#fff', isT = tg?.id === e.id;
      const same = (e.zone ?? st.hz) === st.hz, d = dist(st, e), inR = d <= RANGE && same, by = p.sy - 36 * k + Math.sin(now / 280 + e.id) * 3 * k;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(p.sx, p.sy, 18 * k, 6 * k, 0, 0, 6.28); g.fill();
      g.globalAlpha = inR ? 1 : same ? 0.7 : 0.4;
      g.fillStyle = 'rgba(8,12,24,.9)'; g.strokeStyle = col; g.lineWidth = isT ? 4 : 2;
      g.beginPath(); g.roundRect(p.sx - c.w / 2, by - c.h / 2, c.w, c.h, c.h / 2); g.fill(); g.stroke();
      if (e.boss) { g.shadowColor = col; g.shadowBlur = 18; g.stroke(); g.shadowBlur = 0; }
      g.fillStyle = '#fff'; g.font = `bold ${(e.boss ? 24 : 18) * k}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.lab, p.sx, by + 1);
      g.globalAlpha = 1;
      if (!same) { g.fillStyle = ZCOL[e.zone]; g.font = `bold ${14 * k}px system-ui`; g.fillText(ZSYM[e.zone], p.sx, by - c.h / 2 - 6); }
      if (e.group) { g.fillStyle = col; g.font = `${10 * k}px system-ui`; g.fillText('≡', p.sx, by - c.h / 2 - 6); }
      if (e.phases.length) { g.fillStyle = col; for (let q = 0; q <= e.phases.length; q++) g.fillRect(p.sx - c.w / 2 + q * 10, by + c.h / 2 + 4, 7, 4); }
      if (isT) { g.strokeStyle = '#fde047'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.arc(p.sx, by, c.h / 2 + 10 + Math.sin(now / 160) * 2, 0, 6.28); g.stroke(); g.setLineDash([]);
        const hp = proj(st.hx, st.hy); g.strokeStyle = 'rgba(253,224,71,.5)'; g.beginPath(); g.moveTo(hp.sx, hp.sy - 40 * hp.k); g.lineTo(p.sx, by); g.stroke(); }
      if (d < 16 && same) { g.fillStyle = 'rgba(248,113,113,.95)'; g.font = `${11 * k}px system-ui`; g.fillText('−' + Math.round(massOf(e.val) * (e.boss ? 1.5 : 1)), p.sx, by - c.h / 2 - 8); }
    }
    // flèches des ennemis hors de l'écran
    for (const e of list) {
      const p = proj(e.x, e.y); if (p.sx > 40 && p.sx < W - 40 && p.sy > 30 && p.sy < H - 30) continue;
      const a = Math.atan2(p.sy - H / 2, p.sx - W / 2), ex = W / 2 + Math.cos(a) * (W / 2 - 22), ey = H / 2 + Math.sin(a) * (H / 2 - 22);
      g.save(); g.translate(Math.max(20, Math.min(W - 20, ex)), Math.max(20, Math.min(H - 20, ey))); g.rotate(a); g.fillStyle = e.boss ? '#ef4444' : (COL[e.val.t] ?? '#fff'); g.globalAlpha = 0.85; g.beginPath(); g.moveTo(10, 0); g.lineTo(-7, -7); g.lineTo(-7, 7); g.fill(); g.restore(); g.globalAlpha = 1;
    }
  }
  function draw(now) {
    g.save(); g.clearRect(0, 0, W, H);
    const sh = shake > 0 ? (Math.random() - 0.5) * 10 * shake : 0; g.translate(sh, sh * 0.5);
    ground(now); drawHeroes(now); drawEnemies(now);
    for (const p of parts) { g.fillStyle = p.col; g.globalAlpha = Math.max(0, p.life); g.fillRect(p.x, p.y, 4, 4); } g.globalAlpha = 1;
    for (const f of floats) { g.globalAlpha = Math.min(1, f.life); g.fillStyle = f.col; g.font = 'bold 20px system-ui'; g.textAlign = 'center'; g.fillText(f.txt, f.x, f.y); } g.globalAlpha = 1;
    if (flash.z > 0) { g.fillStyle = ZCOL[st.hz]; g.globalAlpha = flash.z * 0.45; g.fillRect(-20, 0, W + 40, H); g.globalAlpha = 1; }
    if (flash.c > 0) { g.fillStyle = `rgba(248,113,113,${flash.c * 0.3})`; g.fillRect(-20, 0, W + 40, H); }
    // brume de bord (vignette)
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.65); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = vg; g.fillRect(-20, 0, W + 40, H);
    g.restore();
  }
  // radar : carte de l'arène autour du héros ; le cône jaune est la direction du regard
  const rd = $('bt-radar'), rg = rd.getContext('2d');
  function radar(now) {
    const R = 56, c = 58, sc = R / RADAR_R;
    rg.clearRect(0, 0, 116, 116);
    rg.save(); rg.beginPath(); rg.arc(c, c, R + 1, 0, 6.28); rg.clip();
    rg.fillStyle = 'rgba(6,14,30,.82)'; rg.fillRect(0, 0, 116, 116);
    rg.strokeStyle = 'rgba(96,165,250,.35)'; rg.lineWidth = 1;
    for (const f of [RANGE / RADAR_R, 0.66, 1]) { rg.beginPath(); rg.arc(c, c, R * f - (f === 1 ? 1 : 0), 0, 6.28); rg.stroke(); }
    rg.beginPath(); rg.moveTo(c - R, c); rg.lineTo(c + R, c); rg.moveTo(c, c - R); rg.lineTo(c, c + R); rg.stroke();
    rg.strokeStyle = ZCOL[st.hz]; rg.lineWidth = 2; rg.beginPath(); rg.arc(c - st.hx * sc, c - st.hy * sc, ZR * sc, 0, 6.28); rg.stroke(); rg.lineWidth = 1;
    // visée
    rg.fillStyle = 'rgba(253,224,71,.24)'; rg.beginPath(); rg.moveTo(c, c); rg.arc(c, c, R, st.aim - 0.7, st.aim + 0.7); rg.fill();
    // balayage
    const a = (now / 1200) % 6.283; rg.strokeStyle = 'rgba(74,222,128,.55)'; rg.beginPath(); rg.moveTo(c, c); rg.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R); rg.stroke();
    for (const e of st.enemies) {
      if ((e.zone ?? st.hz) !== st.hz) continue;
      let dx = (e.x - st.hx) * sc, dy = (e.y - st.hy) * sc; const l = Math.hypot(dx, dy); if (l > R - 3) { dx *= (R - 3) / l; dy *= (R - 3) / l; }
      rg.globalAlpha = (e.zone ?? st.hz) === st.hz ? 1 : 0.45;
      const col = e.boss ? '#ef4444' : (COL[e.val.t] ?? '#fff'), pulse = e.boss ? 1 + 0.3 * Math.sin(now / 150) : 1;
      rg.fillStyle = col; rg.beginPath(); rg.arc(c + dx, c + dy, (e.boss ? 4.5 : 3) * pulse, 0, 6.28); rg.fill();
      rg.globalAlpha = 1;
      if (dist(st, e) < 16 && (e.zone ?? st.hz) === st.hz) { rg.strokeStyle = '#f87171'; rg.beginPath(); rg.arc(c + dx, c + dy, 6 + 2 * Math.sin(now / 100), 0, 6.28); rg.stroke(); }
    }
    rg.restore();
    rg.strokeStyle = 'rgba(148,163,184,.7)'; rg.lineWidth = 2; rg.beginPath(); rg.arc(c, c, R + 1, 0, 6.28); rg.stroke();
    rg.save(); rg.translate(c, c); rg.rotate(st.aim); rg.fillStyle = '#fde047'; rg.beginPath(); rg.moveTo(7, 0); rg.lineTo(-5, -5); rg.lineTo(-5, 5); rg.fill(); rg.restore();
  }

  function hud() {
    $('bt-base').style.width = st.base + '%'; $('bt-basetx').textContent = `❤ ${Math.round(st.base)}`;
    $('bt-wave').textContent = `${t('bt.wave')} ${Math.min(st.wave + 1, st.waves)}/${st.waves}`;
    $('bt-score').textContent = `★ ${st.score}`;
    $('bt-combo').textContent = st.combo > 1 ? `🔥 ×${st.combo}` : '';
    $('bt-en').style.width = (st.energy / MAX_ENERGY_B) * 100 + '%'; $('bt-entx').textContent = `⚡ ${st.energy.toFixed(1)}`;
    { const z = $('bt-zone'); z.textContent = ZSYM[st.hz]; z.style.color = ZCOL[st.hz]; z.style.borderColor = ZCOL[st.hz];
      const dc = Math.max(0, st.pCd - st.t); $('bt-pierce').style.setProperty('--cd', Math.min(100, (dc / 3) * 100) + '%'); $('bt-pierce').classList.toggle('noen', st.energy < PIERCE_COST || dc > 0); }
    lastHz = st.hz;
    const h = st.heroes[st.hero];
    for (const id of skillIds()) {
      const b = $('sk-' + id); if (!b) continue;
      const cd = h.cd[id] ?? 0, no = SKILLS[id].cost > st.energy;
      b.classList.toggle('cool', cd > 0); b.classList.toggle('noen', no); b.classList.toggle('hint', id === hintId);
      b.querySelector('.cdv').style.height = cd > 0 ? Math.min(100, (cd / SKILLS[id].cd) * 100) + '%' : '0';
    }
    if (toastUntil && performance.now() > toastUntil) { toastUntil = 0; $('bt-msg').className = 'bt-msg'; }
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!paused) {
      acc += dt; for (let n = 0; acc >= DT && n < 6 && !st.over; n++) { tick(st); acc -= DT; } if (acc > DT * 6) acc = 0;
      consume();
      // caméra : suit le héros, avance dans la direction de visée ; lissage exponentiel indépendant de la fréquence d'images
      const k1 = 1 - Math.exp(-dt * 5), k2 = 1 - Math.exp(-dt * 9), amp = st.aimOn ? 1 : 0.55;
      cam.lx += (Math.cos(st.aim) * 14 * amp - cam.lx) * k1; cam.ly += (Math.sin(st.aim) * 9 * amp - cam.ly) * k1;
      cam.x += (st.hx + cam.lx - cam.x) * k2; cam.y += (st.hy + cam.ly - cam.y) * k2;
      flash.z = Math.max(0, flash.z - dt * 2.5);
      for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt * 1.4; }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
      for (const f of floats) { f.y -= 30 * dt; f.life -= dt; }
      for (let i = floats.length - 1; i >= 0; i--) if (floats[i].life <= 0) floats.splice(i, 1);
      shake = Math.max(0, shake - dt); flash.c = Math.max(0, flash.c - dt * 2);
    }
    draw(now); radar(now); hud();
  }

  function stop() { running = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); window.removeEventListener('resize', resize); }
  function quit() { stop(); openBattleMenu(); }
  function finish() {
    if (ranked) { st.rec.ticks = st.tick; st.rec.claim = { over: st.over, score: st.score, kills: st.kills, base: Math.round(st.base * 100) / 100 }; sfx(st.over === 'win' ? 'win' : 'lose'); setTimeout(() => { stop(); ranked.done(st.rec, st); }, 900); return; }
    const s = starsOf(st), pr = progress(), id = CLASSES[ci].id;
    pr.battle = pr.battle ?? {};
    if (st.over === 'win') pr.battle[id] = { stars: Math.max(s, pr.battle[id]?.stars ?? 0), best: Math.max(st.score, pr.battle[id]?.best ?? 0) };
    { const an = auditBattle(st); pr.sheriff = pr.sheriff ?? { flags: 0, audits: 0 }; pr.sheriff.audits++; pr.sheriff.flags += an.length; st.anoms = an; }
    saveProgress(pr);
    bumpStats((x) => { x.games++; if (st.over === 'win') x.wins++; });
    sfx(st.over === 'win' ? 'win' : 'lose');
    setTimeout(() => {
      stop();
      const body = page(t(st.over === 'win' ? 'bt.win' : 'bt.lose'), `<div class="result ${st.over === 'win' ? 'win' : 'lose'}"><h3>${st.over === 'win' ? stars(s) : ''} ${esc(L(CLASSES[ci].name))}</h3>
        <p>★ ${st.score} · ${esc(t('bt.kills', { n: st.kills }))} · ❤ ${Math.round(st.base)}%${st.hintUsed ? ' · 💡 ' + st.hintUsed : ''}</p>${st.anoms?.length ? `<p class="fine">🤖 ${esc(t('sh.anom'))} ${esc(st.anoms.map((x) => L(x)).join(' '))}</p>` : `<p class="fine">🤖 ${esc(t('sh.ok'))}</p>`}
        <p class="fine">${esc(t(st.over === 'win' ? 'bt.wintx' : 'bt.losetx'))}</p>
        <div class="row"><button id="bt-again" class="primary">${esc(t('puz.again'))}</button>${st.over === 'win' && ci < CLASSES.length - 1 ? `<button id="bt-next" class="ghost">${esc(t('puz.next'))}</button>` : ''}<button id="bt-menu" class="ghost">${esc(t('puz.back'))}</button></div></div>`, 'menu');
      void body;
      $('bt-again').onclick = () => playBattle({ ci, team, role });
      if ($('bt-next')) $('bt-next').onclick = () => briefing(ci + 1, team, role);
      $('bt-menu').onclick = openBattleMenu;
    }, 900);
  }
  $('bt-quit').onclick = () => { if (confirm(t('bt.quitq'))) quit(); };
  drawHeroTabs(); drawSkills();
  show('battle');
  resize();
  say(t('bt.go'), 'hint');
  last = performance.now(); raf = requestAnimationFrame(loop);
  void getLang;
}
