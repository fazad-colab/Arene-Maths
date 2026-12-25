// Puzzles, tutoriel et défi du jour.
import { PUZZLES, kindOf, goalReport, dailyMain, puzzleStart, puzzleMove, puzzleFinish, puzzleStars, todayKey, goalText, ME, FOE } from '../engine/puzzles.js';
import { CARDS, byId, pvF } from '../engine/game.js';
import { t, L, getLang, cardName, cardLaw } from '../i18n.js';
import { $, esc, T, page, show, fighterHTML, chipHTML, paramLabel, stars, dialog, impactHTML } from '../util.js';
import { progress, saveProgress, bumpStats, discover, stats, getProfile } from '../store.js';
import { CLASSES, classIndex, classById, xpFrom, rankOf } from '../classes.js';
import { openTrials } from './trials.js';
import { sfx, feedback, buzz } from '../fx.js';
import { createArena } from '../arena.js';
import { contains } from '../engine/intervals.js';

const PTS = [-10, -5, -3, -2, -1, -0.5, 0, 0.5, 1, 2, 3, 5, 10];
let curArena = null;

const TUTOS = PUZZLES.filter((p) => p.tuto);
const REGULAR = PUZZLES.filter((p) => !p.tuto);
const KIND_ICO = { attack: '⚔️', defense: '🛡️', repair: '🔧', sets: 'ℝℂ', series: 'Σ' };
const myCls = () => classIndex(getProfile().cls);
const xpNow = () => xpFrom(progress(), stats());

function streakOf(pr) {
  let n = 0;
  const d = new Date();
  const key = (x) => todayKey(x);
  const done = (k) => { const e = pr.daily[k]; return e && (e.stars > 0 || e.dom || e.ser); };
  if (!done(key(d))) d.setDate(d.getDate() - 1);
  while (done(key(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function rankBanner() {
  const xp = xpNow(), r = rankOf(xp), c = classById(getProfile().cls);
  return `<div class="rank-banner"><span class="rk-ico">${r.rank.ico}</span><div class="rk-main"><b>${esc(L(r.rank.name))}</b> · ${esc(L(c.name))} · ${xp} XP
    <div class="bar"><i style="width:${r.pct}%"></i></div><small>${r.next ? esc(t('rk.next', { n: r.toNext, r: L(r.next.name) })) : esc(t('rk.max'))}</small></div></div>`;
}

const tile = (p, i, pr, mine) => {
  const k = kindOf(p), n = pr.puzzles[p.id] ?? 0;
  return `<button class="tile ${n ? 'done' : ''} ${p.cls > mine ? 'far' : ''}" data-p="${p.id}"><span class="ti-k">${KIND_ICO[k]}</span><span class="ti-t">${esc(L(p.title))}</span><span class="st">${n ? stars(n) : '☆☆☆'}</span></button>`;
};

export function openPuzzleList() {
  const pr = progress(), mine = myCls();
  const d = pr.daily[todayKey()];
  const groups = CLASSES.map((c, ci) => {
    const list = REGULAR.filter((p) => p.cls === ci);
    if (!list.length) return '';
    const got = list.reduce((a, p) => a + (pr.puzzles[p.id] ? 1 : 0), 0);
    return `<h3 class="cls-h ${ci === mine ? 'mine' : ''}">${esc(L(c.name))} <small>${got}/${list.length}${ci === mine ? ' · ' + esc(t('cls.yours')) : ''}</small></h3><div class="tiles">${list.map((p, i) => tile(p, i, pr, mine)).join('')}</div>`;
  }).join('');
  const body = page(t('puz.title'),
    `${rankBanner()}
     <div class="hubs">
       <button class="hub-b" data-daily="1"><span>📅</span><b>${esc(t('puz.daily'))}</b><small>🔥 ${streakOf(pr)} · ${d ? stars(d.stars ?? 0) : '☆☆☆'}</small></button>
       <button class="hub-b" data-laws="1"><span>📖</span><b>${esc(t('laws.title'))}</b><small>${TUTOS.filter((x) => pr.puzzles[x.id]).length}/${TUTOS.length}</small></button>
       <button class="hub-b" data-tr="domain"><span>🎯</span><b>${esc(t('tr.domain'))}</b><small>${esc(t('tr.train'))}</small></button>
       <button class="hub-b" data-tr="series"><span>Σ</span><b>${esc(t('tr.series'))}</b><small>${esc(t('tr.train'))}</small></button>
     </div>
     <p class="fine left">${esc(t('puz.sub'))} ${esc(t('cls.far'))}</p>${groups}`, 'menu');
  body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.daily) return openDailyHub();
    if (b.dataset.laws) return openTuto(true);
    if (b.dataset.tr) return openTrials(b.dataset.tr, { back: openPuzzleList });
    const p = PUZZLES.find((x) => x.id === b.dataset.p);
    if (p) playPuzzle(p, { back: openPuzzleList });
  };
}

// Parcours des lois : chaque nœud est une leçon qui découvre une loi
export function openTuto(path = false) {
  const pr = progress();
  if (!path) return playPuzzle(TUTOS.find((x) => !pr.puzzles[x.id]) ?? TUTOS[0], { back: () => openTuto(true) });
  const firstOpen = TUTOS.findIndex((x) => !pr.puzzles[x.id]);
  const body = page(t('laws.title'), `<p class="fine left">${esc(t('laws.sub'))}</p><div class="path">${TUTOS.map((p, i) => {
    const n = pr.puzzles[p.id] ?? 0;
    return `<button class="node ${n ? 'done' : i === firstOpen ? 'cur' : ''}" data-p="${p.id}"><span class="nd">${n ? '✓' : i + 1}</span><span class="nt"><b>${esc(L(p.title))}</b><small>${esc(L(classById(CLASSES[p.cls].id).name))} · ${KIND_ICO[kindOf(p)]}</small></span><span class="st">${n ? stars(n) : ''}</span></button>`;
  }).join('')}</div>`, 'menu');
  body.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) playPuzzle(TUTOS.find((x) => x.id === b.dataset.p), { back: () => openTuto(true) }); };
}

// Défi du jour : trois épreuves
export function openDailyHub() {
  const pr = progress(), k = todayKey(), d = pr.daily[k] ?? {};
  const main = dailyMain(k), kind = kindOf(main);
  const row = (id, ico, title, sub, ok) => `<button class="item daily-i" data-d="${id}"><span>${ico} <b>${esc(title)}</b><br><small>${esc(sub)}</small></span><span class="st">${ok}</span></button>`;
  const all = (d.stars ?? 0) > 0 && d.dom && d.ser;
  const body = page(t('puz.daily'), `${rankBanner()}
    <p class="fine left">🔥 ${esc(t('daily.streak', { n: streakOf(pr) }))} · ${esc(t('daily.sub'))}</p>
    ${row('main', KIND_ICO[kind], t('daily.main'), L(main.title), d.stars ? stars(d.stars) : '☆☆☆')}
    ${row('domain', '🎯', t('tr.domain'), t('daily.trial'), d.dom ? '✅' : '▫️')}
    ${row('series', 'Σ', t('tr.series'), t('daily.trial'), d.ser ? '✅' : '▫️')}
    <div class="goal">${all ? '🏆 ' + esc(t('daily.all')) : esc(t('daily.bonus'))}</div>`, 'menu');
  body.onclick = (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    if (b.dataset.d === 'main') playPuzzle(main, { back: openDailyHub, daily: true });
    else openTrials(b.dataset.d, { daily: true, back: openDailyHub });
  };
}
export const openDaily = openDailyHub;

export function playPuzzle(p, { back, daily = false, autodemo = false }) {
  let st0 = puzzleStart(p), st = st0, moves = [], states = [st0];
  let card = null, param = null, on = 'foe', hint = false, done = false, lastImpact = '', demoUsed = false, demoing = false;

  let pending = 0;
  const arena = () => curArena;
  // l'arène 2D montre l'état courant ; l'état visuel suit après l'impact quand un coup vient d'être joué
  function arenaSet() { curArena?.set(st, { leftId: ME, rightId: FOE, curId: ME, canPick: false, pickId: ME }); }
  const dmgOf = (m) => { const r = puzzleMove(st, m); return r.result.illegal ? null : r; };

  function draw() {
    const used = moves.length;
    const me = byId(st, ME), foe = byId(st, FOE);
    const hand = p.allowed.map((id) => {
      let tag = '';
      const c = CARDS[id];
      if (!done && used < p.maxMoves && ['compose', 'threshold', 'deriv', 'integral', 'inverse', 'powser'].includes(c.type)) {
        const r = dmgOf({ card: id, on, param: c.param ? c.param.def : undefined });
        const tg = on === 'foe' ? foe : me;
        if (r && r.result.ok) { const d = pvF(tg) - pvF(byId(r.state, tg.id)); if (Math.abs(d) >= 0.5) tag = `<span class="dmg ${d < 0 ? 'heal' : ''}">${d < 0 ? '+' : '−'}${Math.abs(d).toFixed(0)}</span>`; }
        else if (r) tag = '<span class="no">✕</span>';
      }
      return chipHTML(id, '', { on: card === id, off: done || used >= p.maxMoves, tag }).replace('<span class="c"></span>', '');
    }).join('');
    let det = '';
    if (card) {
      const c = CARDS[card];
      det = `<div class="card-detail"><div>${esc(cardLaw(card))}</div>${c.param ? `<div class="prm"><span>${T(c.param.name + '=')}</span><input type="range" id="pz-prm" min="${c.param.min}" max="${c.param.max}" step="${c.param.step}" value="${param}"><b id="pz-prm-v">${esc(paramLabel(c, param))}</b></div>` : ''}</div>`;
    }
    let prev = '';
    if (card && !done && used < p.maxMoves) {
      const r = dmgOf({ card, on, param });
      const tg = on === 'foe' ? foe : me;
      if (r && !r.result.ok) prev = `<span class="bad">${esc(r.result.reason ?? '')}</span>`;
      else if (r) {
        const d = pvF(tg) - pvF(byId(r.state, tg.id));
        prev = r.result.blocked ? esc(t('puz.blocked')) : `${esc(tg.name)} : ${pvF(tg).toFixed(1)} → ${pvF(byId(r.state, tg.id)).toFixed(1)} PV`;
        void d;
      }
    }
    arenaSet();
    $('pz-main').innerHTML = `
      <div class="goal"><span class="kbadge">${KIND_ICO[kindOf(p)]} ${esc(t('kind.' + kindOf(p)))}</span> <span class="kbadge">${esc(L(classById(CLASSES[p.cls ?? 0].id).name))}</span><br><b>${esc(L(p.title))}</b><br>${esc(L(p.intro))}</div>
      <div class="goal"><b>${esc(t('puz.goal'))}</b> ${esc(goalText(p.goal, getLang()))} · <b>${esc(t('puz.moves'))}</b> ${used}/${p.maxMoves}</div>
      <div class="team">${fighterHTML(foe, { foe: true, showEnergy: false, sel: on === 'foe' })}${fighterHTML(me, { foe: false, showEnergy: false, sel: on === 'me' })}</div>
      ${lastImpact ? `<div class="impact">${lastImpact}</div>` : ''}
      ${done ? '' : `<div class="seg"><button data-on="foe" class="${on === 'foe' ? 'sel' : ''}">${esc(t('puz.onfoe'))}</button><button data-on="me" class="${on === 'me' ? 'sel' : ''}">${esc(t('puz.onme'))}</button></div>
      <div class="hand">${hand}</div>${det}<div class="prev">${prev}</div>
      <div class="row"><button id="pz-play" class="primary" ${card && used < p.maxMoves ? '' : 'disabled'}>${esc(t('puz.play'))}</button><button id="pz-undo" class="ghost" ${used ? '' : 'disabled'}>${esc(t('puz.undo'))}</button><button id="pz-reset" class="ghost">${esc(t('puz.reset'))}</button></div>
      <div class="row"><button id="pz-demo" class="ghost">👁 ${esc(t('puz.demo'))}</button><button id="pz-hint" class="ghost">${esc(t('puz.hint'))}</button><button id="pz-end" class="ghost" ${used ? '' : 'disabled'}>${esc(t('puz.finish'))}</button></div>
      <div id="pz-hinttxt" class="goal ${hint ? '' : 'hidden'}">${esc(L(p.hint))}</div>`}
      <div id="pz-result"></div>`;
    wire();
  }

  function applyMove(m) {
      const res = puzzleMove(st, m);
      if (res.result.illegal) return;
      discover(m.card);
      feedback(res.result);
      {
        const tgId = m.on === 'foe' ? FOE : ME, bT = byId(st, tgId), aT = byId(res.state, tgId);
        const removed = PTS.filter((x) => contains(bT.D, x) && !contains(aT.D, x));
        const fell = [bT, byId(st, ME)].filter((b, i, a) => a.indexOf(b) === i).filter((b) => byId(res.state, b.id).x0 !== b.x0).map((b) => ({ id: b.id, from: b.x0 }));
        pending = arena().play({ actorId: ME, targetId: tgId, removed, dPV: res.result.dPV ?? pvF(bT) - pvF(aT), fell, rupture: !!res.result.rupture, text: cardName(m.card) });
      }
      moves.push(m); st = res.state; states.push(st);
      lastImpact = res.result.impact ? impactHTML(res.result.impact, byId(st, res.result.impact.target)?.name ?? '') : '';
      if (!res.result.ok) bumpStats((s) => { s.fails[`puzzle:${p.id}`] = (s.fails[`puzzle:${p.id}`] ?? 0) + 1; });
      card = null; param = null;
      if (moves.length >= p.maxMoves) finish(); else draw();
      arenaSet(true);
  }

  function demo() {
    if (demoing || done) return;
    demoing = true; demoUsed = true; hint = true;
    st = st0; moves = []; states = [st0]; card = null; lastImpact = ''; draw();
    let k = 0;
    const step = () => {
      if (done || !$('pz-main')) { demoing = false; return; }
      const m = p.solution[k++];
      if (!m) { demoing = false; return; }
      card = m.card; param = m.param ?? (CARDS[m.card].param ? CARDS[m.card].param.def : null); on = m.on; draw();
      setTimeout(() => { if (!$('pz-main')) return; applyMove({ card: m.card, param: m.param, on: m.on }); setTimeout(step, 2600); }, 1400);
    };
    setTimeout(step, 500);
  }

  function wire() {
    const body = $('pz-main');
    body.querySelectorAll('.seg button').forEach((b) => { b.onclick = () => { on = b.dataset.on; draw(); }; });
    body.querySelectorAll('[data-card]').forEach((b) => {
      b.onclick = () => {
        if (done || moves.length >= p.maxMoves) return;
        const id = b.dataset.card;
        card = card === id ? null : id;
        param = card && CARDS[card].param ? CARDS[card].param.def : null;
        if (card && CARDS[card].selfOnly) on = 'me';
        sfx('click'); draw();
      };
    });
    const r = $('pz-prm');
    if (r) r.oninput = () => { param = Number(r.value); $('pz-prm-v').textContent = paramLabel(CARDS[card], param); };
    if (r) r.onchange = draw;
    const q = (id) => $(id);
    if (q('pz-play')) q('pz-play').onclick = () => applyMove({ card, param: param ?? undefined, on });
    if (q('pz-demo')) q('pz-demo').onclick = demo;
    if (q('pz-undo')) q('pz-undo').onclick = () => { moves.pop(); states.pop(); st = states[states.length - 1]; card = null; lastImpact = ''; draw(); };
    if (q('pz-reset')) q('pz-reset').onclick = () => { st = st0; moves = []; states = [st0]; card = null; lastImpact = ''; draw(); };
    if (q('pz-hint')) q('pz-hint').onclick = () => { hint = true; $('pz-hinttxt').classList.remove('hidden'); };
    if (q('pz-end')) q('pz-end').onclick = finish;
  }

  function finish() {
    done = true;
    const res = puzzleFinish(p, st);
    const win = res.win;
    const rep = win ? [] : goalReport(p.goal, st, getLang());
    draw();
    let starsN = 0;
    const xp0 = xpNow();
    if (win) {
      starsN = puzzleStars(p, moves.length, hint || demoUsed);
      const pr = progress();
      if (daily) { const o = pr.daily[todayKey()] ?? {}; pr.daily[todayKey()] = { ...o, stars: Math.max(starsN, o.stars ?? 0) }; }
      else pr.puzzles[p.id] = Math.max(starsN, pr.puzzles[p.id] ?? 0);
      pr.tuto = TUTOS.every((x) => pr.puzzles[x.id]);
      saveProgress(pr);
      sfx('win'); buzz([40, 30, 80]);
    } else { sfx('lose'); buzz([80, 40, 80]); }
    const logs = res.log.map((l) => `<div class="entry ${l.result && !l.result.ok ? 'fail' : ''}"><div class="t">${esc(l.title)}</div>${l.result?.impact ? `<div class="impact">${impactHTML(l.result.impact, byId(st, l.result.impact.target)?.name ?? '')}</div>` : ''}${(l.result ? l.result.proof : l.lines ?? []).map((x) => `<div class="l ${x.law ? 'law' : ''}">${esc(x.txt)}</div>${x.tex ? `<div class="tx">${T(x.tex)}</div>` : ''}`).join('')}</div>`).join('');
    const list = daily ? [] : p.tuto ? TUTOS : REGULAR;
    const idx = list.findIndex((x) => x.id === p.id);
    const next = win && idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    $('pz-result').innerHTML = `<div class="result ${win ? 'win' : 'lose'}"><h3>${esc(win ? t('puz.win') : t('puz.lose'))} ${win ? stars(starsN) : ''}</h3>
      ${win ? `<div class="law-card">📜 <b>${esc(t('laws.found'))}</b><p>${esc(L(p.explain))}</p></div><p class="xpgain">+${xpNow() - xp0} XP${rankOf(xpNow()).rank.name !== rankOf(xp0).rank.name ? ' · 🎉 ' + esc(t('rk.up', { r: L(rankOf(xpNow()).rank.name) })) : ''}</p>` : `<p><b>${esc(t(rep.some((r) => r.ok) ? 'puz.almost' : 'puz.tryagain2'))}</b></p>${rep.map((r) => `<div class="rep ${r.ok ? 'ok' : 'ko'}">${r.ok ? '✓' : '✗'} ${esc(r.txt)}</div>`).join('')}<p class="fine">${esc(L(p.hint))}</p>${p.solution ? `<button id="pz-show" class="ghost">👁 ${esc(t('puz.demo'))}</button>` : ''}`}
      ${logs}
      <div class="row"><button id="pz-again" class="primary">${esc(t('puz.again'))}</button>${next ? `<button id="pz-next" class="ghost">${esc(t('puz.next'))}</button>` : ''}<button id="pz-back" class="ghost">${esc(t('puz.back'))}</button></div></div>`;
    if ($('pz-show')) $('pz-show').onclick = () => playPuzzle(p, { back, daily, autodemo: true });
    $('pz-again').onclick = () => playPuzzle(p, { back, daily });
    if (next) $('pz-next').onclick = () => playPuzzle(next, { back, daily });
    $('pz-back').onclick = back;
    $('pz-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  curArena?.stop();
  page(L(p.title), '<div class="pz"><div class="pz-left"><div class="arena-wrap pz-arena"><canvas id="pz-canvas"></canvas></div></div><div class="pz-right" id="pz-main"></div></div>', 'menu', () => curArena?.stop());
  $('page-back').onclick = () => { curArena?.stop(); if (back) back(); else show('menu'); };
  curArena = createArena($('pz-canvas'));
  curArena.start();
  draw();
  if (autodemo) demo();
  void dialog;
}
