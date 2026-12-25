// Squelette articulé 2D : poses (angles) + cinématique directe + dessin. Pur calcul (testable sans navigateur).
// Convention : angles en radians depuis la verticale descendante, positif = vers l'avant ; le dessin est miroité pour regarder à gauche.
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

function accessory(ctx, acc, hx, hy, hr, alpha, tilt, shoulder, h) {
  ctx.save(); ctx.shadowBlur = 0; ctx.lineWidth = 2.2;
  ctx.translate(hx, hy); ctx.rotate(tilt);
  const head = hr / 0.13 * 0.13; // = hr
  const q = head;
  if (acc === 'hat') { ctx.fillStyle = '#1f2937'; ctx.fillRect(-q * 1.5, -q * 1.15, q * 3, 3); ctx.fillRect(-q * 0.9, -q * 2.3, q * 1.8, q * 1.2); }
  else if (acc === 'crown') { ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.moveTo(-q, -q); ctx.lineTo(-q, -q * 2); ctx.lineTo(-q * 0.4, -q * 1.4); ctx.lineTo(0, -q * 2.1); ctx.lineTo(q * 0.4, -q * 1.4); ctx.lineTo(q, -q * 2); ctx.lineTo(q, -q); ctx.closePath(); ctx.fill(); }
  else if (acc === 'glasses') { ctx.strokeStyle = '#e5e7eb'; ctx.beginPath(); ctx.arc(-q * 0.45, 0, q * 0.38, 0, 7); ctx.moveTo(q * 0.83, 0); ctx.arc(q * 0.45, 0, q * 0.38, 0, 7); ctx.moveTo(-q * 0.07, 0); ctx.lineTo(q * 0.07, 0); ctx.stroke(); }
  else if (acc === 'halo') { ctx.strokeStyle = '#fde68a'; ctx.beginPath(); ctx.ellipse(0, -q * 1.6, q * 0.9, q * 0.3, 0, 0, 7); ctx.stroke(); }
  else if (acc === 'band') { ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-q, -q * 0.4); ctx.lineTo(q, -q * 0.4); ctx.stroke(); }
  ctx.restore();
  if (acc === 'cape' && shoulder) { // cape : accrochée aux épaules, flotte derrière
    ctx.save(); ctx.fillStyle = '#b91c1c'; ctx.globalAlpha = alpha * 0.85; ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y); ctx.lineTo(shoulder.x - h * 0.34 - tilt * h * 0.2, shoulder.y + h * 0.7); ctx.lineTo(shoulder.x - h * 0.02, shoulder.y + h * 0.66); ctx.closePath(); ctx.fill(); ctx.restore();
  }
}

// Dessine un personnage ; face = +1 regarde à droite, -1 à gauche
export function drawRig(ctx, x, y, h, color, P, o = {}) {
  const { alpha = 1, shield = null, glow = 0, white = 0, acc = 'none', face = 1, dead = false, quality = 1, rot = 0 } = o;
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
  if (acc === 'cape') accessory(ctx, acc, 0, 0, J.hr, alpha, P.tor, J.sho, h);
  // membres éloignés (plus sombres)
  ctx.globalAlpha = alpha * 0.62; poly(J.la, w * 0.92); poly(J.ll, w);
  ctx.globalAlpha = alpha;
  // tronc + cou
  poly([J.hip, J.sho], w * 1.05);
  poly([J.sho, { x: J.sho.x + (J.headC.x - J.sho.x) * 0.45, y: J.sho.y + (J.headC.y - J.sho.y) * 0.45 }], w * 0.9);
  ctx.beginPath(); ctx.arc(J.headC.x, J.headC.y, J.hr, 0, TAU); ctx.lineWidth = w * 0.95; ctx.stroke();
  // œil : donne la direction du regard
  ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(J.headC.x + J.hr * 0.38 * C(P.head), J.headC.y - J.hr * 0.12, Math.max(1, J.hr * 0.13), 0, TAU); ctx.fill();
  // membres proches
  poly(J.rl, w); poly(J.ra, w * 0.95);
  if (acc && acc !== 'none' && acc !== 'cape') accessory(ctx, acc, J.headC.x, J.headC.y, J.hr, alpha, P.tor + P.head, null, h);
  if (shield) { ctx.strokeStyle = shield; ctx.globalAlpha = alpha * 0.7; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -h * 0.5, h * 0.62, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
