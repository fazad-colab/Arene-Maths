// Arène 2D (Canvas) : chaque combattant est une « boule » = son domaine D.
// Le diamètre est la droite réelle (compressée par u = (2/π)·atan x), la courbe est le graphe de g sur D,
// le bonhomme bâton se tient sur la courbe au point x₀ ; les trous sont des cercles ouverts, les nombres retirés volent vers la cible.
// v1.4.2 : zoom automatique (le bonhomme reste toujours dans son domaine visible), caméra qui glisse vers un attaquant ou une
// cible hors champ puis suit le projectile, animations enrichies (charge, traînées, ondes de choc, éclats, flash, bulles de dialogue).
import { ev } from './engine/ast.js';
import { contains } from './engine/intervals.js';
import { holes } from './engine/intervals.js';
import { toText } from './engine/ast.js';
import { analyze, MAX_PV } from './engine/props.js';
import { poseOf, drawRig, DANCES } from './rig.js';

const U = (x) => (2 / Math.PI) * Math.atan(x);
const Xu = (u) => Math.tan((Math.PI * u) / 2);
const FINITE = ['N', 'Z', 'Q'];
const ease = (t) => t * t * (3 - 2 * t);

export const PROP_COLORS = {
  exist: '#60a5fa', cont: '#f472b6', vals: '#c084fc', parity: '#2dd4bf', inj: '#fbbf24', mono: '#fb923c',
  deriv: '#a3e635', lim: '#38bdf8', smooth: '#f87171', rupture: '#ef4444', fall: '#94a3b8', series: '#e879f9',
};

const realOf = (g, x) => {
  const z = ev(g, [x, 0]);
  if (!Number.isFinite(z[0]) || !Number.isFinite(z[1]) || Math.abs(z[1]) > 1e-9 * (1 + Math.abs(z[0]))) return NaN;
  return z[0];
};

// Point le plus proche de x dans D (cherche en u pour couvrir tout ℝ)
export function snapToDomain(D, x) {
  if (contains(D, x)) return x;
  const u0 = U(x);
  for (let k = 1; k <= 400; k++) for (const sg of [1, -1]) {
    const u = u0 + sg * k * 0.005;
    if (Math.abs(u) >= 0.999) continue;
    const c = Xu(u);
    if (contains(D, c)) return c;
  }
  return null;
}

// Fenêtre d'affichage (zoom) : composante de D qui porte x₀. Si elle est trop petite sur le diamètre, on zoome pour qu'elle le remplisse.
export function viewFor(f) {
  let comp = null;
  for (const I of f.D) if (f.x0 >= I.lo && f.x0 <= I.hi) { comp = I; break; }
  if (!comp) {
    let best = Infinity;
    for (const I of f.D) { const d = Math.min(Math.abs(f.x0 - I.lo), Math.abs(f.x0 - I.hi)); if (d < best) { best = d; comp = I; } }
  }
  if (!comp) return { uc: 0, s: 1 };
  const a = U(comp.lo), b = U(comp.hi), wu = Math.max(0, b - a);
  if (wu >= 0.7) return { uc: 0, s: 1 };
  return { uc: (a + b) / 2, s: Math.max(0.0005, wu / 1.4) };
}


export const ACCESSORIES = ['none', 'hat', 'crown', 'glasses', 'cape', 'halo', 'band'];
function stickFn(ctx, x, y, h, color, o = {}, quality = 1) {
  drawRig(ctx, x, y, h, color, o.pose ?? poseOf('idle', {}), { ...o, quality });
}

// Aperçu d'un personnage (écran de personnalisation)
export function stickPreview(canvas, color, acc, tsec = 0, dance = null, outfit = null) {
  const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height);
  const bt = tsec * 2, pose = dance ? poseOf('dance', { ph: bt % 1, b: Math.floor(bt), style: dance }) : poseOf('idle', { t: tsec });
  drawRig(c, canvas.width / 2, canvas.height * 0.92, canvas.height * 0.8, color, pose, { acc, outfit, quality: 0 });
}

let perfMode = 'auto';
export const setPerfMode = (m) => { perfMode = m; };
const settingsPerf = () => perfMode;

const EMO_DANCE = { '👏': 'bounce', '🔥': 'disco', '😂': 'robot', '👍': 'wave', '😡': 'spin', '🎉': 'floss', '💪': 'bounce', '🤩': 'disco', '😎': 'floss', '🥳': 'spin', '🙌': 'wave', '🤖': 'robot' };
export const EMOTES = ['👍', '👏', '🔥', '😂', '😎', '🤩', '🥳', '🎉', '🙌', '💪', '😡', '🤖', '😅', '🙏', '🤔', '😱'];
export function createArena(canvas, { onPick, look = () => ({}), beat = () => null } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 300, H = 230, dpr = 1;
  let st = null; // { G, leftId, rightId, curId, canPick }
  let ov = null; // paire imposée par la caméra { leftId, rightId } (plan sur un combattant hors champ)
  let slide = null; // transition de caméra { t0, dur, dir, from:{leftId,rightId} }
  const anim = new Map(); // id -> { kind, t0, ... }
  const fly = []; // nombres en vol
  const floats = []; // textes flottants
  const cuts = []; // segments retirés (flash)
  const cache = new Map();
  const disp = new Map(); // id -> { u, hp, y, uc, s } valeurs affichées (lissées)
  const parts = []; // particules
  const rings = []; // ondes de choc
  const sched = []; // actions différées { t, fn }
  const bolts = []; // projectiles de sort
  const bubbles = []; // bulles de dialogue
  let flash = null, shake = null, holdUntil = 0, lastNow = 0, restoreTok = 0;
  let cam = { z: 1, x: 0, y: 0 }, proj = null;
  let raf = 0, running = false, ro = null;
  let vt = performance.now(), lastR = 0, slowUntil = 0; const arrows = [];
  let quality = 1, ema = 16, slow = 0, lastDraw = 0, caption = null, lastSize = '';

  function resize() {
    const box = canvas.parentElement || canvas;
    const r = box.getBoundingClientRect();
    W = Math.max(260, r.width || 320);
    H = r.height > 120 ? Math.round(r.height) : Math.round(Math.min(250, W * 0.7));
    dpr = Math.min(quality ? 1.5 : 1, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastSize = `${W}x${H}`;
    cam = { z: 1, x: W / 2, y: H / 2 };
  }

  const fighter = (id) => st?.G.fighters.find((f) => f.id === id);
  const pairNow = () => (ov ?? (st ? { leftId: st.leftId, rightId: st.rightId } : null));
  // géométrie d'une boule (côté 0 = gauche, 1 = droite) avec la vue zoomée du combattant
  const geom = (side, id) => {
    const R = Math.min(W * 0.23, H * 0.36);
    const d = id ? disp.get(id) : null;
    return { cx: side === 0 ? W * 0.27 : W * 0.73, cy: H * 0.46, R, uc: d?.uc ?? 0, s: d?.s ?? 1 };
  };
  const uz = (x, g) => (U(x) - g.uc) / g.s;
  const yOf = (v, g) => g.cy - (2 / Math.PI) * Math.atan(v / 1.5) * g.R * 0.5;
  const xOf = (x, g) => g.cx + uz(x, g) * g.R * 0.94;
  const xClamp = (x, g) => g.cx + Math.max(-1.02, Math.min(1.02, uz(x, g))) * g.R * 0.94;

  // Courbe de g sur D en coordonnées (u, y) : indépendante du zoom courant, donc réutilisée pendant les transitions de zoom
  function curveOf(f, g) {
    const tv = viewFor(f);
    const key = `${f.id}|${toText(f.g)}|${JSON.stringify(f.D)}|${Math.round(W)}x${Math.round(H)}|${tv.uc.toFixed(3)}|${tv.s.toExponential(1)}|${quality}`;
    let hit = cache.get(key);
    if (!hit) {
      const lines = [], dots = [];
      const lim = tv.s < 1 ? 0.99999 : 0.985, span = 1.6 * Math.max(tv.s, 0.0004);
      for (const I of f.D) {
        const a = Math.max(U(I.lo), tv.uc - span, -lim), b = Math.min(U(I.hi), tv.uc + span, lim);
        if (b <= a) continue;
        let cur = [], py = null;
        const n = quality ? 90 : 50;
        for (let i = 0; i <= n; i++) {
          const u = a + ((b - a) * i) / n;
          const x = Xu(u);
          const v = realOf(f.g, x);
          if (Number.isNaN(v)) { if (cur.length > 1) lines.push(cur); cur = []; py = null; continue; }
          const y = yOf(v, g);
          if (py !== null && Math.abs(y - py) > g.R * 0.9) { if (cur.length > 1) lines.push(cur); cur = []; }
          cur.push([u, y]); py = y;
        }
        if (cur.length > 1) lines.push(cur);
        for (const [e, closed] of [[I.lo, I.loC], [I.hi, I.hiC]]) {
          if (!Number.isFinite(e)) continue;
          const eps = 1e-6 * Math.max(1, Math.abs(e));
          let v = realOf(f.g, closed ? e : e + (e === I.lo ? eps : -eps));
          if (Number.isNaN(v)) v = 0;
          dots.push({ u: U(e), y: yOf(v, g), closed });
        }
      }
      if (cache.size > 60) cache.clear();
      hit = { lines, dots }; cache.set(key, hit);
    }
    const X = (u) => g.cx + ((u - g.uc) / g.s) * g.R * 0.94;
    return { lines: hit.lines.map((L) => L.map(([u, y]) => [X(u), y])), dots: hit.dots.filter((d) => Math.abs((d.u - g.uc) / g.s) <= 1.05).map((d) => ({ x: X(d.u), y: d.y, closed: d.closed })) };
  }

  const stick = (x, y, h, color, o = {}) => stickFn(ctx, x, y, h, color, o, quality);

  function drawSide(f, side, now, dtms) {
    const foe = f.team === 1;
    const col = foe ? '#f87171' : '#5ab0ff';
    const cplx = f.S === 'C';
    const a = analyze(f);
    const hpT = Math.max(0, a.base - (f.extra ?? 0));
    const tv = viewFor(f);
    let dd = disp.get(f.id);
    if (!dd) { dd = { u: U(f.x0), hp: hpT, y: geom(side).cy, uc: tv.uc, s: tv.s, wph: 0, walkT: -1e9, seed: Math.random() * 6, dance: null, nextFun: now + 2500 + Math.random() * 9000 }; disp.set(f.id, dd); }
    // zoom : très rapide (≈ immédiat) pour que le bonhomme soit toujours visible dans son domaine
    const kz = 1 - Math.exp(-dtms / 55);
    dd.uc += (tv.uc - dd.uc) * kz;
    dd.s = Math.exp(Math.log(dd.s) + (Math.log(tv.s) - Math.log(dd.s)) * kz);
    const g = geom(side, f.id);
    if (now >= holdUntil) dd.hp += (hpT - dd.hp) * (1 - Math.exp(-dtms / 280));
    const rr = g.R * Math.sqrt(Math.max(0, dd.hp) / MAX_PV);
    const zoomed = g.s < 0.98;
    // boule : cercle pointillé = domaine ; disque intérieur ∝ PV
    ctx.save();
    ctx.lineWidth = 1.5; ctx.strokeStyle = zoomed ? '#fbbf24aa' : '#2f3b58'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = cplx ? 'rgba(192,132,252,.16)' : foe ? 'rgba(248,113,113,.13)' : 'rgba(90,176,255,.14)';
    ctx.beginPath(); ctx.arc(g.cx, g.cy, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = cplx ? '#c084fc' : col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(g.cx, g.cy, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#3b4968'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(g.cx - g.R, g.cy); ctx.lineTo(g.cx + g.R, g.cy); ctx.stroke();
    ctx.restore();
    if (!f.alive) { drawRig(ctx, g.cx, g.cy + g.R * 0.1, g.R * 0.7, '#64748b', poseOf('dead', {}), { dead: true, alpha: 0.7, quality, face: foe ? -1 : 1 }); label(f, g); return g; }

    ctx.save();
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R * 1.0, 0, Math.PI * 2); ctx.clip(); // tout ce qui dépasse de la fenêtre zoomée est coupé
    // D sur le diamètre
    ctx.lineWidth = 5; ctx.lineCap = 'butt'; ctx.strokeStyle = cplx ? '#c084fc' : col;
    for (const I of f.D) {
      const a1 = Math.max(-1.1, Math.min(1.1, uz(I.lo, g))), b1 = Math.max(-1.1, Math.min(1.1, uz(I.hi, g)));
      if (b1 - a1 < 1e-6 && Math.abs(a1) >= 1.1) continue;
      ctx.beginPath(); ctx.moveTo(g.cx + a1 * g.R * 0.94, g.cy); ctx.lineTo(g.cx + Math.max(b1, a1 + 0.012) * g.R * 0.94, g.cy); ctx.stroke();
    }
    const cv = curveOf(f, g);
    ctx.lineWidth = 2; ctx.strokeStyle = '#e8edf7'; ctx.lineJoin = 'round';
    for (const L of cv.lines) { ctx.beginPath(); L.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    for (const d of cv.dots) {
      ctx.beginPath(); ctx.arc(d.x, d.y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = d.closed ? '#e8edf7' : '#0f1420'; ctx.fill(); ctx.strokeStyle = '#e8edf7'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    for (const h of holes(f.D)) {
      if (Math.abs(uz(h, g)) > 1.05) continue;
      ctx.beginPath(); ctx.arc(xOf(h, g), g.cy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0f1420'; ctx.fill(); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.stroke();
    }
    for (const c of cuts) if (c.id === f.id) {
      const k = 1 - (now - c.t0) / 1600;
      if (k <= 0) continue;
      ctx.strokeStyle = `rgba(248,113,113,${k})`; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(xOf(c.x, g) - 3, g.cy); ctx.lineTo(xOf(c.x, g) + 3, g.cy); ctx.stroke();
    }
    ctx.restore();

    // personnage : STRICTEMENT dans son domaine (jamais interpolé à travers un trou)
    const an = anim.get(f.id);
    const falling = an && an.kind === 'fall';
    const compOf = (x) => f.D.findIndex((I) => x >= I.lo - 1e-12 && x <= I.hi + 1e-12);
    const it = compOf(f.x0);
    const u0 = dd.u;
    if (falling || it < 0) dd.u = U(f.x0);
    else {
      const ic = compOf(Xu(dd.u));
      if (ic !== it) dd.u = U(f.x0); // autre composante : saut direct (pas de traversée du trou)
      else dd.u += (U(f.x0) - dd.u) * (1 - Math.exp(-dtms / 110));
      const I = f.D[it];
      dd.u = Math.min(Math.max(dd.u, U(I.lo)), U(I.hi));
    }
    { const dpx = (Math.abs(dd.u - u0) / g.s) * g.R * 0.94; if (dpx > 0.012 * dtms && dpx < g.R) { dd.walkT = now; dd.wph += dpx / (g.R * 0.3); } }
    const ux = xClamp(f.x0, g);
    const xs = Xu(dd.u);
    let px = g.cx + Math.max(-1, Math.min(1, (dd.u - g.uc) / g.s)) * g.R * 0.94;
    let py = realOf(f.g, falling ? f.x0 : xs);
    py = Number.isNaN(py) ? dd.y : yOf(py, g);
    dd.y = py;
    let alpha = 1, glow = 0, white = 0, pk = null, po = { t: now / 1000, seed: dd.seed };
    const dir = foe ? 1 : -1; // direction de recul (opposée à l'adversaire)
    if (an) {
      const t = (now - an.t0) / an.dur;
      if (t < 0) { if (an.kind === 'fall') px = xClamp(an.from, g); }
      else if (t >= 1) anim.delete(f.id);
      else { pk = an.kind; po.k = t; }
      if (t < 0 || t >= 1) { /* pas d'animation en cours */ }
      else if (an.kind === 'hit') { px += dir * 16 * Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t); white = Math.max(0, 1 - t * 3); glow = 1 - t; }
      else if (an.kind === 'cast') { glow = Math.sin(Math.PI * t); px -= dir * 10 * Math.sin(Math.PI * t); }
      else if (an.kind === 'heal') { glow = 1 - t; }
      else if (an.kind === 'block') { glow = 1 - t; px -= dir * 5 * Math.sin(Math.PI * t); }
      else if (an.kind === 'fall') {
        const fx = xClamp(an.from, g);
        if (t < 0.45) { const e = (t / 0.45) ** 2; px = fx; py = py + e * g.R * 0.8; alpha = 1 - 0.6 * e; }
        else { const k = (t - 0.45) / 0.55; px = fx + (ux - fx) * k; py = py + (1 - k) * g.R * 0.8 - Math.abs(Math.sin(k * Math.PI * 4)) * 8; alpha = 0.4 + 0.6 * k; }
      }
    }
    const shield = FINITE.includes(f.S) ? '#4ade80' : cplx ? '#c084fc' : null;
    const lk = look(f) ?? {};
    const bt = beat();
    const fb = bt ?? { b: Math.floor(now / 500), ph: (now / 500) % 1 };
    const isActing = st.curId === f.id;
    if (!pk) {
      if (dd.dance && now >= dd.dance.until) dd.dance = null;
      if (!dd.dance && bt && !isActing && now > dd.nextFun) { dd.dance = { until: now + 4000 + Math.random() * 4000, style: DANCES[(Math.random() * DANCES.length) | 0] }; dd.nextFun = dd.dance.until + 7000 + Math.random() * 12000; }
      if (dd.dance) { pk = 'dance'; po = { ph: fb.ph, b: fb.b, style: dd.dance.style, seed: dd.seed }; }
      else if (now - dd.walkT < 160) { pk = 'walk'; po = { ph: dd.wph % 1 }; }
      else if (isActing) { pk = 'think'; }
      else pk = 'idle';
    }
    const pose = poseOf(pk, po);
    drawRig(ctx, px, py, g.R * 0.66, lk.color ?? (foe ? '#fca5a5' : '#93c5fd'), pose, { alpha, shield, glow, white, acc: lk.acc, outfit: lk.outfit, face: foe ? -1 : 1, quality, rot: 0 });
    label(f, g);
    const acting = st.curId === f.id || anim.get(f.id)?.kind === 'cast';
    if (acting) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 180);
      ctx.save(); ctx.strokeStyle = foe ? '#f87171' : '#5ab0ff'; ctx.lineWidth = 3 + 2 * pulse; ctx.globalAlpha = 0.45 + 0.35 * pulse;
      ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R + 5, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('▼', g.cx, g.cy - g.R - 9);
    }
    return g;
  }

  function label(f, g) {
    ctx.textAlign = 'center';
    ctx.fillStyle = f.team === 1 ? '#fca5a5' : '#93c5fd'; ctx.font = 'bold 13px system-ui';
    ctx.fillText(f.name.slice(0, 16), g.cx, g.cy + g.R + 15);
    ctx.fillStyle = '#93a0bd'; ctx.font = '11px system-ui';
    const z = g.s < 0.98 ? `  ×${Math.min(999, Math.round(1 / g.s))}` : '';
    ctx.fillText(`x₀=${parseFloat(f.x0.toPrecision(3))}${z}`, g.cx, g.cy + g.R + 29);
  }

  function bubbleDraw(b, now, sides) {
    const side = sides.get(b.id);
    if (side === undefined) return;
    const t = (now - b.t0) / b.dur;
    if (t < 0 || t >= 1) return;
    const g = geom(side, b.id);
    const al = Math.min(1, t * 8, (1 - t) * 6);
    ctx.save(); ctx.globalAlpha = al;
    ctx.font = '12px system-ui'; ctx.textAlign = 'left';
    const maxW = g.R * 1.75, words = b.text.split(' '), lines = [];
    let cur = '';
    for (const w of words) { const test = cur ? `${cur} ${w}` : w; if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
    if (cur) lines.push(cur);
    const lw = Math.max(...lines.map((l) => ctx.measureText(l).width)), bw = lw + 16, bh = lines.length * 15 + 10;
    const bx = g.cx - bw / 2, by = g.cy + g.R * 0.32 - bh / 2 - t * 6;
    ctx.fillStyle = b.team === 1 ? 'rgba(80,20,28,.88)' : 'rgba(18,40,72,.88)'; ctx.strokeStyle = b.team === 1 ? '#f87171' : '#5ab0ff'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 9) : ctx.rect(bx, by, bw, bh); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; lines.forEach((l, i) => ctx.fillText(l, bx + 8, by + 15 + i * 15));
    ctx.restore();
  }

  function drawScene(pair, now, dtms, ox) {
    const L = fighter(pair.leftId), Rt = fighter(pair.rightId);
    if (!L || !Rt) return;
    ctx.save(); ctx.translate(ox, 0);
    drawSide(L, 0, now, dtms); drawSide(Rt, 1, now, dtms);
    ctx.restore();
  }

  function frame(rnow) {
    if (!canvas.isConnected) running = false;
    raf = running ? requestAnimationFrame(frame) : 0;
    if (!st) return;
    const busy = fly.length || bolts.length || parts.length || floats.length || rings.length || bubbles.length || slide || shake || flash || anim.size || sched.length || proj;
    if (!busy && rnow - lastDraw < 33) return; // au repos : 30 images/s suffisent
    const dtRaw = rnow - (lastDraw || rnow); lastDraw = rnow;
    vt += Math.min(100, rnow - (lastR || rnow)) * (rnow < slowUntil ? 0.35 : 1); lastR = rnow;
    const now = vt;
    ema += (Math.min(200, dtRaw) - ema) * 0.08;
    const mode = settingsPerf();
    if (mode === 'auto' && quality && busy) { if (ema > 40) slow += dtRaw; else slow = Math.max(0, slow - dtRaw); if (slow > 1800) { quality = 0; resize(); } }
    if (mode === 'low' && quality) { quality = 0; resize(); }
    if (mode === 'high' && !quality) { quality = 1; resize(); }
    ctx.clearRect(0, 0, W, H);
    const dtms = Math.min(100, now - (lastNow || now)); lastNow = now;
    for (let i = sched.length - 1; i >= 0; i--) if (now >= sched[i].t) { const a = sched[i]; sched.splice(i, 1); a.fn(now); }
    const pair = pairNow();
    if (!fighter(pair.leftId) || !fighter(pair.rightId)) return;
    ctx.save();
    // caméra : suit le projectile (léger zoom + recentrage), puis revient
    const live = proj && now - proj.t < 140;
    const tz = live ? 1.1 : 1, tx = live ? W / 2 + (proj.x - W / 2) * 0.6 : W / 2, ty = live ? H / 2 + (proj.y - H / 2) * 0.6 : H / 2;
    const kc = 1 - Math.exp(-dtms / (live ? 240 : 420));
    cam.z += (tz - cam.z) * kc; cam.x += (tx - cam.x) * kc; cam.y += (ty - cam.y) * kc;
    ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
    if (shake) {
      const k = (now - shake.t0) / shake.dur;
      if (k >= 1) shake = null;
      else { const a = shake.amp * (1 - k); ctx.translate((Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a); }
    }
    if (slide) {
      const k = (now - slide.t0) / slide.dur;
      if (k >= 1) slide = null;
      else {
        const e = ease(k);
        drawScene(slide.from, now, dtms, -slide.dir * e * W);
        drawScene(pair, now, dtms, slide.dir * (1 - e) * W);
      }
    }
    if (!slide) drawScene(pair, now, dtms, 0);
    proj = proj && now - proj.t < 400 ? proj : null;
    for (let i = arrows.length - 1; i >= 0; i--) {
      const ar = arrows[i], k = (now - ar.t0) / ar.dur;
      if (k >= 1) { arrows.splice(i, 1); continue; }
      if (k < 0) continue;
      const sa = pair.leftId === ar.a ? 0 : pair.rightId === ar.a ? 1 : -1, sb = pair.leftId === ar.t ? 0 : pair.rightId === ar.t ? 1 : -1;
      if (sa < 0 || sb < 0 || sa === sb) continue;
      const A = geom(sa, ar.a), B = geom(sb, ar.t), dirx = Math.sign(B.cx - A.cx) || 1;
      const x1 = A.cx + dirx * A.R * 1.04, x2 = B.cx - dirx * B.R * 1.04, y0 = A.cy - A.R * 1.02;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 3) * 0.8; ctx.strokeStyle = sa === 0 ? '#5ab0ff' : '#f87171'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 3;
      ctx.setLineDash([9, 7]); ctx.lineDashOffset = -now / 28; ctx.beginPath(); ctx.moveTo(x1, y0); ctx.quadraticCurveTo((x1 + x2) / 2, y0 - A.R * 0.35, x2, y0); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x2, y0); ctx.lineTo(x2 - dirx * 11, y0 - 7); ctx.lineTo(x2 - dirx * 11, y0 + 7); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    const sides = new Map([[pair.leftId, 0], [pair.rightId, 1]]);
    // ondes de choc
    for (let i = rings.length - 1; i >= 0; i--) {
      const p = rings[i], t = (now - p.t0) / p.dur;
      if (t < 0) continue;
      if (t >= 1) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = (1 - t) * 0.9; ctx.strokeStyle = p.col; ctx.lineWidth = p.w * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * ease(t), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // nombres en vol
    for (let i = fly.length - 1; i >= 0; i--) {
      const p = fly[i], t = (now - p.t0) / p.dur;
      if (t < 0) continue;
      if (t >= 1) {
        cuts.push({ id: p.tid, x: p.x, t0: now }); burst(p.tx, p.ty, '#fbbf24', 12, now); ring(p.tx, p.ty, '#fbbf24', now, 6, 30, 5);
        floats.push({ txt: '✕', x: p.tx, y: p.ty, t0: now, dur: 600, col: '#f87171', size: 18 }); fly.splice(i, 1); continue;
      }
      const k = ease(t);
      const x = p.sx + (p.tx - p.sx) * k, y = p.sy + (p.ty - p.sy) * k - Math.sin(Math.PI * k) * 38;
      proj = { x, y, t: now };
      p.trail = p.trail ?? []; p.trail.push([x, y]); if (p.trail.length > 16) p.trail.shift();
      p.trail.forEach(([tx2, ty2], j) => { ctx.globalAlpha = (j / p.trail.length) * 0.5; ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(tx2, ty2, 1.5 + (j / p.trail.length) * 4, 0, Math.PI * 2); ctx.fill(); });
      if (quality && Math.random() < 0.5) parts.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, r: 1.5 + Math.random() * 1.5, col: '#fde68a', t0: now, dur: 450 });
      ctx.globalAlpha = 1; if (quality) { ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 16; }
      ctx.fillStyle = '#fde68a'; ctx.font = `bold ${17 + 5 * Math.sin(Math.PI * k)}px system-ui`; ctx.textAlign = 'center';
      ctx.fillText(p.txt, x, y); ctx.shadowBlur = 0;
    }
    // projectiles de sort
    for (let i = bolts.length - 1; i >= 0; i--) {
      const p = bolts[i], t = (now - p.t0) / p.dur;
      if (t < 0) continue;
      if (t >= 1) { bolts.splice(i, 1); continue; }
      const k = ease(t);
      const x = p.sx + (p.tx - p.sx) * k, y = p.sy + (p.ty - p.sy) * k - Math.sin(Math.PI * k) * p.arc;
      proj = { x, y, t: now };
      p.trail.push([x, y]); if (p.trail.length > 22) p.trail.shift();
      p.trail.forEach(([tx2, ty2], j) => { ctx.globalAlpha = (j / p.trail.length) * 0.55; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(tx2, ty2, 2 + (j / p.trail.length) * 7, 0, Math.PI * 2); ctx.fill(); });
      if (quality && Math.random() < 0.6) parts.push({ x, y, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, r: 1.5 + Math.random() * 2, col: p.col, t0: now, dur: 500 });
      ctx.globalAlpha = 1; if (quality) { ctx.shadowColor = p.col; ctx.shadowBlur = 24; } ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 7 + 2 * Math.sin(now / 60), 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      if (p.label) { ctx.fillStyle = '#fde68a'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(p.label, x, y - 16); }
    }
    // particules
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i], t = (now - p.t0) / p.dur;
      if (t < 0) continue;
      if (t >= 1) { parts.splice(i, 1); continue; }
      const gr = p.up ? -50 : 60;
      ctx.globalAlpha = 1 - t; ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x + p.vx * t, p.y + p.vy * t + gr * t * t, p.r * (1 - 0.5 * t), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // textes flottants (légère « pop » d'échelle)
    for (let i = floats.length - 1; i >= 0; i--) {
      const p = floats[i], t = (now - p.t0) / p.dur;
      if (t < 0) continue;
      if (t >= 1) { floats.splice(i, 1); continue; }
      const pop = 1 + 0.5 * Math.max(0, 1 - t * 6);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2); ctx.fillStyle = p.col; ctx.font = `bold ${(p.size ?? 18) * pop}px system-ui`; ctx.textAlign = 'center';
      ctx.strokeStyle = '#000a'; ctx.lineWidth = 3; ctx.strokeText(p.txt, p.x, p.y - t * 34);
      ctx.fillText(p.txt, p.x, p.y - t * 34); ctx.globalAlpha = 1;
    }
    for (const b of bubbles) bubbleDraw(b, now, sides);
    for (let i = bubbles.length - 1; i >= 0; i--) if (now - bubbles[i].t0 > bubbles[i].dur) bubbles.splice(i, 1);
    for (let i = cuts.length - 1; i >= 0; i--) if (now - cuts[i].t0 > 1600) cuts.splice(i, 1);
    ctx.restore();
    if (caption) {
      const k = (now - caption.t0) / caption.dur;
      if (k >= 1) caption = null;
      else if (k >= 0) {
        const al = Math.min(1, k * 10, (1 - k) * 6);
        ctx.save(); ctx.globalAlpha = al; ctx.textAlign = 'center';
        const fs = Math.max(11, Math.min(caption.big ? 18 : 13, W * (caption.big ? 0.04 : 0.03))), y = caption.big ? H * 0.16 : H * 0.12;
        ctx.font = `bold ${fs}px system-ui`;
        const tw = Math.max(ctx.measureText(caption.head).width, caption.sub ? ctx.measureText(caption.sub).width : 0) + 36, th = caption.sub ? fs * 2.6 : fs * 1.9;
        ctx.fillStyle = 'rgba(8,12,24,.82)'; ctx.strokeStyle = caption.col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - tw / 2, y - th / 2, tw, th, 12) : ctx.rect(W / 2 - tw / 2, y - th / 2, tw, th); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillText(caption.head, W / 2, y - (caption.sub ? fs * 0.25 : -fs * 0.3));
        if (caption.sub) { ctx.fillStyle = '#fde68a'; ctx.font = `${fs * 0.75}px system-ui`; ctx.fillText(caption.sub, W / 2, y + fs * 0.85); }
        ctx.restore();
      }
    }
    // flash plein écran (coup important / bord rouge si on est touché)
    if (flash) {
      const t = (now - flash.t0) / flash.dur;
      if (t >= 1) flash = null;
      else if (t >= 0) {
        ctx.save(); ctx.globalAlpha = (1 - t) * flash.a;
        if (flash.edge) {
          const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.65);
          gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, flash.col); ctx.fillStyle = gr;
        } else ctx.fillStyle = flash.col;
        ctx.fillRect(0, 0, W, H); ctx.restore();
      }
    }
  }

  function burst(x, y, col, n, now, up = false) {
    n = Math.round(n * (quality ? 0.7 : 0.35));
    for (let i = 0; i < n && parts.length < (quality ? 160 : 60); i++) {
      const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up ? 50 : 20), r: 2 + Math.random() * 3, col, t0: now, dur: 700 + Math.random() * 600, up });
    }
  }
  function ring(x, y, col, now, r0 = 8, r1 = 70, w = 4, dur = 650) { rings.push({ x, y, col, t0: now, dur, r0, r1, w }); }

  canvas.addEventListener('pointerdown', (e) => {
    if (!st || !st.canPick || !onPick) return;
    const r = canvas.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    const pr = pairNow();
    const side = pr.leftId === st.pickId ? 0 : 1;
    const g = geom(side, st.pickId);
    if (Math.hypot(px - g.cx, py - g.cy) > g.R * 1.25) return;
    const u = Math.max(-0.99, Math.min(0.99, g.uc + ((px - g.cx) / (g.R * 0.94)) * g.s));
    onPick(Xu(u));
  });

  // Paire (gauche, droite) à montrer pour un coup acteur → cible
  function shotPair(actorId, targetId) {
    const A = fighter(actorId), T = fighter(targetId);
    if (!A || !T) return null;
    if (A.id === T.id) return A.team === 0 ? { leftId: A.id, rightId: st.rightId } : { leftId: st.leftId, rightId: A.id };
    if (A.team === T.team) return { leftId: A.id, rightId: T.id };
    return A.team === 0 ? { leftId: A.id, rightId: T.id } : { leftId: T.id, rightId: A.id };
  }
  function startSlide(to, dir, now) {
    const from = pairNow();
    slide = { t0: now, dur: dir > 0 ? 1100 : 900, dir, from };
    ov = to;
  }

  return {
    resize,
    set(G, opts) { st = { G, ...opts }; },
    start() {
      if (running) return; running = true; lastR = 0; lastDraw = 0; resize(); raf = requestAnimationFrame(frame);
      if (!ro && window.ResizeObserver && canvas.parentElement) { ro = new ResizeObserver(() => { const r = canvas.parentElement.getBoundingClientRect(); if (`${Math.max(260, r.width || 320)}x${Math.round(r.height)}` !== lastSize) resize(); }); ro.observe(canvas.parentElement); }
    },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    // danse à la demande (le joueur ou n'importe quel combattant) : style libre, durée en ms
    dance(id, style = null, ms = 6000) { const dd = disp.get(id); if (!dd) return false; dd.dance = { until: vt + ms, style: style && DANCES.includes(style) ? style : DANCES[(Math.random() * DANCES.length) | 0] }; dd.nextFun = dd.dance.until + 6000; return true; },
    stopDance(id) { const dd = disp.get(id); if (dd) { dd.dance = null; dd.nextFun = vt + 8000; } },
    emote(id, emoji) { const f = fighter(id); this.bubble(id, emoji, f?.team ?? 0, 2400); this.dance(id, EMO_DANCE[emoji], 2800); },
    bubble(id, text, team = 0, dur = 3600) { bubbles.push({ id, text, team, t0: vt, dur }); },
    // info : { actorId, targetId, text, removed:[nombres], dPV, fell:[{id, from}], blocked, rupture, dead }
    // renvoie la durée totale (ms) de la mise en scène ; hitMs = instant d'impact
    play(info) {
      if (!st) return 0;
      const now = vt;
      // Caméra : un acteur ou une cible hors champ → on interrompt, on glisse vers eux, on suit le coup, puis on revient
      let delay = 0, shot = false;
      const cur = pairNow();
      const inPair = (id) => id === cur.leftId || id === cur.rightId;
      if (!inPair(info.actorId) || !inPair(info.targetId)) {
        const sp = shotPair(info.actorId, info.targetId);
        if (sp) { startSlide(sp, 1, now); delay = 1900; shot = true; }
      }
      const pr = pairNow();
      {
        const A = fighter(info.actorId), T2 = fighter(info.targetId);
        if (A && T2 && (A.id !== T2.id || shot)) {
          const nm = A.id === T2.id ? A.name : `${A.name}  ➜  ${T2.name}`;
          caption = { head: nm, sub: info.text || '', col: A.team === 1 ? '#f87171' : '#5ab0ff', t0: now, dur: shot ? delay + 500 : 1700, big: shot };
        }
      }
      const side = (id) => (id === pr.leftId ? 0 : id === pr.rightId ? 1 : -1);
      const as = side(info.actorId), ts = side(info.targetId);
      const t0 = now + delay;
      if (info.actorId !== info.targetId) arrows.push({ a: info.actorId, t: info.targetId, t0: t0 + 150, dur: 1900 });
      let T = 500; // instant d'impact (ms après le lancement)
      if (as >= 0) {
        anim.set(info.actorId, { kind: 'cast', t0, dur: 900 });
        const ga = geom(as, info.actorId);
        const col = as === 0 ? '#5ab0ff' : '#f87171';
        // charge : l'énergie se rassemble autour de l'attaquant
        sched.push({ t: t0, fn: (n) => { ring(ga.cx, ga.cy, col, n, ga.R * 0.7, ga.R * 0.15, 3, 420); ring(ga.cx, ga.cy, '#fde68a', n + 120, ga.R * 0.55, ga.R * 0.1, 2, 380); } });
        if (info.rupture) floats.push({ txt: 'RUPTURE', x: ga.cx, y: ga.cy - ga.R * 0.9, t0, dur: 1900, col: '#ef4444', size: 21 });
      }
      if (ts >= 0) {
        const g = geom(ts, info.targetId), ga = as >= 0 ? geom(as, info.actorId) : { cx: g.cx, cy: g.cy - g.R * 1.4, R: g.R };
        const nums = info.removed?.length ? info.removed.slice(0, 6) : [];
        const attack = as !== ts;
        if (attack && nums.length) {
          nums.forEach((x, i) => fly.push({ txt: parseFloat(x.toPrecision(3)).toString(), sx: ga.cx, sy: ga.cy - ga.R * 0.3, tx: xClamp(x, g), ty: g.cy, x, tid: info.targetId, t0: t0 + 450 + 130 * i, dur: 1000 }));
          T = 450 + 130 * (nums.length - 1) + 1000;
        } else if (attack) {
          bolts.push({ sx: ga.cx, sy: ga.cy - ga.R * 0.3, tx: g.cx, ty: g.cy - g.R * 0.1, t0: t0 + 450, dur: 1000, col: info.dPV >= 0.5 ? '#f87171' : '#5ab0ff', arc: 46, trail: [], label: info.text || '' });
          T = 1450;
        } else if (!info.text && Math.abs(info.dPV) < 0.5) {
          T = 300;
        } else {
          const col = info.dPV <= -0.5 ? '#4ade80' : '#5ab0ff';
          sched.push({ t: t0 + 300, fn: (n) => { burst(g.cx, g.cy, col, 26, n, true); ring(g.cx, g.cy, col, n, 10, g.R * 0.9, 4, 800); floats.push({ txt: info.text || '', x: g.cx, y: g.cy - g.R * 0.35, t0: n, dur: 1600, col: '#fde68a', size: 16 }); } });
          T = 700;
        }
        const tHit = t0 + T;
        if (info.blocked) {
          anim.set(info.targetId, { kind: 'block', t0: tHit, dur: 700 });
          sched.push({ t: tHit, fn: (n) => { ring(g.cx, g.cy, '#4ade80', n, g.R * 0.3, g.R * 1.05, 5, 700); burst(g.cx, g.cy, '#4ade80', 14, n); floats.push({ txt: 'BLOQUÉ', x: g.cx, y: g.cy - g.R * 0.5, t0: n, dur: 1600, col: '#4ade80', size: 20 }); } });
        } else if (info.dPV >= 0.5) {
          anim.set(info.targetId, { kind: 'hit', t0: tHit, dur: 900 });
          const big = info.dPV >= 10;
          sched.push({ t: tHit, fn: (n) => {
            burst(g.cx, g.cy, '#f87171', 18 + Math.min(34, Math.round(info.dPV / 2.5)), n);
            burst(g.cx, g.cy, '#fde68a', 8, n);
            ring(g.cx, g.cy, '#f87171', n, 6, g.R * (big ? 1.25 : 0.8), big ? 7 : 4, big ? 850 : 600);
            if (big) ring(g.cx, g.cy, '#ffffff', n + 70, 4, g.R * 0.9, 3, 600);
            if (big) shake = { t0: n, dur: 650, amp: Math.min(14, 4 + info.dPV / 5) };
            if (info.dPV >= 25 || info.dead) slowUntil = performance.now() + 900; // ralenti dramatique
            if (info.dPV >= 15 || info.dead) { const dA = disp.get(info.actorId); if (dA) { dA.dance = { until: n + 3600, style: DANCES[(Math.random() * DANCES.length) | 0] }; dA.nextFun = n + 12000; } }
            if (big || ts === 0) flash = { t0: n, dur: big ? 420 : 300, a: big ? 0.5 : 0.35, col: big ? '#ffffff' : '#ef4444', edge: !big };
            floats.push({ txt: `−${info.dPV.toFixed(1)}`, x: g.cx, y: g.cy - g.R * 0.45, t0: n, dur: 2100, col: big ? '#ff5252' : '#f87171', size: big ? 32 : 24 });
            if (info.dead) { burst(g.cx, g.cy, '#ffffff', 40, n); ring(g.cx, g.cy, '#ffffff', n + 150, 10, g.R * 1.6, 6, 1100); }
          } });
        } else if (info.dPV <= -0.5) {
          anim.set(info.targetId, { kind: 'heal', t0: tHit, dur: 1000 });
          sched.push({ t: tHit, fn: (n) => { burst(g.cx, g.cy, '#4ade80', 28, n, true); ring(g.cx, g.cy, '#4ade80', n, 8, g.R, 5, 800); floats.push({ txt: `+${(-info.dPV).toFixed(1)}`, x: g.cx, y: g.cy - g.R * 0.45, t0: n, dur: 2100, col: '#4ade80', size: 26 }); } });
        }
      }
      for (const fl of info.fell ?? []) if (side(fl.id) >= 0) anim.set(fl.id, { kind: 'fall', t0: t0 + T + 500, dur: 2000, from: fl.from });
      holdUntil = t0 + T + 80;
      let total = delay + T + 450;
      if (shot) {
        // retour de la caméra sur la paire habituelle une fois le coup terminé
        const tok = ++restoreTok;
        sched.push({ t: now + delay + T + 1300, fn: (n) => { if (tok === restoreTok && ov) startSlide(null, -1, n); } });
        total = delay + T + 1300 + 900;
      }
      this.hitMs = delay + T;
      return total;
    },
    hitMs: 0,
  };
}
