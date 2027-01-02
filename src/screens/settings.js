// Réglages, mode enseignant, fiche de résultats, codex, aide.
import { t, L, LANGS, setLang, getLang, cardName, cardLaw, translationTemplate } from '../i18n.js';
import { $, esc, T, page, show, dialog, downloadText, shareOrCopy } from '../util.js';
import { settings, saveSettings, progress, stats, getCodex, getTeacher, setTeacher, store } from '../store.js';
import { CARDS, LEVELS } from '../engine/game.js';
import { STAGES } from '../campaign.js';
import { PUZZLES } from '../engine/puzzles.js';
import { sfx } from '../fx.js';
import { SKILLS, ZSYM, ZLAW } from '../battle/engine.js';
import { music, tracksOf } from '../music.js';
import { setPerfMode } from '../arena.js';
import { openLegal } from './legal.js';
import { steppers } from '../steppers.js';
import { PHRASES, phrase } from '../phrases.js';
import { PRESETS, BLOCKS as HUD_BLOCKS, blockRect, getLayout as layoutOf } from '../hud.js';
import { hudEditor, getLayout, resetHud, setAllOpacity, HUD_COUNT } from '../hud.js';

// ---------- Réglages : un menu de blocs, chaque bloc sur sa propre page (pas de long défilement) ----------
const BLOCKS = [
  { id: 'lang', ico: '🌍', k: 'set.b.lang' }, { id: 'sound', ico: '🎵', k: 'set.b.sound' }, { id: 'game', ico: '🎮', k: 'set.b.game' },
  { id: 'hud', ico: '🕹', k: 'set.b.hud' }, { id: 'teacher', ico: '🎓', k: 'set.b.teacher' }, { id: 'data', ico: '📜', k: 'set.b.data' },
];
const chk = (id, on, k) => `<label class="check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${esc(t(k))}</label>`;

export function openSettings() { openBlock('lang'); }
const nav = (cur) => `<nav class="split-nav">${BLOCKS.map((b) => `<button data-b="${b.id}" class="${b.id === cur ? 'sel' : ''}" ${b.id === cur ? 'aria-current="page"' : ''}><span>${b.ico}</span><b>${esc(t(b.k))}</b></button>`).join('')}</nav>`;
const wireNav = (root) => root.querySelectorAll('[data-b]').forEach((b) => { b.onclick = () => (b.dataset.b === 'teacher' ? openTeacher() : openBlock(b.dataset.b)); });

// Aperçu d'une disposition : un petit écran avec ses blocs à leur vraie place
function hudCard(n, s) {
  const lay = layoutOf(n, s), on = s.hud === n;
  const rects = HUD_BLOCKS.map((k) => { const r = blockRect(lay[k] ?? PRESETS[n][k], k); return `<i class="hb-${k}" style="left:${r.l}%;top:${r.t}%;width:${r.r - r.l}%;height:${Math.max(6, r.b - r.t)}%"></i>`; }).join('');
  return `<div class="hud-card ${on ? 'sel' : ''}"><button data-hud="${n}" aria-pressed="${on}"><b>HUD ${n} · ${esc(t('hud.' + n))}</b><span class="hud-mini">${rects}</span></button>${on ? `<button class="hud-edit" data-edit>✎ ${esc(t('set.custom'))}</button>` : ''}</div>`;
}

// ---------- Messages rapides : 8 favoris proposés en premier ----------
function openPhrases() {
  const fav = new Set(settings().favPhrases ?? []);
  const body = page(t('set.quickmsg'), `<p class="fine left">${esc(t('set.quickmsg.hint'))}</p><div class="phr">${PHRASES.map((_, k) => `<button class="${fav.has(k) ? 'sel' : ''}" aria-pressed="${fav.has(k)}" data-k="${k}">${esc(phrase(k))}</button>`).join('')}</div>`, 'menu');
  $('page-back').onclick = () => openBlock('sound');
  body.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => {
    const k = Number(b.dataset.k);
    if (fav.has(k)) fav.delete(k); else if (fav.size < 8) fav.add(k); else return;
    saveSettings({ favPhrases: [...fav] }); b.classList.toggle('sel', fav.has(k)); b.setAttribute('aria-pressed', String(fav.has(k))); sfx('click');
  }; });
}

function openBlock(id) {
  const s = settings();
  const blk = BLOCKS.find((b) => b.id === id);
  const bodies = {
    lang: `<label class="field">${esc(t('set.lang'))}<select id="st-lang">${LANGS.map(([k, n]) => `<option value="${k}" ${s.lang === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button id="st-acc" class="ghost">${esc(t('m.acc'))}</button><button id="st-tpl" class="ghost">🌍 ${esc(t('set.template'))}</button>`,
    sound: `${chk('st-sound', s.sound, 'set.sound')}${chk('st-vib', s.vibrate, 'set.vibrate')}${chk('st-music', s.music !== false, 'set.music')}
      <label class="field">${esc(t('set.musicvol'))}<input type="range" id="st-mvol" min="0" max="100" step="5" value="${Math.round((s.musicVol ?? 0.6) * 100)}"></label>
      ${chk('st-voice', s.voice !== false, 'set.voice')}
      <label class="field">${esc(t('set.voicevol'))}<input type="range" id="st-vvol" min="0" max="100" step="5" value="${Math.round((s.voiceVol ?? 0.9) * 100)}"></label>
      <label class="field">${esc(t('set.tb'))}<select id="st-tb"><option value="auto">${esc(t('set.auto'))}</option>${tracksOf('battle').map((x) => `<option value="${x.id}" ${s.trackBattle === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field">${esc(t('set.tm'))}<select id="st-tm"><option value="auto">${esc(t('set.auto'))}</option>${tracksOf('menu').map((x) => `<option value="${x.id}" ${s.trackMenu === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`,
    game: `${chk('st-cteam', s.chatTeam !== false, 'set.chatteam')}${chk('st-cfoe', s.chatFoe !== false, 'set.chatfoe')}${chk('st-dance', s.dance !== false, 'set.dance')}${chk('st-coach', s.coach !== false, 'set.coach')}
      <label class="field">${esc(t('set.perf'))}<select id="st-perf">${['auto', 'high', 'low'].map((q) => `<option value="${q}" ${s.perf === q ? 'selected' : ''}>${esc(t('perf.' + q))}</option>`).join('')}</select></label>
      <h3>${esc(t('set.react'))} : <b id="st-react-v">${s.react} s</b></h3>
      <input type="range" id="st-react" min="0" max="10" step="1" value="${s.react}">
      <p class="fine left">${esc(t('set.react.hint'))}</p>`,
    hud: `<div class="hud-grid">${Array.from({ length: HUD_COUNT }, (_, i) => hudCard(i + 1, s)).join('')}</div>
      <div id="st-hed"></div>
      <label class="field">${esc(t('set.hud.all'))}<input type="range" id="st-hall" min="0" max="100" step="5" value="${Math.round(getLayout(s.hud).hand.o * 100)}"></label>
      <button id="st-hreset" class="ghost">${esc(t('set.hud.reset'))}</button>`,
    data: `<button id="st-tour" class="ghost">🤖 ${esc(t('tour.replay'))}</button><button id="st-legal" class="ghost">${esc(t('set.legal'))}</button><p class="fine left">${esc(t('set.shinote'))}</p><button id="st-reset" class="ghost danger">${esc(t('set.reset'))}</button>`,
  };
  const body = page(t('set.title'), `<div class="split">${nav(id)}<div class="split-main set-rows"><h3 class="sec">${esc(t(blk.k))}</h3>${bodies[id]}${id === 'sound' ? `<button id="st-quick" class="fab">💬 ${esc(t('set.quickmsg'))}</button>` : ''}</div></div>`, 'menu');
  wireNav(body); steppers(body);
  const on = (i, ev, fn) => { const e = $(i); if (e) e[ev] = fn; };
  on('st-lang', 'onchange', () => { saveSettings({ lang: $('st-lang').value }); setLang($('st-lang').value); document.dispatchEvent(new Event('omnimath:lang')); openBlock(id); });
  on('st-acc', 'onclick', () => import('./auth.js').then((m) => m.openAccount()));
  on('st-sound', 'onchange', () => { saveSettings({ sound: $('st-sound').checked }); sfx('click'); });
  on('st-vib', 'onchange', () => saveSettings({ vibrate: $('st-vib').checked }));
  on('st-music', 'onchange', () => { saveSettings({ music: $('st-music').checked }); music.refresh(); });
  on('st-mvol', 'oninput', () => { saveSettings({ musicVol: Number($('st-mvol').value) / 100 }); music.refresh(); });
  on('st-cteam', 'onchange', () => saveSettings({ chatTeam: $('st-cteam').checked }));
  on('st-cfoe', 'onchange', () => saveSettings({ chatFoe: $('st-cfoe').checked }));
  on('st-voice', 'onchange', () => saveSettings({ voice: $('st-voice').checked }));
  on('st-vvol', 'oninput', () => saveSettings({ voiceVol: Number($('st-vvol').value) / 100 }));
  on('st-tb', 'onchange', () => saveSettings({ trackBattle: $('st-tb').value }));
  on('st-tm', 'onchange', () => { saveSettings({ trackMenu: $('st-tm').value }); music.go('menu'); music.next(); });
  on('st-dance', 'onchange', () => saveSettings({ dance: $('st-dance').checked }));
  on('st-coach', 'onchange', () => saveSettings({ coach: $('st-coach').checked }));
  on('st-perf', 'onchange', () => { saveSettings({ perf: $('st-perf').value }); setPerfMode($('st-perf').value); });
  on('st-react', 'oninput', () => { const v = Number($('st-react').value); $('st-react-v').textContent = `${v} s`; saveSettings({ react: v }); });
  body.querySelectorAll('[data-hud]').forEach((b) => { b.onclick = () => { saveSettings({ hud: Number(b.dataset.hud) }); sfx('click'); openBlock('hud'); }; });
  if (id === 'hud') {
    const ed = hudEditor($('st-hed'), s.hud);
    on('st-hall', 'onchange', () => { setAllOpacity(s.hud, Number($('st-hall').value) / 100); ed.repaint(); });
    on('st-hreset', 'onclick', () => { resetHud(s.hud); openBlock('hud'); });
  }
  on('st-legal', 'onclick', openLegal);
  on('st-quick', 'onclick', openPhrases);
  body.querySelector('[data-edit]')?.addEventListener('click', () => $('st-hed').scrollIntoView({ behavior: 'smooth' }));
  on('st-tour', 'onclick', () => { saveSettings({ onboard: {} }); show('menu'); });
  on('st-tpl', 'onclick', () => { if (!downloadText('omnimath-traduction.json', translationTemplate(), 'application/json')) dialog(`<pre class="code">${esc(translationTemplate())}</pre>`); });
  on('st-reset', 'onclick', () => {
    if (confirm(t('set.resetq'))) {
      for (const k of ['omnimath.progress', 'omnimath.stats', 'omnimath.codex', 'omnimath.history']) store.del(k);
      openBlock('data');
    }
  });
}

// ---------- Mode enseignant ----------
const encode = (o) => 'OMT1:' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
function decode(code) {
  if (!code.startsWith('OMT1:')) throw new Error(t('teach.badcode'));
  const o = JSON.parse(decodeURIComponent(escape(atob(code.slice(5).trim()))));
  const ids = Object.keys(CARDS);
  const ok = o && Number.isInteger(o.l) && o.l >= 0 && o.l <= 3 && Number.isFinite(o.s) && (o.a === null || (Array.isArray(o.a) && o.a.every((x) => ids.includes(x))));
  if (!ok) throw new Error(t('teach.badcode'));
  return { on: true, level: o.l, seconds: Math.max(10, Math.min(300, o.s)), noExpr: !!o.x, allowed: o.a };
}

export function openTeacher() {
  const cur = getTeacher() ?? { on: false, level: 1, seconds: 70, noExpr: false, allowed: null };
  const allowed = cur.allowed ?? Object.keys(CARDS);
  const body = page(t('set.title'), `<div class="split">${nav('teacher')}<div class="split-main"><h3>${esc(t('teach.title'))}</h3>
    <p class="fine left">${esc(t('teach.sub'))}</p>
    <label class="check"><input type="checkbox" id="tc-on" ${cur.on ? 'checked' : ''}> ${esc(t('teach.on'))}</label>
    <label class="field">${esc(t('setup.level'))}<select id="tc-level">${LEVELS.map((l, i) => `<option value="${i}" ${cur.level === i ? 'selected' : ''}>${esc(t('lvl.' + i))}</option>`).join('')}</select></label>
    <label class="field">${esc(t('teach.seconds'))}<input type="number" id="tc-sec" min="10" max="300" value="${cur.seconds}"></label>
    <label class="check"><input type="checkbox" id="tc-noexpr" ${cur.noExpr ? 'checked' : ''}> ${esc(t('teach.noexpr'))}</label>
    <h3>${esc(t('teach.cards'))}</h3>
    <div class="row"><button id="tc-all" class="ghost small">${esc(t('teach.all'))}</button><button id="tc-none" class="ghost small">${esc(t('teach.none'))}</button></div>
    <div class="checks">${Object.entries(CARDS).map(([id, c]) => `<label class="check"><input type="checkbox" data-c="${id}" ${allowed.includes(id) ? 'checked' : ''}> ${T(c.tex)} ${esc(cardName(id))} <small>(${esc(t('lvl.' + c.level))})</small></label>`).join('')}</div>
    <button id="tc-save" class="primary">${esc(t('teach.save'))}</button>
    <h3>${esc(t('teach.code'))}</h3>
    <textarea id="tc-code" rows="3" placeholder="OMT1:…"></textarea>
    <div class="row"><button id="tc-export" class="ghost">${esc(t('teach.export'))}</button><button id="tc-import" class="ghost">${esc(t('teach.import'))}</button></div>
    <div id="tc-msg" class="fine left"></div></div></div>`, 'menu', null);
  wireNav(body);
  const read = () => {
    const sel = [...document.querySelectorAll('[data-c]')].filter((x) => x.checked).map((x) => x.dataset.c);
    return { on: $('tc-on').checked, level: Number($('tc-level').value), seconds: Math.max(10, Math.min(300, Number($('tc-sec').value) || 70)), noExpr: $('tc-noexpr').checked, allowed: sel.length === Object.keys(CARDS).length ? null : sel };
  };
  $('tc-all').onclick = () => document.querySelectorAll('[data-c]').forEach((x) => { x.checked = true; });
  $('tc-none').onclick = () => document.querySelectorAll('[data-c]').forEach((x) => { x.checked = false; });
  $('tc-save').onclick = () => {
    const v = read();
    if (v.allowed && !v.allowed.length) { $('tc-msg').textContent = t('teach.empty'); return; }
    setTeacher(v);
    $('tc-msg').textContent = t('teach.saved');
  };
  $('tc-export').onclick = async () => {
    const v = read();
    const code = encode({ l: v.level, s: v.seconds, x: v.noExpr, a: v.allowed });
    $('tc-code').value = code;
    const r = await shareOrCopy(code, 'OmniMath');
    $('tc-msg').textContent = r === 'copied' ? t('teach.copied') : r === 'shared' ? '' : t('teach.copyhand');
  };
  $('tc-import').onclick = () => {
    try { const v = decode($('tc-code').value.trim()); setTeacher(v); $('tc-msg').textContent = t('teach.imported'); openTeacher(); }
    catch (e) { $('tc-msg').textContent = e.message; }
  };
}

// ---------- Fiche de résultats ----------
export function buildSheet() {
  const pr = progress(), st = stats(), cod = getCodex();
  const d = new Date();
  const stageStars = STAGES.reduce((a, s) => a + (pr.stages[s.id] ?? 0), 0);
  const puzStars = PUZZLES.reduce((a, p) => a + (pr.puzzles[p.id] ?? 0), 0);
  const daily = Object.keys(pr.daily).length;
  const fails = Object.entries(st.fails).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const laws = Object.keys(CARDS).filter((id) => cod.has(id)).map((id) => cardName(id));
  const L1 = (k, v) => `${t(k)} : ${v}`;
  return [
    `${t('app.title')} — OmniMath`,
    `${t('sheet.title')} · ${d.toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'fr-FR')}`,
    '',
    L1('sheet.games', `${st.games} (${t('sheet.wins')} ${st.wins}) · ${st.moves} ${t('sheet.moves')}`),
    L1('sheet.campaign', `${stageStars}/${STAGES.length * 3} ★`),
    L1('sheet.puzzles', `${puzStars}/${PUZZLES.length * 3} ★`),
    L1('sheet.daily', `${daily}`),
    L1('sheet.counter', `${pr.counter.best}% (${pr.counter.plays} ${t('sheet.plays')})`),
    L1('sheet.laws', `${laws.length}/${Object.keys(CARDS).length}`),
    laws.length ? '  ' + laws.join(', ') : '',
    '',
    t('sheet.errors') + ' :',
    ...(fails.length ? fails.map(([k, n]) => `  - ${k} (×${n})`) : ['  -']),
  ].join('\n');
}

export function openSheet() {
  const text = buildSheet();
  page(t('sheet.title'), `<pre class="code">${esc(text)}</pre>
    <div class="row"><button id="sh-dl" class="primary">${esc(t('sheet.download'))}</button><button id="sh-share" class="ghost">${esc(t('sheet.share'))}</button></div><div id="sh-msg" class="fine left"></div>`, 'menu');
  $('sh-dl').onclick = () => { $('sh-msg').textContent = downloadText('fiche-omnimath.txt', text) ? t('sheet.saved') : t('sheet.nodl'); };
  $('sh-share').onclick = async () => {
    const r = await shareOrCopy(text, t('sheet.title'));
    $('sh-msg').textContent = r === 'copied' ? t('teach.copied') : r === 'none' ? t('teach.copyhand') : '';
  };
}

// ---------- Codex et aide ----------
export function openCodex() {
  const seen = getCodex();
  dialog(`<h3>${esc(t('codex.title'))}</h3>` + Object.entries(CARDS).map(([id, c]) =>
    seen.has(id) ? `<p><b>${esc(cardName(id))}</b> ${T(c.tex)}<br><small>${esc(cardLaw(id))}</small></p>` : `<p><b>???</b><br><small>${esc(t('codex.locked'))}</small></p>`).join('')
    + `<h3>${esc(t('codex.zones'))}</h3>` + ZSYM.map((z, i) => `<p><b>${z}</b> <small>${esc(L(ZLAW[i]))}</small></p>`).join('')
    + `<h3>${esc(t('codex.battle'))}</h3>` + Object.entries(SKILLS).filter(([, k]) => !k.custom).map(([id, k]) => seen.has('b:' + id) ? `<p><b class="sk-tex">${esc(k.tex)}</b> ${esc(L(k.name))}<br><small>${esc(L(k.law))}</small></p>` : `<p><b>???</b> <small>${esc(t('codex.locked.b'))}</small></p>`).join(''));
}
export function openHelp() { dialog(`<h3>${esc(t('help.title'))}</h3>${t('help.body')}${t('help.body2')}${t('help.body3')}`); }
void L; void show;
