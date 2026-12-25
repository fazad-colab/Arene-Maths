// Sérialisation compacte des combattants (pour rejouer une partie dans l'arène 2D).
import { toText } from './engine/ast.js';
import { parse } from './engine/parser.js';

const enc = (v) => (v === Infinity ? 'inf' : v === -Infinity ? '-inf' : v);
const dec = (v) => (v === 'inf' ? Infinity : v === '-inf' ? -Infinity : v);

export function packFighters(G) {
  return G.fighters.map((f) => ({
    id: f.id, name: f.name, team: f.team, S: f.S, lv: f.lv ?? 0, g: toText(f.g),
    D: f.D.map((I) => [enc(I.lo), enc(I.hi), I.loC ? 1 : 0, I.hiC ? 1 : 0]),
    x0: f.x0, extra: f.extra ?? 0, alive: f.alive,
  }));
}

export function unpackFighters(arr) {
  return arr.map((p) => {
    let g; try { g = parse(p.g); } catch { g = parse('x'); }
    return {
      id: p.id, name: p.name, team: p.team, S: p.S, lv: p.lv ?? 0, role: '', g,
      D: p.D.map(([lo, hi, a, b]) => ({ lo: dec(lo), hi: dec(hi), loC: !!a, hiC: !!b })),
      x0: p.x0, extra: p.extra, extras: { rupture: 0, fall: 0, series: 0 }, energy: 0, series: [], riposte: false, alive: p.alive,
    };
  });
}
