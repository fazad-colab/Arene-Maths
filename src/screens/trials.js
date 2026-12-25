// Épreuves éclair : « Domaine éclair » (quel est le domaine ?) et « Série éclair » (converge ou diverge ?).
import { trialSet } from '../engine/trials.js';
import { makeRng } from '../ai.js';
import { todayKey } from '../engine/puzzles.js';
import { t, L } from '../i18n.js';
import { $, esc, T, page } from '../util.js';
import { progress, saveProgress } from '../store.js';
import { sfx, buzz } from '../fx.js';

const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// kind : 'domain' | 'series' ; daily : 3 questions fixes du jour ; sinon entraînement libre (5 questions au hasard)
export function openTrials(kind, { daily = false, back }) {
  const date = todayKey();
  const rng = makeRng(daily ? hashStr(`${kind}${date}`) : (Date.now() & 0xffffff) + 7);
  const qs = trialSet(kind, daily ? 3 : 5, rng);
  let i = 0, ok = 0, combo = 0, xp = 0, answered = false;
  const body = page(t(kind === 'domain' ? 'tr.domain' : 'tr.series'), '<div id="tr-main"></div>', 'menu', null);
  void body;
  $('page-back').onclick = () => back();

  function draw() {
    const q = qs[i];
    const head = `<div class="goal"><b>${esc(t(kind === 'domain' ? 'tr.domain' : 'tr.series'))}</b> · ${i + 1}/${qs.length} · ${'🔥'.repeat(Math.min(combo, 5))}</div>`;
    let ask, opts;
    if (kind === 'domain') {
      ask = `<div class="tr-q">${T(q.tex)}<p>${esc(t('tr.domq'))}</p></div>`;
      opts = q.options.map((o, k) => `<button class="tr-opt" data-k="${k}">${T(o)}</button>`).join('');
    } else {
      ask = `<div class="tr-q">${T(q.tex)}<p>${esc(t('tr.serq'))}</p></div>`;
      opts = `<button class="tr-opt" data-k="conv">✅ ${esc(t('tr.conv'))}</button><button class="tr-opt" data-k="div">❌ ${esc(t('tr.div'))}</button>`;
    }
    $('tr-main').innerHTML = `${head}${ask}<div class="tr-opts ${kind}">${opts}</div><div id="tr-fb"></div>`;
    answered = false;
    $('tr-main').querySelectorAll('.tr-opt').forEach((b) => {
      b.onclick = () => {
        if (answered) return;
        answered = true;
        const k = b.dataset.k;
        const good = kind === 'domain' ? q.options[Number(k)] === q.answer : k === q.answer;
        $('tr-main').querySelectorAll('.tr-opt').forEach((x) => {
          const xk = x.dataset.k;
          const isGood = kind === 'domain' ? q.options[Number(xk)] === q.answer : xk === q.answer;
          if (isGood) x.classList.add('good'); else if (x === b) x.classList.add('bad');
          x.disabled = true;
        });
        if (good) { ok++; combo++; xp += 5 + Math.min(combo, 5); sfx('win'); buzz(30); } else { combo = 0; sfx('lose'); buzz([60, 30, 60]); }
        const why = kind === 'series' ? `<p>${esc(L(q.why))}</p>` : `<p>${esc(t('tr.domwhy'))}</p>`;
        $('tr-fb').innerHTML = `<div class="goal ${good ? '' : 'bad'}"><b>${esc(good ? t('tr.good') : t('tr.bad'))}</b>${why}</div><button class="primary" id="tr-next">${esc(i + 1 < qs.length ? t('puz.next') : t('tr.end'))}</button>`;
        $('tr-next').onclick = () => { i++; if (i < qs.length) draw(); else finish(); };
      };
    });
  }

  function finish() {
    const pr = progress();
    const need = daily ? 2 : 99;
    if (daily) {
      const d = pr.daily[date] ?? { stars: 0 };
      const flag = kind === 'domain' ? 'dom' : 'ser';
      if (ok >= need) d[flag] = true;
      pr.daily[date] = d;
      xp = 0; // le bonus du défi est compté dans xpFrom (daily)
    } else {
      const key = `tr-${date}`, cur = pr.trials[key]?.xp ?? 0;
      const add = Math.max(0, Math.min(xp, 100 - cur));
      pr.trials[key] = { xp: cur + add };
      xp = add;
    }
    saveProgress(pr);
    $('tr-main').innerHTML = `<div class="result ${ok >= Math.ceil(qs.length / 2) ? 'win' : 'lose'}"><h3>${ok}/${qs.length}</h3>
      <p>${esc(daily ? (ok >= need ? t('tr.dailyok') : t('tr.dailyko')) : t('tr.xp', { n: xp }))}</p>
      <div class="row"><button class="primary" id="tr-again">${esc(t('puz.again'))}</button><button class="ghost" id="tr-back">${esc(t('puz.back'))}</button></div></div>`;
    $('tr-again').onclick = () => openTrials(kind, { daily: false, back });
    $('tr-back').onclick = back;
  }
  draw();
}
