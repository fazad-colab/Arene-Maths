// La Forge : le joueur fabrique ses armes ; le Robot Chérif les inspecte, les chiffre, les scelle.
//  · Clash  : une fonction f(x) (la forme g devient f∘g) ;  · Battle : une chaîne de compétences (≤ 4 étapes).
import { t, L } from '../i18n.js';
import { $, esc, T, page } from '../util.js';
import { progress, saveProgress, getProfile } from '../store.js';
import { CLASSES, classIndex } from '../classes.js';
import { SKILLS, skillsFor } from '../battle/engine.js';
import { inspectExpr, forgeWeapon, verifyWeapon, inspectChain, forgeChain, verifyChain, MAX_STEPS } from '../sheriff.js';
import { sfx } from '../fx.js';

export const forgeStore = () => { const p = progress(); p.forge = { clash: [], battle: [], ...(p.forge ?? {}) }; return p; };
// Armes certifiées utilisables (le scellé est revérifié à chaque chargement)
export const clashWeapons = () => forgeStore().forge.clash.filter(verifyWeapon);
export const battleWeapons = (ci) => forgeStore().forge.battle.filter((w) => w.ci <= ci && verifyChain(w));

const TIER = { light: ['🟢', 'légère', 'light'], medium: ['🟡', 'moyenne', 'medium'], heavy: ['🟠', 'lourde', 'heavy'], master: ['🔴', 'maîtresse', 'master'] };
const PALETTE = ['x', 'x^2', 'x^3', '1/x', 'sqrt(x)', 'cbrt(x)', 'abs(x)', 'ln(x)', 'exp(x)', 'sin(x)', 'cos(x)', '(', ')', '+', '-', '*', '/', '^', '1', '2', '3'];

export function reportHTML(rep) {
  const lang = (o) => esc(L(o));
  const head = rep.status === 'refused' ? ['⛔', t('fg.refused')] : rep.status === 'caution' ? ['🛡️', t('fg.caution')] : ['✅', t('fg.certified')];
  let h = `<div class="sh-rep sh-${rep.status}"><div class="sh-head"><span class="sh-bot">🤖</span><b>${head[0]} ${esc(head[1])}</b></div>`;
  if (rep.errors.length) h += `<ul class="sh-err">${rep.errors.map((e) => `<li>${lang(e)}</li>`).join('')}</ul>`;
  if (rep.status !== 'refused') {
    if (rep.kind === 'expr') {
      const tr = TIER[rep.tier];
      h += `<p class="sh-eq">${T('f(x)=' + rep.tex)}</p><div class="sh-stats"><span>⚡ ${rep.cost}</span><span>${tr[0]} ${esc(L({ fr: tr[1], en: tr[2] }))}</span><span>💥 ≈ ${Math.round(rep.power)} PV</span><span>↩ ${Math.round(rep.selfDmg)} PV</span><span>ℝ ${Math.round(rep.coverage * 100)} %</span></div>`;
    } else {
      h += `<p class="sh-eq">${esc(rep.tex)}</p><div class="sh-stats"><span>⚡ ${rep.cost}</span><span>⏱ ${rep.cd} s</span><span>🎯 ${Math.round(rep.kills * 100)} %</span></div>`;
      h += `<div class="sh-zones">${rep.zones.map((z) => `<span>${z.sym} <i style="width:${Math.round(z.applies * 100)}%"></i><small>${Math.round(z.applies * 100)} % · ☠ ${Math.round(z.kills * 100)} %</small></span>`).join('')}</div>`;
    }
    h += `<h5>${esc(t('fg.weak'))}</h5>${rep.weak.length ? `<ul>${rep.weak.map((w) => `<li>${lang(w)}</li>`).join('')}</ul>` : `<p class="fine">${esc(t('fg.noweak'))}</p>`}`;
    h += `<h5>${esc(t('fg.limits'))}</h5><ul>${rep.limits.map((w) => `<li>${lang(w)}</li>`).join('')}</ul>`;
    if (rep.copy) h += `<div class="sh-copy">${lang(rep.copy)}</div>`;
  }
  return h + '</div>';
}

export function openForge(tab = 'clash') {
  const prof = getProfile(), mine = classIndex(prof.cls);
  let ci = mine, steps = [], lastOk = null;
  const body = page(t('fg.title'), `<div class="sh-hello"><span class="sh-bot big">🤖</span><p class="fine left">${esc(t('fg.intro'))}</p></div>
    <div class="seg" id="fg-tabs"><button data-tab="clash">${esc(t('fg.tab.clash'))}</button><button data-tab="battle">${esc(t('fg.tab.battle'))}</button></div>
    <div id="fg-pane"></div>`, 'menu');
  const pane = () => $('fg-pane');
  const paintTabs = () => body.querySelectorAll('#fg-tabs button').forEach((b) => b.classList.toggle('sel', b.dataset.tab === tab));

  function savedList() {
    const p = forgeStore(), list = p.forge[tab];
    if (!list.length) return `<p class="fine">${esc(t('fg.none'))}</p>`;
    return list.map((w, i) => {
      const okSeal = tab === 'clash' ? verifyWeapon(w) : verifyChain(w);
      const desc = tab === 'clash' ? T('f(x)=' + w.src.replace(/\*/g, '\\cdot ')) : esc(w.steps.map((id) => SKILLS[id]?.tex ?? '?').join(' → '));
      return `<div class="fg-item ${okSeal ? '' : 'bad'}"><div><b>${esc(w.name)}</b> <span class="fine">⚡${w.cost}${tab === 'clash' ? ` · 💥${w.power}` : ` · ⏱${w.cd}s · ${esc(L(CLASSES[w.ci]?.name ?? { fr: '?', en: '?' }))}`}</span><br>${desc}</div>
        <div class="fg-act">${okSeal ? '✅' : `<span title="${esc(t('fg.badseal'))}">⛔</span>`}<button class="ghost" data-del="${i}">🗑</button></div></div>`;
    }).join('');
  }
  function paint() {
    paintTabs(); lastOk = null;
    if (tab === 'clash') {
      pane().innerHTML = `<p class="fine left">${esc(t('fg.clash.help'))}</p>
        <input type="text" id="fg-name" maxlength="24" placeholder="${esc(t('fg.name'))}" autocomplete="off">
        <input type="text" id="fg-expr" maxlength="80" placeholder="f(x) = …  ${esc(t('fg.ex'))}" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text">
        <div class="fg-pal">${PALETTE.map((p) => `<button class="ghost" data-ins="${esc(p)}">${esc(p)}</button>`).join('')}<button class="ghost" data-ins="⌫">⌫</button></div>
        <div id="fg-prev" class="expr-prev"></div>
        <div class="row"><button id="fg-go" class="primary">${esc(t('fg.inspect'))}</button><button id="fg-save" class="ghost" disabled>${esc(t('fg.seal'))}</button></div>
        <div id="fg-rep"></div><h4>${esc(t('fg.saved'))}</h4><div id="fg-list">${savedList()}</div>`;
    } else {
      const have = skillsFor(ci);
      pane().innerHTML = `<p class="fine left">${esc(t('fg.battle.help'))}</p>
        <label class="fg-lab">${esc(t('fg.cls'))} <select id="fg-cls">${CLASSES.map((c, i) => (i <= mine ? `<option value="${i}" ${i === ci ? 'selected' : ''}>${esc(L(c.name))}</option>` : '')).join('')}</select></label>
        <input type="text" id="fg-name" maxlength="14" placeholder="${esc(t('fg.name'))}" autocomplete="off">
        <div class="fg-pal">${have.filter((id) => id !== 'zero').map((id) => `<button class="ghost" data-step="${id}"><span class="sk-tex">${esc(SKILLS[id].tex)}</span></button>`).join('')}</div>
        <div class="fg-chain" id="fg-chain"></div>
        <div class="row"><button id="fg-go" class="primary">${esc(t('fg.inspect'))}</button><button id="fg-save" class="ghost" disabled>${esc(t('fg.seal'))}</button><button id="fg-clear" class="ghost">${esc(t('fg.clear'))}</button></div>
        <div id="fg-rep"></div><h4>${esc(t('fg.saved'))}</h4><div id="fg-list">${savedList()}</div>`;
      paintChain();
    }
  }
  function paintChain() {
    $('fg-chain').innerHTML = steps.length ? steps.map((id, i) => `<button class="tag" data-rm="${i}">${esc(SKILLS[id].tex)} ✕</button>`).join('<span>→</span>') : `<span class="fine">${esc(t('fg.addstep', { n: MAX_STEPS }))}</span>`;
  }
  const preview = () => {
    const v = $('fg-expr').value.trim(), p = $('fg-prev'); lastOk = null; $('fg-save').disabled = true;
    if (!v) { p.textContent = ''; return; }
    const r = inspectExpr(v);
    if (r.status === 'refused') { p.className = 'expr-prev err'; p.textContent = L(r.errors[0]); } else { p.className = 'expr-prev'; p.innerHTML = T('f(x)=' + r.tex); }
  };
  function inspect() {
    const name = ($('fg-name').value || '').trim();
    let res;
    if (tab === 'clash') res = forgeWeapon(name, $('fg-expr').value); else res = forgeChain(name, steps, ci);
    $('fg-rep').innerHTML = reportHTML(res.report);
    lastOk = res.ok ? res.weapon : null; $('fg-save').disabled = !res.ok;
    sfx(res.ok ? 'star' : 'fail');
  }
  body.onclick = (e) => {
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; steps = []; paint(); return; }
    const ins = e.target.closest('[data-ins]');
    if (ins) { const el = $('fg-expr'), v = ins.dataset.ins; el.value = v === '⌫' ? el.value.slice(0, -1) : el.value + v; preview(); el.focus(); return; }
    const st = e.target.closest('[data-step]'); if (st) { if (steps.length < MAX_STEPS) steps.push(st.dataset.step); paintChain(); lastOk = null; $('fg-save').disabled = true; sfx('click'); return; }
    const rm = e.target.closest('[data-rm]'); if (rm) { steps.splice(+rm.dataset.rm, 1); paintChain(); lastOk = null; $('fg-save').disabled = true; return; }
    if (e.target.id === 'fg-clear') { steps = []; paintChain(); return; }
    if (e.target.id === 'fg-go') { inspect(); return; }
    if (e.target.id === 'fg-save' && lastOk) {
      const p = forgeStore(); p.forge[tab].push(lastOk); p.forge[tab] = p.forge[tab].slice(-12); saveProgress(p); lastOk = null; $('fg-save').disabled = true; sfx('win'); $('fg-list').innerHTML = savedList(); return;
    }
    const del = e.target.closest('[data-del]'); if (del) { const p = forgeStore(); p.forge[tab].splice(+del.dataset.del, 1); saveProgress(p); $('fg-list').innerHTML = savedList(); }
  };
  body.oninput = (e) => { if (e.target.id === 'fg-expr') preview(); else if (e.target.id === 'fg-name') { /* rien */ } };
  body.onchange = (e) => { if (e.target.id === 'fg-cls') { ci = +e.target.value; steps = []; paint(); } };
  paint();
}
