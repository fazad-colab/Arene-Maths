// Squelette articulé 2D : poses (angles) + cinématique directe + dessin. Pur calcul (testable sans navigateur).
// Convention : angles en radians depuis la verticale descendante, positif = vers l'avant ; le dessin est miroité pour regarder à gauche.
import { ITEM, accToOutfit, sanitizeOutfit } from './wardrobe.js';
const TAU = Math.PI * 2;
const S = Math.sin, C = Math.cos;

export const DANCES = ['bounce', 'disco', 'wave', 'robot', 'floss', 'spin'];
const base = () => ({ y: 0, x: 0, air: 0, tor: 0, head: 0, la: [0.12, 0.25], ra: [-0.1, 0.25], ll: [0.04, 0.05], rl: [-0.04, 0.05], rot: 0 });

// t : temps (s) pour le repos ; ph : phase 0..1 de la mesure/pas ; b : numéro de temps entier
export function poseOf(kind, o = {}) {
  const P = base();
  const { t = 0, ph = 0, b = 0, k = 0, style = 'bounce', seed = 0 } = o; // k : progression 0..1 d'une animation ponctuelle
  const a = ph * TAU;
  switch (kind) {
    case 'idle': {
      const br = S(t * 2.1 + seed);
      P.tor = 0.03 * br; P.y = 0.006 * br; P.head = -0.03 * br;
      P.la = [0.14 + 0.05 * br, 0.3]; P.ra = [-0.1 - 0.04 * br, 0.3];
      P.ll = [0.05, 0.08 + 0.03 * br]; P.rl = [-0.05, 0.08 + 0.03 * br];
      break;
    }
    case 'walk': {
      const sw = S(a);
      P.tor = 0.1; P.y = -Math.abs(C(a)) * 0.012;
      P.ll = [0.6 * sw, Math.max(0, -S(a + 1.1)) * 1.0];
      P.rl = [-0.6 * sw, Math.max(0, S(a + 1.1)) * 1.0];
      P.la = [-0.7 * sw, 0.5]; P.ra = [0.7 * sw, 0.5];
      break;
    }
    case 'dance': {
      const s1 = S(a), c1 = C(a), dip = Math.abs(S(a / 2));
      if (style === 'bounce') {
        P.y = 0.03 + 0.05 * dip; P.tor = 0.08 * s1;
        const kn = 0.55 * dip; P.ll = [0.25 + kn * 0.4, kn + 0.2]; P.rl = [-0.25 - kn * 0.4, kn + 0.2];
        P.la = [1.0 + 0.9 * s1, 1.0]; P.ra = [1.0 - 0.9 * s1, 1.0]; P.head = 0.12 * s1;
      } else if (style === 'disco') {
        const even = b % 2 === 0, e = Math.min(1, ph * 3);
        P.x = 0.035 * (even ? 1 : -1) * (1 - e * 0.3); P.tor = even ? 0.14 : -0.14; P.y = 0.03 + 0.02 * dip;
        P.ra = even ? [2.7, 0.1] : [0.5, -1.6]; P.la = even ? [0.5, -1.6] : [2.7, 0.1];
        P.ll = [even ? 0.5 : -0.1, 0.35]; P.rl = [even ? -0.1 : 0.5, 0.35]; P.head = even ? 0.2 : -0.2;
      } else if (style === 'wave') {
        P.y = 0.02 + 0.03 * dip; P.x = 0.03 * S(a / 2);
        P.la = [2.7 + 0.35 * S(a), 0.1 + 0.4 * c1]; P.ra = [2.7 + 0.35 * S(a + Math.PI), 0.1 + 0.4 * -c1];
        P.ll = [0.2, 0.3 + 0.2 * dip]; P.rl = [-0.2, 0.3 + 0.2 * dip]; P.tor = 0.1 * S(a / 2); P.head = 0.15 * S(a / 2);
      } else if (style === 'robot') {
        const st = b % 4, q = Math.PI / 2;
        P.tor = st % 2 ? 0.06 : -0.06; P.y = 0.01;
        P.la = [st === 0 ? q : st === 1 ? 2.7 : st === 2 ? q : 0.3, st === 1 ? 0 : q];
        P.ra = [st === 0 ? 2.7 : st === 1 ? q : st === 2 ? 0.3 : q, st === 0 ? 0 : q];
        P.ll = [st % 2 ? 0.3 : -0.1, 0.1]; P.rl = [st % 2 ? -0.1 : 0.3, 0.1]; P.head = (st - 1.5) * 0.1;
      } else if (style === 'floss') {
        P.x = 0.07 * S(a / 2 * 2); P.y = 0.04; P.tor = 0.1 * S(a);
        P.la = [0.5 + 0.9 * S(a), 0.2]; P.ra = [0.5 - 0.9 * S(a), 0.2];
        P.ll = [0.1 + 0.2 * S(a), 0.45]; P.rl = [-0.1 - 0.2 * S(a), 0.45];
      } else { // spin : petit saut + bras écartés, rotation légère en miroir
        const j = Math.max(0, S(a / 2 * 2 - 0.4));
        P.air = 0.1 * j; P.y = 0.02; P.la = [1.9, 0.1]; P.ra = [1.9, 0.1]; P.tor = 0.05;
        P.ll = [0.3 * j, 0.6 * j + 0.1]; P.rl = [-0.3 * j, 0.6 * j + 0.1]; P.rot = 0;
      }
      break;
    }
    case 'cast': { // armer le bras en arrière, puis lancer vers l'avant
      if (k < 0.4) { const e = k / 0.4; P.ra = [-1.4 * e, 0.6 * e]; P.la = [0.9 * e, 0.5]; P.tor = -0.25 * e; P.y = 0.04 * e; P.ll = [0.3 * e, 0.4 * e]; P.rl = [-0.5 * e, 0.3 * e]; P.head = -0.1 * e; }
      else { const e = Math.min(1, (k - 0.4) / 0.25); const back = 1 - e; P.ra = [-1.4 * back + 2.0 * e, 0.6 * back + 0.1 * e]; P.la = [0.9 * back + 0.2 * e, 0.5]; P.tor = -0.25 * back + 0.3 * e; P.x = 0.03 * e; P.y = 0.03 * e; P.ll = [0.5 * e, 0.5 * e]; P.rl = [-0.6 * e, 0.2]; }
      break;
    }
    case 'hit': { // recul, tête en arrière, bras qui battent
      const d = Math.exp(-k * 3), w = S(k * 18) * d;
      P.tor = -0.55 * d; P.head = -0.4 * d; P.x = -0.05 * d; P.y = 0.05 * d;
      P.la = [1.8 * d + 0.3 * w, 0.4]; P.ra = [2.2 * d - 0.3 * w, 0.4];
      P.ll = [0.4 * d, 0.7 * d]; P.rl = [-0.5 * d, 0.5 * d];
      break;
    }
    case 'block': {
      const e = Math.min(1, k * 5);
      P.la = [1.5 * e + 0.1, 2.2 * e]; P.ra = [1.5 * e - 0.1, 2.0 * e]; P.tor = 0.15 * e; P.y = 0.06 * e;
      P.ll = [0.5 * e, 0.8 * e]; P.rl = [-0.3 * e, 0.4 * e];
      break;
    }
    case 'heal': {
      const e = Math.min(1, k * 3), up = S(k * 8) * 0.12;
      P.la = [2.7 * e + up, 0.2]; P.ra = [2.7 * e - up, 0.2]; P.head = -0.2 * e; P.tor = -0.05 * e; P.y = -0.01 * e;
      break;
    }
    case 'fall': {
      P.la = [2.6 + 0.4 * S(k * 30), 0.3]; P.ra = [2.5 - 0.4 * S(k * 30), 0.3]; P.ll = [0.7, 0.3]; P.rl = [-0.7, 0.3]; P.tor = 0.1; P.head = -0.2;
      break;
    }
    case 'dead': {
      P.la = [0.8, 0.2]; P.ra = [-0.8, 0.2]; P.ll = [0.3, 0.1]; P.rl = [-0.3, 0.1]; P.head = 0.4;
      break;
    }
    case 'think': { // main au menton quand c'est son tour
      const br = S(t * 3 + seed);
      P.ra = [2.3, 2.3]; P.tor = 0.04 * br; P.head = 0.15 + 0.05 * br; P.y = 0.004 * br;
      P.la = [0.15, 0.3]; P.ll = [0.08, 0.1]; P.rl = [-0.06, 0.1];
      break;
    }
    default: break;
  }
  return P;
}

// Points articulés (repère : pied au sol en (0,0), y vers le bas) — exporté pour les tests (pieds ≤ sol, membres de longueur fixe)
export function joints(P, h) {
  const L = { tor: 0.3 * h, ua: 0.17 * h, fa: 0.16 * h, th: 0.22 * h, sh: 0.22 * h, hd: 0.095 * h };
  const hip = { x: P.x * h, y: -0.44 * h + P.y * h };
  const dir = (ang, len, from) => ({ x: from.x + len * S(ang), y: from.y + len * C(ang) });
  const up = (ang, len, from) => ({ x: from.x + len * S(ang), y: from.y - len * C(ang) });
  const sho = up(P.tor, L.tor, hip);
  const headC = up(P.tor + P.head, L.hd * 1.7, sho);
  const arm = (a) => { const e = dir(a[0], L.ua, sho); const w = dir(a[0] + a[1], L.fa, e); return [sho, e, w]; };
  const leg = (l) => { const k = dir(l[0], L.th, hip); const f = dir(l[0] - l[1], L.sh, k); return [hip, k, f]; };
  const out = { hip, sho, headC, hr: L.hd, la: arm(P.la), ra: arm(P.ra), ll: leg(P.ll), rl: leg(P.rl) };
  // mise au sol : le pied le plus bas touche y = 0 (sauf saut)
  const lowest = Math.max(out.ll[2].y, out.rl[2].y);
  const shift = -lowest - P.air * h;
  const mv = (p) => { p.y += shift; };
  [out.hip, out.sho, out.headC, ...out.la, ...out.ra, ...out.ll, ...out.rl].forEach((p, i, arr) => { if (arr.indexOf(p) === i) mv(p); });
  return out;
}

// ---- vêtements et accessoires (voir wardrobe.js) ----
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
function seg(ctx, a, b, t0, t1, col, w) { const p = lerp(a, b, t0), q = lerp(a, b, t1); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }

function headItem(ctx, it, q) { // repère : centre de la tête, q = rayon
  ctx.fillStyle = it.c; ctx.strokeStyle = it.c; ctx.lineWidth = 2.2;
  switch (it.shape) {
    case 'hat': ctx.fillRect(-q * 1.5, -q * 1.15, q * 3, 3); ctx.fillRect(-q * 0.9, -q * 2.3, q * 1.8, q * 1.2); break;
    case 'crown': ctx.beginPath(); ctx.moveTo(-q, -q); ctx.lineTo(-q, -q * 2); ctx.lineTo(-q * 0.4, -q * 1.4); ctx.lineTo(0, -q * 2.1); ctx.lineTo(q * 0.4, -q * 1.4); ctx.lineTo(q, -q * 2); ctx.lineTo(q, -q); ctx.closePath(); ctx.fill(); break;
    case 'halo': ctx.beginPath(); ctx.ellipse(0, -q * 1.6, q * 0.9, q * 0.3, 0, 0, 7); ctx.stroke(); break;
    case 'band': ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-q, -q * 0.4); ctx.lineTo(q, -q * 0.4); ctx.stroke(); break;
    case 'cap': ctx.beginPath(); ctx.arc(0, -q * 0.35, q * 1.02, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.fillRect(q * 0.2, -q * 0.45, q * 1.1, q * 0.22); break;
    case 'beanie': ctx.beginPath(); ctx.arc(0, -q * 0.3, q * 1.08, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -q * 1.45, q * 0.28, 0, 7); ctx.fill(); break;
    case 'wizard': ctx.beginPath(); ctx.moveTo(-q * 1.2, -q * 0.9); ctx.lineTo(q * 1.2, -q * 0.9); ctx.lineTo(q * 0.15, -q * 3.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = it.c2; ctx.fillRect(-q * 0.9, -q * 1.25, q * 1.8, q * 0.28); break;
    case 'helmet': ctx.beginPath(); ctx.arc(0, -q * 0.1, q * 1.12, Math.PI, 0); ctx.lineTo(q * 1.12, q * 0.25); ctx.lineTo(-q * 1.12, q * 0.25); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#0f172a'; ctx.fillRect(-q * 0.15, -q * 0.25, q * 1.3, q * 0.34); break;
    case 'phones': ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -q * 0.15, q * 1.15, Math.PI, 0); ctx.stroke(); ctx.fillRect(-q * 1.35, -q * 0.3, q * 0.4, q * 0.8); ctx.fillRect(q * 0.95, -q * 0.3, q * 0.4, q * 0.8); break;
    // visage
    case 'glasses': ctx.strokeStyle = '#e5e7eb'; ctx.beginPath(); ctx.arc(-q * 0.45, 0, q * 0.38, 0, 7); ctx.moveTo(q * 0.83, 0); ctx.arc(q * 0.45, 0, q * 0.38, 0, 7); ctx.moveTo(-q * 0.07, 0); ctx.lineTo(q * 0.07, 0); ctx.stroke(); break;
    case 'shades': ctx.fillRect(-q * 0.95, -q * 0.25, q * 0.85, q * 0.5); ctx.fillRect(q * 0.1, -q * 0.25, q * 0.85, q * 0.5); ctx.fillRect(-q * 0.15, -q * 0.12, q * 0.3, q * 0.1); break;
    case 'mask': ctx.beginPath(); ctx.ellipse(0, q * 0.05, q * 0.98, q * 1.05, 0, 0, 7); ctx.fill(); ctx.strokeStyle = it.c2; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-q * 0.7, -q * 0.1); ctx.lineTo(-q * 0.2, q * 0.1); ctx.moveTo(q * 0.7, -q * 0.1); ctx.lineTo(q * 0.2, q * 0.1); ctx.moveTo(-q * 0.35, q * 0.55); ctx.lineTo(q * 0.35, q * 0.55); ctx.stroke(); break;
    case 'stache': ctx.beginPath(); ctx.ellipse(-q * 0.3, q * 0.45, q * 0.4, q * 0.14, -0.3, 0, 7); ctx.ellipse(q * 0.3, q * 0.45, q * 0.4, q * 0.14, 0.3, 0, 7); ctx.fill(); break;
    default: break;
  }
}

// Vêtements : tout est dessiné par-dessus les membres, à partir des articulations (suit toutes les poses)
function wear(ctx, J, h, O, alpha, col, phase) {
  const W = (it) => (col ? col : it.c), at = (k) => ITEM[O[k]];
  const top = at('top'), bot = at('bottom'), socks = at('socks'), shoes = at('shoes');
  const far = phase === 'far';
  const arms = far ? [J.la] : [J.ra], legs = far ? [J.ll] : [J.rl];
  ctx.save(); ctx.globalAlpha = alpha * (far ? 0.7 : 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const lg of legs) {
    const [hip, kn, ft] = lg;
    if (bot && bot.shape !== 'skirt') { const sh = bot.shape === 'shorts'; seg(ctx, hip, kn, 0, 1, W(bot), h * 0.085); if (!sh) seg(ctx, kn, ft, 0, 0.9, W(bot), h * 0.075); }
    if (socks) seg(ctx, kn, ft, socks.shape === 'high' ? 0.3 : 0.62, 0.98, W(socks), h * 0.066);
    if (shoes) {
      if (shoes.shape === 'boot') seg(ctx, kn, ft, 0.55, 1, W(shoes), h * 0.075);
      ctx.fillStyle = W(shoes); ctx.beginPath(); ctx.ellipse(ft.x + h * 0.03, ft.y - h * 0.006, h * (shoes.shape === 'sandal' ? 0.045 : 0.062), h * (shoes.shape === 'boot' ? 0.034 : 0.028), 0, 0, 7); ctx.fill();
    }
  }
  if (!far) {
    if (bot && bot.shape === 'skirt') { ctx.fillStyle = W(bot); ctx.beginPath(); ctx.moveTo(J.hip.x - h * 0.06, J.hip.y - h * 0.01); ctx.lineTo(J.hip.x + h * 0.06, J.hip.y - h * 0.01); ctx.lineTo(J.hip.x + h * 0.13, J.hip.y + h * 0.2); ctx.lineTo(J.hip.x - h * 0.13, J.hip.y + h * 0.2); ctx.closePath(); ctx.fill(); }
    if (top) { // buste
      const tw = top.shape === 'armor' ? h * 0.13 : h * 0.115;
      seg(ctx, J.hip, J.sho, 0.02, 1, W(top), tw);
      if (top.shape === 'coat') { ctx.fillStyle = W(top); ctx.beginPath(); ctx.moveTo(J.hip.x - h * 0.07, J.hip.y - h * 0.02); ctx.lineTo(J.hip.x + h * 0.07, J.hip.y - h * 0.02); ctx.lineTo(J.hip.x + h * 0.1, J.hip.y + h * 0.22); ctx.lineTo(J.hip.x - h * 0.1, J.hip.y + h * 0.22); ctx.closePath(); ctx.fill(); }
      if (top.shape === 'hoodie') { ctx.fillStyle = W(top); ctx.beginPath(); ctx.arc(J.sho.x - h * 0.025, J.sho.y - h * 0.005, h * 0.05, 0, 7); ctx.fill(); }
      if (top.shape === 'armor') { seg(ctx, J.hip, J.sho, 0.4, 0.55, top.c2, tw * 1.02); ctx.fillStyle = top.c2; ctx.beginPath(); ctx.arc(J.sho.x, J.sho.y, h * 0.045, 0, 7); ctx.fill(); }
      if (top.shape === 'suit') { seg(ctx, J.hip, J.sho, 0.25, 0.95, top.c2, tw * 0.28); ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(J.sho.x + h * 0.012, J.sho.y + h * 0.04); ctx.lineTo(J.sho.x + h * 0.03, J.sho.y + h * 0.15); ctx.lineTo(J.sho.x - h * 0.005, J.sho.y + h * 0.15); ctx.closePath(); ctx.fill(); }
      if (top.shape === 'long' && top.c2) seg(ctx, J.hip, J.sho, 0.05, 0.98, top.c2, tw * 0.14);
    }
  }
  if (top) for (const a of arms) {
    const [s, e, w] = a, sw = top.shape === 'armor' ? h * 0.08 : h * 0.072;
    seg(ctx, s, e, 0, 1, W(top), sw);
    if (top.shape !== 'tee') seg(ctx, e, w, 0, top.shape === 'armor' ? 0.7 : 0.93, W(top), sw * 0.92);
  }
  ctx.restore();
}

function capeDraw(ctx, it, sho, h, alpha, tilt) {
  const long = it.shape === 'long';
  ctx.save(); ctx.fillStyle = it.c; ctx.globalAlpha = alpha * 0.88; ctx.beginPath();
  ctx.moveTo(sho.x, sho.y - h * 0.01); ctx.lineTo(sho.x - h * (long ? 0.5 : 0.34) - tilt * h * 0.2, sho.y + h * (long ? 0.95 : 0.7)); ctx.lineTo(sho.x - h * 0.02, sho.y + h * (long ? 0.9 : 0.66)); ctx.closePath(); ctx.fill();
  if (long) { ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.restore();
}

// Dessine un personnage ; face = +1 regarde à droite, -1 à gauche
export function drawRig(ctx, x, y, h, color, P, o = {}) {
  const { alpha = 1, shield = null, glow = 0, white = 0, acc = 'none', face = 1, dead = false, quality = 1, rot = 0 } = o;
  const O = o.outfit ? sanitizeOutfit(o.outfit) : accToOutfit(acc);
  const J = joints(P, h);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y); ctx.scale(face, 1);
  if (dead) ctx.rotate(-Math.PI / 2.2);
  if (rot) ctx.rotate(rot);
  if (glow > 0 && quality > 0) { ctx.shadowColor = color; ctx.shadowBlur = 8 + 22 * glow; }
  const col = white > 0 ? `rgba(255,255,255,${0.35 + 0.65 * white})` : color;
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const w = Math.max(2.2, h * 0.052);
  const poly = (pts, lw) => { ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke(); };
  if (O.cape) capeDraw(ctx, ITEM[O.cape], J.sho, h, alpha, P.tor);
  // membres éloignés (plus sombres)
  ctx.globalAlpha = alpha * 0.62; poly(J.la, w * 0.92); poly(J.ll, w);
  ctx.globalAlpha = alpha;
  wear(ctx, J, h, O, alpha, white > 0 ? col : null, 'far');
  // tronc + cou
  poly([J.hip, J.sho], w * 1.05);
  poly([J.sho, { x: J.sho.x + (J.headC.x - J.sho.x) * 0.45, y: J.sho.y + (J.headC.y - J.sho.y) * 0.45 }], w * 0.9);
  ctx.beginPath(); ctx.arc(J.headC.x, J.headC.y, J.hr, 0, TAU); ctx.lineWidth = w * 0.95; ctx.stroke();
  // œil : donne la direction du regard
  ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(J.headC.x + J.hr * 0.38 * C(P.head), J.headC.y - J.hr * 0.12, Math.max(1, J.hr * 0.13), 0, TAU); ctx.fill();
  // membres proches
  poly(J.rl, w); poly(J.ra, w * 0.95);
  wear(ctx, J, h, O, alpha, white > 0 ? col : null, 'near');
  for (const k of ['face', 'head']) if (O[k]) { ctx.save(); ctx.shadowBlur = 0; ctx.translate(J.headC.x, J.headC.y); ctx.rotate(P.tor + P.head); headItem(ctx, ITEM[O[k]], J.hr); ctx.restore(); }
  if (shield) { ctx.strokeStyle = shield; ctx.globalAlpha = alpha * 0.7; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -h * 0.5, h * 0.62, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
