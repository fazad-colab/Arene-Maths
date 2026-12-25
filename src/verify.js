// Vérificateur de parties — fonctions PURES partagées par l'application, les tests et le serveur anti-triche du Robot Chérif.
// Principe : on ne croit jamais le score annoncé. On rejoue la partie (mêmes entrées, même moteur) et on compare.
//   verifyBattle(rec) : enregistrement d'une partie Battle (graine, armes forgées, entrées datées en ticks).
//   verifyClash(rec)  : enregistrement d'une partie Clash classée (graine, coups du joueur ; l'IA est recalculée).
// Résultat : { ok, reasons:[…], flags:[…], result:{…} } — `reasons` non vide = partie REJETÉE ; `flags` = signaux de comportement.
import { SKILLS, registerCustom, replay, starsOf, MAX_TICKS, DT, CLASS_COUNT, skillsFor } from './battle/engine.js';
import { inspectChain, inspectExpr, auditBattle, auditGame, MAX_STEPS } from './sheriff.js';
import { newGame, startTurn, advance, applyMove, moveTo, currentFighter, byId, winner, pvF, CARDS, MAX_ROUNDS } from './engine/game.js';
import { aiPosition, chooseMove, makeRng } from './ai.js';
import { parse } from './engine/parser.js';

export const REC_VERSION = 1;
export const MAX_EVENTS = 60000;
const isInt = (x) => Number.isInteger(x);
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const txt = (o) => (o && typeof o === 'object' ? (o.fr ?? '') : String(o));

// ---------- Statistiques de comportement (signaux, jamais une preuve à elle seule) ----------
function cv(a) { const m = a.reduce((x, y) => x + y, 0) / a.length; const v = a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length; return m ? Math.sqrt(v) / m : 0; }
export function battleBehavior(rec) {
  const flags = [], casts = rec.ev.filter((e) => e[1] === 'c').map((e) => e[0]);
  // cadence : plus de 9 compétences dans une même seconde est impossible pour un doigt humain
  for (let i = 0, j = 0; i < casts.length; i++) { while (casts[i] - casts[j] > 60) j++; if (i - j + 1 > 9) { flags.push({ code: 'burst', sev: 2, msg: 'Plus de 9 lancers en une seconde.' }); break; } }
  // régularité : des intervalles quasi identiques sur beaucoup de lancers = métronome (robot)
  if (casts.length >= 30) {
    const gaps = casts.slice(1).map((c, i) => c - casts[i]).filter((g) => g > 0);
    if (gaps.length >= 25 && cv(gaps) < 0.03) flags.push({ code: 'metronome', sev: 2, msg: 'Rythme de lancers parfaitement régulier.' });
  }
  // aucune entrée de déplacement ni de visée sur toute une partie longue : pilote automatique
  const moves = rec.ev.filter((e) => e[1] === 'm').length;
  if (casts.length >= 15 && moves === 0) flags.push({ code: 'nomove', sev: 1, msg: 'Aucun déplacement pendant toute la partie.' });
  // trajectoire parfaitement lisse : angles de visée tous multiples exacts d'un petit pas (script)
  const aims = rec.ev.filter((e) => e[1] === 'a' && e[3]).map((e) => e[2]);
  if (aims.length >= 40 && new Set(aims).size <= 3) flags.push({ code: 'aimlock', sev: 1, msg: 'Visée presque immobile malgré de nombreux lancers.' });
  return flags;
}
export function clashBehavior(rec) {
  const flags = [], ms = rec.ev.filter((e) => e[0] === 'mv' && isNum(e[2])).map((e) => e[2]);
  if (ms.length >= 8) {
    const s = [...ms].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)];
    if (med < 250) flags.push({ code: 'fast', sev: 2, msg: 'Temps de réflexion médian inférieur à 0,25 s.' });
    if (ms.length >= 12 && cv(ms) < 0.04) flags.push({ code: 'metronome', sev: 2, msg: 'Temps de réflexion parfaitement régulier.' });
  }
  return flags;
}

// ---------- Battle ----------
function checkBattleShape(rec, R) {
  if (!rec || rec.kind !== 'battle' || rec.v !== REC_VERSION) return R.push('Format d’enregistrement inconnu.');
  if (!isInt(rec.ci) || rec.ci < 0 || rec.ci >= CLASS_COUNT) R.push('Classe invalide.');
  if (!isInt(rec.seed) || rec.seed < 0 || rec.seed > 0xffffffff) R.push('Graine invalide.');
  if (rec.role !== 'all') R.push('Rôle invalide (le classé est solo).');
  if (!isInt(rec.ticks) || rec.ticks < 1 || rec.ticks > MAX_TICKS) R.push('Durée invalide.');
  if (!Array.isArray(rec.ev) || rec.ev.length > MAX_EVENTS) return R.push('Liste d’entrées invalide ou trop longue.');
  let prev = 0;
  for (const e of rec.ev) {
    if (!Array.isArray(e) || e.length < 2 || e.length > 5 || !isInt(e[0]) || e[0] < prev || e[0] > rec.ticks) { R.push('Entrée mal formée ou hors du temps.'); break; }
    prev = e[0];
    const k = e[1], ok = k === 'm' ? e.length === 4 && isNum(e[2]) && isNum(e[3]) && Math.abs(e[2]) <= 1 && Math.abs(e[3]) <= 1
      : k === 'a' ? e.length === 5 && isNum(e[2]) && (e[3] === 0 || e[3] === 1) && isNum(e[4]) && e[4] >= 0.3 && e[4] <= 3
      : k === 'c' ? e.length === 4 && typeof e[2] === 'string' && (e[3] === null || isInt(e[3]))
      : k === 'p' ? e.length === 3 && isInt(e[2]) && e[2] >= 0 && e[2] <= 4
      : k === 't' ? e.length === 3 && isInt(e[2])
      : k === 'n' ? e.length === 2 : false;
    if (!ok) { R.push('Entrée inconnue ou invalide : ' + JSON.stringify(e).slice(0, 40)); break; }
  }
  if (!Array.isArray(rec.custom) || rec.custom.length > 6) R.push('Armes forgées invalides.');
  if (!rec.claim || typeof rec.claim !== 'object') R.push('Résultat annoncé manquant.');
}

// opts.certOk(w) : fonction du serveur qui vérifie la signature de certification (HMAC) d'une arme
export function verifyBattle(rec, { certOk = null } = {}) {
  const reasons = [], flags = [];
  checkBattleShape(rec, reasons);
  if (reasons.length) return { ok: false, reasons, flags, result: null };
  const made = [];
  try {
    // armes forgées : on RECALCULE leur coût avec l'inspecteur ; ce que dit le téléphone ne compte pas
    const customs = [];
    for (const w of rec.custom) {
      if (!w || typeof w.id !== 'string' || !/^x:[0-9a-z]{1,12}$/.test(w.id) || SKILLS[w.id] && !made.includes(w.id)) { reasons.push('Arme forgée invalide.'); continue; }
      if (!Array.isArray(w.steps) || w.steps.length > MAX_STEPS || !w.steps.every((x) => typeof x === 'string') || !isInt(w.ci) || w.ci > rec.ci) { reasons.push('Chaîne forgée invalide.'); continue; }
      const rep = inspectChain(w.steps, w.ci);
      if (rep.status === 'refused') { reasons.push(`Chaîne refusée par le Chérif : ${txt(rep.errors[0])}`); continue; }
      if (rep.cost !== w.cost || Math.abs(rep.cd - w.cd) > 1e-6) { reasons.push('Coût de l’arme falsifié.'); continue; }
      if (certOk && !certOk(w)) { reasons.push('Arme non certifiée par le serveur.'); continue; }
      const nm = String(w.name ?? 'Combo').slice(0, 14);
      registerCustom({ id: w.id, name: nm, steps: w.steps, cost: rep.cost, cd: rep.cd });
      made.push(w.id); customs.push({ id: w.id });
    }
    if (reasons.length) return { ok: false, reasons, flags, result: null };
    // ids de compétence des entrées : doivent exister
    for (const e of rec.ev) if (e[1] === 'c' && !SKILLS[e[2]]) { reasons.push('Compétence inconnue : ' + e[2]); break; }
    if (reasons.length) return { ok: false, reasons, flags, result: null };
    const st = replay(rec, { custom: customs });
    const c = rec.claim;
    const same = (st.over ?? null) === (c.over ?? null) && st.score === c.score && st.kills === c.kills && Math.abs(st.base - c.base) <= 0.011;
    if (!same) reasons.push(`Le rejeu ne donne pas le résultat annoncé (rejeu : ${st.over ?? 'en cours'}, score ${st.score}, ${st.kills} ennemis, base ${st.base.toFixed(2)}).`);
    if (!st.over) reasons.push('La partie n’est pas terminée dans le temps enregistré.');
    for (const a of auditBattle(st)) reasons.push('Audit : ' + txt(a));
    flags.push(...battleBehavior(rec));
    const result = { over: st.over, score: st.score, kills: st.kills, base: Math.round(st.base * 100) / 100, ticks: st.tick, seconds: Math.round(st.tick * DT), stars: starsOf(st), ci: rec.ci };
    return { ok: reasons.length === 0, reasons, flags, result };
  } catch (e) {
    return { ok: false, reasons: ['Erreur pendant le rejeu : ' + e.message], flags, result: null };
  } finally { for (const id of made) delete SKILLS[id]; }
}

// ---------- Clash classé ----------
export const CLASH_RANKED = { mode: 'solo', humanRole: 'polyvalent', diffs: ['normal', 'difficile'] };
export function clashOpts(rec) {
  const arm = (rec.weapons ?? []).map((w) => String(w.src).trim());
  return { mode: 'solo', level: rec.level, humanRole: 'polyvalent', seed: rec.seed, allowed: null, noExpr: false, turnSeconds: null, weaponsOnly: true, armory: { 0: arm, 1: [] } };
}
function checkClashShape(rec, R) {
  if (!rec || rec.kind !== 'clash' || rec.v !== REC_VERSION) return R.push('Format d’enregistrement inconnu.');
  if (!isInt(rec.level) || rec.level < 0 || rec.level > 3) R.push('Niveau invalide.');
  if (!isInt(rec.seed) || rec.seed < 0 || rec.seed > 0xffffffff) R.push('Graine invalide.');
  if (!CLASH_RANKED.diffs.includes(rec.diff)) R.push('Difficulté invalide.');
  if (!Array.isArray(rec.ev) || rec.ev.length > 400) return R.push('Liste de coups invalide.');
  if (!Array.isArray(rec.weapons) || rec.weapons.length > 8) R.push('Armes invalides.');
  if (!rec.claim || typeof rec.claim !== 'object') R.push('Résultat annoncé manquant.');
  for (const e of rec.ev) {
    if (!Array.isArray(e)) { R.push('Entrée mal formée.'); break; }
    if (e[0] === 'pos') { if (e.length !== 2 || !isNum(e[1])) { R.push('Position invalide.'); break; } }
    else if (e[0] === 'mv') {
      const m = e[1];
      if (e.length < 2 || !m || typeof m !== 'object' || !['id', 'card', 'expr'].includes(m.kind) || typeof m.target !== 'string' || (m.kind === 'card' && !CARDS[m.card]) || (m.kind === 'expr' && typeof m.src !== 'string') || (m.param !== undefined && m.param !== null && !isNum(m.param))) { R.push('Coup invalide.'); break; }
    } else { R.push('Entrée inconnue.'); break; }
  }
}
export function verifyClash(rec, { certOk = null } = {}) {
  const reasons = [], flags = [];
  checkClashShape(rec, reasons);
  if (reasons.length) return { ok: false, reasons, flags, result: null };
  try {
    for (const w of rec.weapons) {
      if (!w || typeof w.src !== 'string') { reasons.push('Arme invalide.'); continue; }
      try { parse(w.src); } catch { reasons.push('Arme illisible : ' + w.src.slice(0, 20)); continue; }
      const rep = inspectExpr(w.src);
      if (rep.status === 'refused') { reasons.push('Arme refusée par le Chérif : ' + w.src.slice(0, 20)); continue; }
      if (certOk && !certOk(w)) reasons.push('Arme non certifiée par le serveur.');
    }
    if (reasons.length) return { ok: false, reasons, flags, result: null };
    const HUMAN = 't0p0';
    let G = newGame(clashOpts(rec));
    const rng = makeRng(rec.seed);
    const ev = rec.ev; let k = 0, turns = 0, humanMoves = 0;
    while (!G.done && turns++ < 400) {
      G = startTurn(G).state;
      if (G.done) break;
      const cur = currentFighter(G);
      if (!cur.alive) { G = advance(G); continue; }
      if (cur.id === HUMAN) {
        let played = false;
        while (k < ev.length && !played) {
          const e = ev[k++];
          if (e[0] === 'pos') { const r = moveTo(G, HUMAN, e[1]); if (!r.ok) { reasons.push('Position illégale : ' + r.reason); break; } G = r.state; }
          else {
            const m = { ...e[1], actor: HUMAN };
            const r = applyMove(G, m);
            if (r.result.illegal) { reasons.push('Coup illégal : ' + r.result.reason); break; }
            G = r.state; played = true; humanMoves++;
          }
        }
        if (reasons.length) break;
        if (!played) { reasons.push('Enregistrement incomplet : il manque des coups.'); break; }
      } else {
        G = aiPosition(G, cur);
        const mv = chooseMove(G, cur, rec.diff, rng);
        const r = applyMove(G, mv);
        if (!r.result.illegal) G = r.state;
      }
      if (G.done) break;
      G = advance(G);
    }
    if (!reasons.length) {
      if (k < ev.length) reasons.push('Coups en trop après la fin de la partie.');
      if (!G.done) reasons.push('La partie n’est pas terminée.');
      const me = byId(G, HUMAN), w = winner(G), c = rec.claim;
      if (w !== c.winner) reasons.push(`Le rejeu donne un autre vainqueur (${w}) que celui annoncé (${c.winner}).`);
      if (Math.abs(pvF(me) - c.pv) > 0.6 && me.alive) reasons.push('PV finaux différents de ceux annoncés.');
      if (G.round !== c.rounds && G.round !== c.rounds + 0) reasons.push('Nombre de tours différent de celui annoncé.');
      for (const a of auditGame(G)) reasons.push('Audit : ' + txt(a));
      flags.push(...clashBehavior(rec));
    }
    const me = byId(G, HUMAN);
    const result = { winner: winner(G), rounds: G.round, pv: Math.round(pvF(me) * 10) / 10, moves: humanMoves, level: rec.level, diff: rec.diff };
    return { ok: reasons.length === 0, reasons, flags, result };
  } catch (e) {
    return { ok: false, reasons: ['Erreur pendant le rejeu : ' + e.message], flags, result: null };
  }
}

// ---------- Points du classement (la même formule côté application et côté serveur) ----------
export function battlePoints(r) { return r.over === 'win' ? r.score + r.stars * 100 : Math.round(r.score / 4); }
export function clashPoints(r) { return r.winner === 0 ? 200 + Math.round(r.pv) + r.level * 40 + (r.diff === 'difficile' ? 100 : 0) : 0; }
void MAX_ROUNDS; void skillsFor;
