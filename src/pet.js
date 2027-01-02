// Compagnons (v2.8) : un petit objet mathématique qui tourne près de ton personnage et donne des astuces vraies.
// Achetés avec des jetons gagnés en jouant ; mêmes prix que PRICES dans server/wsgi.py (un test le vérifie).
export const PETS = [
  { id: 'cherif', ico: '🤖', price: 0, name: { fr: 'Robot Chérif', en: 'Robot Cherif' } },
  { id: 'pet_cube', ico: '🧊', price: 60, name: { fr: 'Cube', en: 'Cube' } },
  { id: 'pet_spiral', ico: '🌀', price: 90, name: { fr: 'Spirale', en: 'Spiral' } },
  { id: 'pet_moebius', ico: '🎗', price: 120, name: { fr: 'Ruban de Möbius', en: 'Möbius strip' } },
  { id: 'pet_torus', ico: '🍩', price: 150, name: { fr: 'Tore', en: 'Torus' } },
];
export const petOf = (id, owned = []) => PETS.find((p) => p.id === id && (!p.price || owned.includes(p.id))) ?? PETS[0];
export const PET_TIPS = 3;

const path = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
// dessin centré en (x, y), rayon r, tm en secondes
export function drawPet(c, id, x, y, r, tm) {
  if (id === 'cherif') return;
  c.save(); c.translate(x, y + Math.sin(tm * 2) * r * 0.18); c.lineWidth = 2; c.lineJoin = 'round';
  const N = 64, loop = (f) => path(c, Array.from({ length: N + 1 }, (_, i) => f(i / N)));
  if (id === 'pet_cube') {
    const a = tm * 0.9, v = [];
    for (let i = 0; i < 8; i++) { const X = i & 1 ? 1 : -1, Y = i & 2 ? 1 : -1, Z = i & 4 ? 1 : -1, u = X * Math.cos(a) - Z * Math.sin(a), w = X * Math.sin(a) + Z * Math.cos(a); v.push([u * r * 0.6, (Y + w * 0.35) * r * 0.55]); }
    c.strokeStyle = '#7dd3fc';
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) path(c, [v[i], v[i | b]]);
  } else if (id === 'pet_spiral') {
    c.strokeStyle = '#fbbf24';
    loop((s) => { const a = s * 12.566 - tm * 2, k = r * Math.exp(2.2 * (s - 1)); return [k * Math.cos(a), k * Math.sin(a)]; });
  } else if (id === 'pet_moebius') {
    const P = (u, v) => { const R = 1 + v * Math.cos(u / 2), a = u + tm * 0.6; return [R * Math.cos(a) * r * 0.75, (R * Math.sin(a) * 0.45 + v * Math.sin(u / 2)) * r * 0.75]; };
    c.strokeStyle = '#f472b6';
    path(c, Array.from({ length: 2 * N + 1 }, (_, i) => P((i / N) * 6.2832, 0.35)));   // un seul bord : il faut deux tours
    c.lineWidth = 1;
    for (let i = 0; i < 16; i++) path(c, [P((i / 16) * 6.2832, -0.35), P((i / 16) * 6.2832, 0.35)]);
  } else if (id === 'pet_torus') {
    c.strokeStyle = '#4ade80'; c.lineWidth = 1.4;
    for (const b of [0, 1.5708, 3.1416, 4.7124]) loop((s) => { const a = s * 6.2832, R = 0.75 + 0.3 * Math.cos(b); return [R * Math.cos(a) * r, (R * Math.sin(a) * 0.45 + 0.3 * Math.sin(b)) * r]; });
    c.lineWidth = 0.8;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832 + tm * 0.7; loop((s) => { const b = s * 6.2832, R = 0.75 + 0.3 * Math.cos(b); return [R * Math.cos(a) * r, (R * Math.sin(a) * 0.45 + 0.3 * Math.sin(b)) * r]; }); }
  }
  c.restore();
}
