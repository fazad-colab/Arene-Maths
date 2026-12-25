// Mode Contre-exemple : trouver le x qui contredit un énoncé, puis l'hypothèse qui manque.
import { CLAIMS, pickClaims, holdsAt, findCounterexample, gradeHypothesis, bestHypothesis, parseReal, parseComplex, evReal } from '../engine/counter.js';
import { LEVELS, seriesNature } from '../engine/game.js';
import { ev } from '../engine/ast.js';
import { t, L } from '../i18n.js';
import { $, esc, T, page, show, stars } from '../util.js';
import { progress, saveProgress, bumpStats } from '../store.js';
import { sfx, buzz } from '../fx.js';
import { makeRng } from '../ai.js';

const N_CLAIMS = 8, SECONDS = 60;
const fmt = (v) => String(parseFloat(Number(v).toPrecision(5)));
const fmtC = (z) => (Array.isArray(z) ? (Math.abs(z[1]) < 1e-9 ? fmt(z[0]) : `${fmt(z[0])}${z[1] < 0 ? '−' : '+'}${fmt(Math.abs(z[1]))}i`) : fmt(z));
const showX = (c, x) => (c.dom === 'C' ? fmtC(x) : fmt(x));
const sideTxt = (v, undef) => (undef && !Number.isFinite(Array.isArray(v) ? v[0] : v) ? t('cx.undef') : fmtC(v));

export function openCounter() {
  const body = page(t('cx.title'), `
    <p class="fine left">${esc(t('cx.intro'))}</p>
    <label class="field">${esc(t('setup.level'))}<select id="cx-level">${LEVELS.map((l, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${esc(t('lvl.' + i))}</option>`).join('')}</select></label>
    <p class="fine left">${esc(t('cx.best', { n: progress().counter.best }))}</p>
    <button id="cx-go" class="primary">${esc(t('cx.start'))}</button>`, 'menu');
  $('cx-go').onclick = () => run(Number($('cx-level').value));
  void body;
}

function run(level) {
  const claims = pickClaims(level, N_CLAIMS, makeRng(Date.now() & 0xffffffff));
  let i = 0, score = 0, max = 0, timer = null, left = SECONDS;
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  const quit = () => { stop(); openCounter(); };

  function next() {
    stop();
    if (i >= claims.length) return end();
    claim(claims[i]);
  }

  function end() {
    const pct = max ? Math.round((100 * score) / max) : 0;
    const st = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
    const pr = progress();
    pr.counter = { best: Math.max(pr.counter.best ?? 0, pct), plays: (pr.counter.plays ?? 0) + 1 };
    saveProgress(pr);
    sfx(st >= 1 ? 'win' : 'lose'); buzz(80);
    page(t('cx.title'), `<div class="result ${st ? 'win' : 'lose'}"><h3>${esc(t('cx.final'))}</h3><p class="big">${score}/${max} · ${pct}% ${stars(st)}</p>
      <div class="row"><button id="cx-again" class="primary">${esc(t('puz.again'))}</button><button id="cx-back" class="ghost">${esc(t('puz.back'))}</button></div></div>`, 'menu');
    $('cx-again').onclick = openCounter;
    $('cx-back').onclick = () => show('menu');
  }

  function claim(c) {
    let pts = 0, attempts = 0, phase = 'choose';
    const maxPts = c.type === 'series' ? 2 : c.truth ? 2 : 3;
    max += maxPts;
    left = SECONDS;
    const head = () => `<div class="topline"><span>${esc(t('cx.claim', { i: i + 1, n: claims.length }))}</span><span>${esc(t('cx.score', { s: score }))}</span><span id="cx-time" class="tm">${left}s</span></div>
      <div class="claim"><div class="ctext">${esc(L(c.text))}</div><div class="ctex">${T(c.tex)}</div>${c.dom === 'C' ? `<div class="fine">${esc(t('cx.complex'))}</div>` : ''}</div>`;
    const area = (html) => { $('cx-area').innerHTML = html; };

    function revealLoss(msg) {
      stop();
      bumpStats((s) => { s.fails[`counter:${c.id}`] = (s.fails[`counter:${c.id}`] ?? 0) + 1; });
      sfx('fail');
      const ce = findCounterexample(c);
      let info = '';
      if (c.type === 'series') info = ce ? esc(t('cx.aiseries', { u: ce.label })) : '';
      else if (ce !== null) { const h = holdsAt(c, ce); info = esc(t('cx.ai', { x: showX(c, ce), l: sideTxt(h.l, h.undef), r: sideTxt(h.r, h.undef) })); }
      else info = esc(t('cx.istrue'));
      finishClaim(`${msg ? `<p>${esc(msg)}</p>` : ''}<p>${info}</p>`);
    }
    function finishClaim(extra) {
      stop();
      score += pts;
      area(`<div class="result ${pts >= maxPts ? 'win' : pts > 0 ? '' : 'lose'}">${extra}<p><b>+${pts}</b> / ${maxPts}</p><button id="cx-next" class="primary">${esc(t('puz.next'))}</button></div>`);
      $('cx-next').onclick = () => { i++; next(); };
      $('cx-quit').classList.remove('hidden');
    }
    function hypStep() {
      phase = 'hyp';
      area(`<div class="result win"><p>${esc(t('cx.found'))}</p></div><p><b>${esc(t('cx.hyp'))}</b></p>
        <div class="hyps">${c.hyps.map((h) => `<button class="item" data-h="${h.id}">${T(h.tex)}</button>`).join('')}</div>`);
      document.querySelectorAll('[data-h]').forEach((b) => {
        b.onclick = () => {
          stop();
          const g = gradeHypothesis(c, b.dataset.h);
          pts += g.score;
          let msg;
          if (!g.valid) {
            const bad = g.bad;
            const h = holdsAt(c, bad);
            msg = t('cx.hypbad', { x: showX(c, bad), l: sideTxt(h.l, h.undef), r: sideTxt(h.r, h.undef) });
            bumpStats((s) => { s.fails[`hyp:${c.id}`] = (s.fails[`hyp:${c.id}`] ?? 0) + 1; });
            sfx('fail');
          } else if (g.optimal) { msg = t('cx.hypopt'); sfx('win'); }
          else { msg = t('cx.hypok'); sfx('star'); }
          const bestH = c.hyps.find((h) => h.id === g.best);
          finishClaim(`<p>${esc(msg)}</p><p>${esc(t('cx.best1'))} ${bestH ? T(bestH.tex) : ''}</p>`);
        };
      });
    }
    function gotCounterexample() {
      pts += 2; sfx('star');
      if (c.type === 'eq' && c.hyps?.length) hypStep();
      else finishClaim(`<p>${esc(t('cx.found'))}</p>`);
    }

    function falsePhase() {
      phase = 'false';
      if (c.type === 'series') {
        area(`<p><b>${esc(t('cx.pickseq'))}</b></p><div class="hyps">${c.candidates.map((k, j) => `<button class="item" data-s="${j}">${esc(k.label)}</button>`).join('')}</div>
          <button id="cx-give" class="ghost">${esc(t('cx.giveup'))}</button>`);
        document.querySelectorAll('[data-s]').forEach((b) => {
          b.onclick = () => {
            const k = c.candidates[Number(b.dataset.s)];
            if (c.isCounter(k)) { stop(); gotCounterexample(); return; }
            attempts++;
            const nat = seriesNature(k);
            $('cx-msg').textContent = t('cx.notce_series', { u: k.label, nat: nat.conv ? t('cx.converges') : t('cx.diverges') });
            sfx('fail');
            if (attempts >= 3) revealLoss('');
          };
        });
      } else {
        area(`<p><b>${esc(t(c.dom === 'C' ? 'cx.enterC' : 'cx.enterR'))}</b></p>
          <div class="row"><input id="cx-x" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${c.dom === 'C' ? '1-2i' : '-3'}"><button id="cx-try" class="primary">${esc(t('cx.try'))}</button></div>
          <button id="cx-give" class="ghost">${esc(t('cx.giveup'))}</button>`);
        const tryIt = () => {
          let x;
          try { x = c.dom === 'C' ? parseComplex($('cx-x').value) : parseReal($('cx-x').value); } catch (e) { $('cx-msg').textContent = e.message; return; }
          const h = holdsAt(c, x);
          if (h.kind === 'counter') { stop(); $('cx-msg').textContent = ''; gotCounterexample(); return; }
          attempts++;
          sfx('fail');
          $('cx-msg').textContent = h.kind === 'vacuous' ? t('cx.vacuous', { x: showX(c, x) }) : t('cx.notce', { x: showX(c, x), l: fmtC(h.l), r: fmtC(h.r) });
          if (attempts >= 3) revealLoss(t('cx.toomany'));
        };
        $('cx-try').onclick = tryIt;
        $('cx-x').onkeydown = (e) => { if (e.key === 'Enter') tryIt(); };
      }
      $('cx-give').onclick = () => revealLoss('');
    }

    page(t('cx.title'), `${head()}<div id="cx-area"></div><div id="cx-msg" class="bad"></div><button id="cx-quit" class="ghost small">${esc(t('puz.back'))}</button>`, 'menu', stop);
    $('cx-quit').onclick = quit;
    area(`<p><b>${esc(t('cx.q'))}</b></p><div class="row"><button id="cx-true" class="primary">${esc(t('cx.true'))}</button><button id="cx-false" class="primary">${esc(t('cx.false'))}</button></div>`);
    $('cx-true').onclick = () => {
      stop();
      if (c.truth) { pts += 2; sfx('win'); finishClaim(`<p>${esc(t('cx.trueok'))}</p>`); }
      else revealLoss(t('cx.truebad'));
    };
    $('cx-false').onclick = () => falsePhase();
    timer = setInterval(() => {
      left--;
      const el = $('cx-time');
      if (el) el.textContent = `${Math.max(0, left)}s`;
      if (left <= 0) { stop(); revealLoss(t('cx.timeup')); }
    }, 1000);
    void phase; void bestHypothesis; void evReal; void ev; void CLAIMS;
  }
  next();
}
