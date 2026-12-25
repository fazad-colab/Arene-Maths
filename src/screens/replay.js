// Replay d'une partie : on revoit chaque coup avec sa preuve et l'état de chaque combattant.
import { t } from '../i18n.js';
import { $, esc, T, page, show } from '../util.js';
import { getHistory } from '../store.js';
import { createArena } from '../arena.js';
import { unpackFighters } from '../snap.js';

export function openHistory() {
  const h = getHistory();
  const body = page(t('hist.title'),
    h.length ? h.map((r, i) => `<button class="item" data-i="${i}"><span><b>${esc(r.title)}</b><br><small>${esc(r.date)} · ${r.steps.length} ${esc(t('hist.moves'))}</small></span><span class="st">${esc(r.result)}</span></button>`).join('')
      : `<p class="fine left">${esc(t('hist.empty'))}</p>`, 'menu');
  body.onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (b) openReplay(h[Number(b.dataset.i)], openHistory);
  };
}

export function openReplay(rec, back) {
  let k = 0, timer = null, arena = null;
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  const stopAll = () => { stop(); arena?.stop(); };
  const n = rec.steps.length;
  if (!n) { page(t('hist.title'), `<p class="fine left">${esc(t('hist.empty'))}</p>`, 'menu'); return; }
  page(rec.title, `<div class="pz"><div class="pz-left"><div class="arena-wrap pz-arena"><canvas id="rp-canvas"></canvas></div></div><div class="pz-right">
    <div class="row"><button id="rp-prev" class="ghost">◀</button><button id="rp-play" class="primary">▶</button><button id="rp-next" class="ghost">▶|</button></div>
    <input id="rp-range" type="range" min="0" max="${n - 1}" value="0">
    <div id="rp-step" class="fine"></div><div id="rp-snap"></div><div id="rp-entry"></div></div></div>`, 'menu', stopAll);
  $('page-back').onclick = () => { stopAll(); if (back) back(); else show('menu'); };
  arena = createArena($('rp-canvas'));
  arena.start();

  function draw() {
    const s = rec.steps[k];
    $('rp-range').value = k;
    if (s.fs) {
      const fs = unpackFighters(s.fs);
      const left = fs.find((f) => f.team === 0 && f.alive) ?? fs.find((f) => f.team === 0), right = fs.find((f) => f.team === 1 && f.alive) ?? fs.find((f) => f.team === 1);
      if (left && right) arena.set({ fighters: fs }, { leftId: left.id, rightId: right.id, curId: null, canPick: false, pickId: left.id });
    }
    $('rp-step').textContent = `${k + 1} / ${n}`;
    $('rp-snap').innerHTML = s.snap.map((f) => `<div class="mini ${f.team ? 'foe' : 'ally'} ${f.alive ? '' : 'dead'}">
      <div class="hd"><span class="nm">${esc(f.n)} <span class="badge ${f.S}">${esc(f.sym)}</span></span><span>${f.pv.toFixed(1)} PV</span></div>
      <div class="bar"><i style="width:${Math.max(0, f.pv)}%"></i></div>
      <div class="g">${T('g(x)=' + f.g)}</div><div class="dom">${T('D=' + f.d)}</div></div>`).join('');
    $('rp-entry').innerHTML = `<div class="entry ${s.cls}"><div class="t">${esc(s.title)}</div>${s.lines.map((l) => `<div class="l ${l.law ? 'law' : ''}">${esc(l.txt)}</div>${l.tex ? `<div class="tx">${T(l.tex)}</div>` : ''}`).join('')}</div>`;
  }
  $('rp-prev').onclick = () => { stop(); k = Math.max(0, k - 1); draw(); };
  $('rp-next').onclick = () => { stop(); k = Math.min(n - 1, k + 1); draw(); };
  $('rp-range').oninput = () => { stop(); k = Number($('rp-range').value); draw(); };
  $('rp-play').onclick = () => {
    if (timer) { stop(); $('rp-play').textContent = '▶'; return; }
    if (k >= n - 1) k = 0;
    $('rp-play').textContent = '❚❚';
    timer = setInterval(() => { if (k >= n - 1) { stop(); $('rp-play').textContent = '▶'; return; } k++; draw(); }, 1800);
    draw();
  };
  draw();
}
