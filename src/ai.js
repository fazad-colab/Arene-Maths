// IA hors ligne, déterministe : évaluation à 1 ou 2 coups par simulation du moteur.
import { CARDS, availableCards, applyMove, moveCost, byId, pvF, seriesProjection, pressure, currentFighter, moveTo, copyExtra } from './engine/game.js';
import { parse } from './engine/parser.js';
import { contains } from './engine/intervals.js';

// Générateur pseudo-aléatoire reproductible (mulberry32)
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARAMS = {
  shift: [-1, 1, 2], scale: [-1, 2, 0.5], thr: [-2, -1, 0, 1],
  series_geo: [0.5, 0.8, 1.2], series_p: [2, 1, 0.5],
  shield: [1, 2], powgeo: [0.5, 1, 2], powlog: [0.5, 1, 2], factor: [0, 3, 4, 5], prolong: [0, 1, 2],
};

// Positionnement : l'IA se place en un point bien à l'intérieur de D, loin des zéros « classiques » (0, ±1) que les attaques retirent.
export function aiPosition(state, actor) {
  const f = byId(state, actor.id);
  const ok = (c) => [-0.4, -0.2, 0, 0.2, 0.4].every((d) => contains(f.D, c + d));
  for (const c of [3, 4.5, -3, -4.5, 7, 2.5, -2.5, 12, 0.5, -0.5]) if (ok(c)) return c === f.x0 ? state : moveTo(state, f.id, c).state;
  return state;
}

export function enumerateMoves(state, actor) {
  const moves = [{ kind: 'id', actor: actor.id, target: actor.id }];
  const foes = state.fighters.filter((f) => f.alive && f.team !== actor.team);
  const friends = state.fighters.filter((f) => f.alive && f.team === actor.team);
  for (const id of availableCards(state.level, state.allowed)) {
    const c = CARDS[id];
    const targets = c.selfOnly ? friends : ['series', 'threshold', 'powser'].includes(c.type) ? foes : [...foes, actor];
    const params = c.param ? PARAMS[id] ?? [c.param.def] : [undefined];
    for (const t of targets) for (const p of params) {
      const m = { kind: 'card', card: id, param: p, actor: actor.id, target: t.id };
      if (moveCost(actor, m) <= actor.energy) moves.push(m);
    }
  }
  // fonctions de l'adversaire recopiées (toute fonction jouée est lisible) : l'IA peut les retourner contre le joueur
  for (const c of (state.copied ?? []).filter((x) => x.team !== actor.team).slice(-4)) {
    if (state.noExpr) break;
    try {
      const ast = parse(c.src), extra = copyExtra(c.src);
      for (const t of foes) { const m = { kind: 'expr', src: c.src, actor: actor.id, target: t.id, extra, name: c.name }; if (moveCost(actor, m, ast) + extra <= actor.energy) moves.push(m); }
    } catch { /* ignorée */ }
  }
  return moves;
}

const teamPV = (s, team) => s.fighters.filter((f) => f.team === team).reduce((a, f) => a + (f.alive ? pvF(f) : 0), 0);

// Vulnérabilité d'un combattant à une batterie d'attaques standard (perte de PV moyenne)
function risk(state, f) {
  const foe = state.fighters.find((x) => x.team !== f.team && x.alive);
  if (!foe) return 0;
  let tot = 0, n = 0;
  for (const id of ['ln', 'sqrt', 'inv', 'thr'].filter((i) => availableCards(state.level, state.allowed).includes(i))) {
    const c = CARDS[id];
    const m = { kind: 'card', card: id, param: c.param?.def, actor: foe.id, target: f.id };
    const r = applyMove(state, m, { free: true });
    if (r.result.ok) tot += pvF(f) - pvF(byId(r.state, f.id));
    n++;
  }
  return n ? tot / n : 0;
}

function score(state, move) {
  const actor = byId(state, move.actor);
  const { state: s2, result } = applyMove(state, move);
  if (result.illegal) return -Infinity;
  if (!result.ok) return -3;
  const mine = actor.team, theirs = 1 - mine;
  let v = (teamPV(state, theirs) - teamPV(s2, theirs)) - 0.9 * (teamPV(state, mine) - teamPV(s2, mine));
  for (const f of s2.fighters) if (f.team === theirs && !f.alive && byId(state, f.id).alive) v += 40;
  for (const f of s2.fighters) if (f.team === mine && !f.alive && byId(state, f.id).alive) v -= 60;
  const card = move.kind === 'card' ? CARDS[move.card] : null;
  if (card?.type === 'criterion') {
    const t0 = byId(state, move.target), t1 = byId(s2, move.target);
    v += pressure(t0) - pressure(t1); // dégâts de séries évités
  }
  if (card?.type === 'series') {
    const p = seriesProjection(card.kindSeries, move.param, 6);
    v += 0.6 * p.dmg - 0.9 * p.selfDmg;
  }
  // Défense : réduire sa vulnérabilité en se visant soi-même
  if (move.target === move.actor && move.kind !== 'id') {
    const me = byId(state, move.actor);
    v += 0.5 * (risk(state, me) - risk(s2, byId(s2, move.actor)));
  }
  v -= 0.4 * (result.cost ?? 0);
  return v;
}

// difficulty : 'facile' | 'normal' | 'difficile'
export function chooseMove(state, actor, difficulty, rng) {
  const moves = enumerateMoves(state, actor);
  const scored = moves.map((m) => ({ m, v: score(state, m) })).filter((x) => x.v > -Infinity);
  if (!scored.length) return { kind: 'id', actor: actor.id, target: actor.id };
  if (difficulty === 'facile') {
    if (rng() < 0.3) return scored[Math.floor(rng() * scored.length)].m;
    for (const x of scored) x.v += (rng() - 0.5) * 20;
  } else for (const x of scored) x.v += (rng() - 0.5) * 0.6;
  scored.sort((a, b) => b.v - a.v);

  if (difficulty === 'difficile') {
    // 2 coups : on retranche la meilleure réponse adverse immédiate
    const top = scored.slice(0, 3); // un téléphone est plus lent qu'un serveur : on limite la profondeur
    for (const x of top) {
      const { state: s2 } = applyMove(state, x.m);
      const nxt = s2.fighters.find((f) => f.alive && f.team !== actor.team);
      if (!nxt) continue;
      nxt.energy = Math.max(nxt.energy, 4);
      let best = 0;
      for (const rm of enumerateMoves(s2, nxt)) best = Math.max(best, score(s2, rm));
      x.v -= 0.5 * best;
    }
    top.sort((a, b) => b.v - a.v);
    return top[0].m;
  }
  return scored[0].m;
}

export { currentFighter };
