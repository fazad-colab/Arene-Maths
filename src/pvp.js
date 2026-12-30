// Duel Clash entre vrais joueurs (1c1 ou 2c2), arbitré par le serveur.
// Le moteur est le MÊME que celui du jeu (src/engine/game.js, pur et déterministe, sans hasard) : une partie est entièrement décrite par
//   cfg = { level, seed, size: 2|4, names: [pseudo par place] }   et   un journal de coups  log = [{ a: idCombattant, ev: ['pos', x] | ['mv', coup] }].
// Le serveur rejoue ce journal pour valider chaque coup ; chaque client le rejoue aussi pour afficher la même partie.
// Places : place s → équipe s % 2, rang s >> 1 (places 0 et 2 = équipe 0, places 1 et 3 = équipe 1). Ordre de jeu : 0, 1, 2, 3.
import { chooseMove, makeRng, aiPosition } from './ai.js';
import { newGame, startTurn, advance, applyMove, moveTo, currentFighter, byId, winner, pvF, TURN_SECONDS, CARDS } from './engine/game.js';

export const SIZES = [2, 4];
export const slotId = (s) => `t${s % 2}p${s >> 1}`;
export const slotOf = (id) => { const m = /^t([01])p([01])$/.exec(id); return m ? Number(m[2]) * 2 + Number(m[1]) : -1; };
export const MAX_LOG = 900;
export const GRACE_MS = 6000;                       // marge réseau ajoutée au temps de réflexion
export const turnMs = (level) => TURN_SECONDS[level] * 1000 + GRACE_MS;
const ROLES2 = ['polyvalent', 'polyvalent'];
const ROLES4 = ['analyste', 'analyste', 'algebriste', 'algebriste'];   // places 0,1 = rang 0 ; places 2,3 = rang 1 : rôles complémentaires dans chaque équipe

export const roleOfSlot = (size, s) => (size === 2 ? ROLES2 : ROLES4)[s];

export function pvpNew({ level, seed, size, names = [] }) {
  const n = size / 2;
  const G = newGame({ mode: n === 1 ? 'solo' : 'duo', level, humanRole: 'analyste', seed, noExpr: true });
  const roles = size === 2 ? ROLES2 : ROLES4;
  for (let s = 0; s < size; s++) {
    const f = byId(G, slotId(s));
    f.role = roles[s]; f.name = names[s] || `J${s + 1}`;
  }
  G.noExpr = true; G.pvp = true; G.diff = 'normal';
  return G;
}

const bad = (reason, G = null) => ({ ok: false, reason, G });

// Un coup : { kind:'id'|'card', target, card?, param? } (pas d'expression libre en duel : les cartes sont les mêmes pour tous)
export function checkMoveShape(m, size) {
  if (!m || typeof m !== 'object') return 'Coup invalide.';
  if (!['id', 'card'].includes(m.kind)) return 'Seules les cartes et l’identité sont permises en duel.';
  if (typeof m.target !== 'string' || !(slotOf(m.target) >= 0 && slotOf(m.target) < size)) return 'Cible invalide.';
  if (m.kind === 'card' && !CARDS[m.card]) return 'Carte inconnue.';
  if (m.param !== undefined && m.param !== null && !(typeof m.param === 'number' && Number.isFinite(m.param))) return 'Paramètre invalide.';
  return null;
}

// Rejoue tout le journal. Renvoie l'état, qui doit jouer (wait), et la fin éventuelle.
export function pvpRun(cfg, log) {
  if (!SIZES.includes(cfg.size) || !Number.isInteger(cfg.level) || cfg.level < 0 || cfg.level > 3) return bad('Configuration invalide.');
  if (!Array.isArray(log) || log.length > MAX_LOG) return bad('Journal invalide.');
  let G = pvpNew(cfg), k = 0, turns = 0, moves = 0;
  while (!G.done && turns++ < 800) {
    G = startTurn(G).state;
    if (G.done) break;
    const cur = currentFighter(G);
    if (!cur.alive) { G = advance(G); continue; }
    let played = false;
    while (k < log.length && !played) {
      const e = log[k++];
      if (!e || e.a !== cur.id) return bad(`Ce n’est pas le tour de ${e?.a}.`, G);
      const ev = e.ev;
      if (!Array.isArray(ev)) return bad('Entrée mal formée.', G);
      if (ev[0] === 'pos') {
        if (typeof ev[1] !== 'number') return bad('Position invalide.', G);
        const r = moveTo(G, cur.id, ev[1]); if (!r.ok) return bad('Position illégale : ' + r.reason, G);
        G = r.state;
      } else if (ev[0] === 'mv') {
        const why = checkMoveShape(ev[1], cfg.size); if (why) return bad(why, G);
        const r = applyMove(G, { ...ev[1], actor: cur.id });
        if (r.result.illegal) return bad('Coup illégal : ' + r.result.reason, G);
        G = r.state; played = true; moves++;
      } else return bad('Entrée inconnue.', G);
    }
    if (!played) return { ok: true, G, wait: cur.id, done: false, winner: null, moves };
    if (G.done) break;
    G = advance(G);
  }
  if (k < log.length) return bad('Coups en trop après la fin de la partie.', G);
  return { ok: true, G, wait: null, done: !!G.done, winner: G.done ? winner(G) : null, moves };
}

// Résumé public renvoyé par le serveur après chaque coup
export function pvpSummary(cfg, r) {
  const G = r.G;
  return { wait: r.wait, done: r.done, winner: r.winner, round: G.round, pv: G.fighters.map((f) => Math.round(pvF(f) * 10) / 10) };
}

// ---- Perspective locale : dans l'interface, « moi » est toujours t0p0, mon équipe est l'équipe 0. ----
// On renomme donc les combattants selon ma place : mapId(canonique) → id local (et inversement).
export function perspective(mySlot, size) {
  const myTeam = mySlot % 2, myRank = mySlot >> 1;
  const to = (id) => {
    const s = slotOf(id); if (s < 0) return id;
    const team = (s % 2) === myTeam ? 0 : 1, rank = s >> 1;
    const r2 = (s % 2) === myTeam ? (rank === myRank ? 0 : rank === 0 ? 1 : rank) : rank;   // dans mon équipe : moi → rang 0 ; l'autre rang est échangé si besoin
    return `t${team}p${r2}`;
  };
  const from = (id) => { for (let s = 0; s < size; s++) if (to(slotId(s)) === id) return slotId(s); return id; };
  return { to, from };
}

export function pvpLocal(cfg, mySlot) {
  // état local identique à l'état canonique, mais avec les identifiants renommés selon la perspective
  const P = perspective(mySlot, cfg.size);
  const G = pvpNew(cfg);
  for (const f of G.fighters) { const id = P.to(f.id); f.team = Number(id[1]); f.id = id; }
  G.order = G.order.map(P.to);
  G.fighters.sort((a, b) => (a.team - b.team) || a.id.localeCompare(b.id));
  return { G, P };
}

// ---- Bots d'entraînement (v2.2) : mêmes cartes, mêmes lois, aucun avantage. Le serveur demande leur coup ici. ----
// Renvoie les événements à ajouter au journal : éventuellement ['pos', x] puis ['mv', coup]. Déterministe (graine + longueur du journal).
export function botEvents(cfg, log, diff = 'facile') {
  const r = pvpRun(cfg, log);
  if (!r.ok || !r.wait) return { ok: false, reason: r.reason || 'Personne ne doit jouer.' };
  const cur = currentFighter(r.G);
  const G2 = aiPosition(r.G, cur);
  const evs = [];
  const x0 = byId(G2, cur.id).x0;
  if (x0 !== byId(r.G, cur.id).x0) evs.push(['pos', x0]);
  let mv = chooseMove(G2, byId(G2, cur.id), diff, makeRng(((cfg.seed >>> 0) + log.length * 7919) >>> 0));
  if (!mv || !['id', 'card'].includes(mv.kind) || checkMoveShape({ ...mv, target: mv.target ?? cur.id }, cfg.size)) mv = { kind: 'id', target: cur.id };
  const out = { kind: mv.kind, target: mv.target ?? cur.id };
  if (mv.kind === 'card') { out.card = mv.card; if (typeof mv.param === 'number') out.param = mv.param; }
  evs.push(['mv', out]);
  return { ok: true, actor: cur.id, evs };
}
