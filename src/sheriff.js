// Robot Chérif — le surveillant d'Arène Mathématique.
// 1) Il INSPECTE toute arme forgée par le joueur (fonction f pour le Clash, chaîne de compétences pour Battle),
//    la fait passer par le moteur, calcule son coût, et rend un rapport : points faibles, limites, risque de copie.
// 2) Il SCELLE les armes certifiées (empreinte) : une arme modifiée à la main n'est plus reconnue.
// 3) Il AUDITE les parties (invariants : énergie, PV, portée, cohérence des scores) pour repérer les anomalies.
// Limite honnête : tout ceci tourne dans l'appareil du joueur. Quand le jeu sera public, le serveur refera les mêmes
// vérifications (mêmes fonctions pures) : c'est là que la lutte contre la triche deviendra réellement fiable.
import { parse } from './engine/parser.js';
import { size, ev, toLatex as astTex } from './engine/ast.js';
import { newFighter, applyMove, levelOfAst, exprCost, pvF, MAX_ENERGY, surchargeOf } from './engine/game.js';
import { toLatex as setTex } from './engine/intervals.js';
import { SKILLS, applySkill, skillsFor, ctxZ, maxZoneOf, makeValue, isDead, ZSYM, ZR, MAX_ENERGY_B } from './battle/engine.js';
import { makeRng } from './ai.js';

const tx = (fr, en) => ({ fr, en });
export const MAX_EXPR = 40, MAX_STEPS = 4;
const SALT = 'omnimath-chérif-v1';

// ---------- Empreinte (scellé) ----------
export function hash(str, seed = 0x5e) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
export const seal = (o) => hash(JSON.stringify(o) + SALT);

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v) => String(parseFloat(Number(v).toPrecision(4)));

// ---------- 1a. Inspection d'une fonction f(x) pour le Clash ----------
const SHIELDS = [['N', 'ℕ'], ['Z', 'ℤ'], ['Q', 'ℚ']];
function standardFoe(S = 'R') { const f = newFighter('foe', 'Cible', 1, 'polyvalent', 3); f.S = S; f.energy = 0; return f; }
function standardMe() { const f = newFighter('me', 'Vous', 0, 'polyvalent', 3); f.energy = MAX_ENERGY; return f; }
function trial(src, foeS) {
  const me = standardMe(), foe = standardFoe(foeS);
  const st = { fighters: [me, foe], order: ['me', 'foe'], turnIdx: 0, round: 1, level: 3, mode: 'solo', seed: 1, allowed: null, noExpr: false, turnSeconds: null, done: false, winner: null };
  const { result } = applyMove(st, { kind: 'expr', src, actor: 'me', target: 'foe' }, { free: true });
  return result;
}
function selfTrial(src) {
  const me = standardMe();
  const st = { fighters: [me, standardFoe()], order: ['me', 'foe'], turnIdx: 0, round: 1, level: 3, mode: 'solo', seed: 1, allowed: null, noExpr: false, turnSeconds: null, done: false, winner: null };
  const { result } = applyMove(st, { kind: 'expr', src, actor: 'me', target: 'me' }, { free: true });
  return result;
}

export function inspectExpr(srcRaw) {
  const src = String(srcRaw ?? '').trim();
  const R = { kind: 'expr', src, status: 'refused', errors: [], weak: [], limits: [], copy: null, tex: '', cost: 0, power: 0, selfDmg: 0, copyDmg: 0, tier: null, coverage: 0, shielded: [], level: 0 };
  const err = (fr, en) => { R.errors.push(tx(fr, en)); return R; };
  if (!src) return err('Écris une fonction f(x), par exemple sqrt(x) ou 1/(x-1).', 'Write a function f(x), for example sqrt(x) or 1/(x-1).');
  if (src.length > 80) return err('Trop longue (80 caractères maximum).', 'Too long (80 characters max).');
  let ast;
  try { ast = parse(src); } catch (e) { return err(`Le moteur ne comprend pas cette écriture : ${e.message}`, `The engine does not understand this: ${e.message}`); }
  if (size(ast) > MAX_EXPR) return err(`Trop grande (taille ${size(ast)} > ${MAX_EXPR}) : le moteur la refuse pour éviter les blocages.`, `Too large (size ${size(ast)} > ${MAX_EXPR}): refused to avoid freezes.`);
  R.tex = astTex(ast); R.level = levelOfAst(ast);

  // échantillonnage numérique sur [−10, 10]
  const xs = []; for (let k = -20; k <= 20; k++) xs.push(k / 2);
  const ys = xs.map((x) => { const z = ev(ast, [x, 0]); return { x, re: z[0], im: z[1], real: Number.isFinite(z[0]) && Math.abs(z[1]) < 1e-9, fin: Number.isFinite(z[0]) && Number.isFinite(z[1]) }; });
  const realN = ys.filter((y) => y.real).length, cplxN = ys.filter((y) => y.fin && !y.real).length, undN = ys.length - realN - cplxN;
  R.coverage = realN / ys.length;
  if (ys.filter((y) => y.real).every((y) => Math.abs(y.re - y.x) < 1e-9) && realN === ys.length) return err('C’est l’identité : f(g) = g, elle ne change rien. Une arme doit transformer.', 'This is the identity: f(g) = g, it changes nothing. A weapon must transform.');
  if (realN === 0 && cplxN === 0) return err('f n’est définie nulle part sur [−10, 10] : aucune forme ne survivrait à cette arme.', 'f is defined nowhere on [−10, 10]: no fighter could survive this weapon.');

  // essais moteur
  const t1 = trial(src, 'R');
  if (t1.illegal) return err(`Le moteur refuse : ${t1.reason}`, `The engine refuses: ${t1.reason}`);
  R.power = Math.max(0, t1.dPV ?? 0); R.copyDmg = R.power;
  const sf = selfTrial(src); R.selfDmg = Math.max(0, sf.dPV ?? 0) + (sf.rupture ? sf.selfLoss ?? 0 : 0);
  for (const [S, sym] of SHIELDS) { const r = trial(src, S); if (!r.ok || r.blocked) R.shielded.push(sym); }
  const tC = trial(src, 'C');

  // coût (transparent) : coût d'écriture + surcharge proportionnelle aux dégâts
  const base = exprCost(ast), sur = surchargeOf(R.power);
  R.cost = base + sur; R.base = base; R.surcharge = sur;
  R.tier = R.power >= 100 ? 'master' : R.power >= 55 ? 'heavy' : R.power >= 20 ? 'medium' : 'light';
  if (R.cost > MAX_ENERGY) return err(`Coût ${R.cost} ⚡ > ${MAX_ENERGY} : tu ne pourrais jamais la lancer. Simplifie-la.`, `Cost ${R.cost} ⚡ > ${MAX_ENERGY}: you could never cast it. Simplify it.`);
  if (t1.ok === false && !t1.rupture) R.weak.push(tx('Sur une forme standard (g = x sur ℝ) elle ne produit aucun effet : ' + (t1.reason ?? ''), 'On a standard fighter (g = x on ℝ) it has no effect: ' + (t1.reason ?? '')));
  if (t1.rupture) R.weak.push(tx(`Sur une forme standard elle provoque une rupture (${t1.reason ?? ''}) : c’est le lanceur qui paie.`, `On a standard fighter it causes a rupture (${t1.reason ?? ''}): the caster pays.`));

  // points faibles
  if (undN > 0) {
    const bad = ys.filter((y) => !y.fin).map((y) => y.x);
    R.weak.push(tx(`Indéfinie sur ${Math.round((undN / ys.length) * 100)} % de [−10, 10] (par ex. en x = ${bad.slice(0, 3).map(fmt).join(', ')}) : un adversaire peut te pousser dans ces zones.`, `Undefined on ${Math.round((undN / ys.length) * 100)} % of [−10, 10] (e.g. at x = ${bad.slice(0, 3).map(fmt).join(', ')}): an opponent can push you into those zones.`));
  }
  if (cplxN > 0) R.weak.push(tx(`Sort de ℝ pour ${Math.round((cplxN / ys.length) * 100)} % des x : sans ℂ, la partie non réelle est refusée ; avec ℂ, tu perds l’ordre (plus de seuil).`, `Leaves ℝ for ${Math.round((cplxN / ys.length) * 100)} % of x: without ℂ the non‑real part is refused; with ℂ you lose the order (no thresholds).`));
  const real = ys.filter((y) => y.real);
  const sorted = [...real].sort((a, b) => a.re - b.re);
  let dup = 0; for (let i = 1; i < sorted.length; i++) if (Math.abs(sorted[i].re - sorted[i - 1].re) < 1e-9 && sorted[i].x !== sorted[i - 1].x) dup++;
  if (dup > 0) R.weak.push(tx('Non injective : deux x différents donnent la même valeur (ex. f(x) = f(−x)). L’information est perdue et la Réciproque ne pourra pas la défaire.', 'Not injective: two different x give the same value (e.g. f(x) = f(−x)). Information is lost and the Inverse cannot undo it.'));
  const vals = real.map((y) => y.re), mn = Math.min(...vals), mx = Math.max(...vals);
  if (real.length && mx - mn < 1e-9) R.weak.push(tx('Constante : elle écrase la forme en une valeur unique. Puissante en apparence, mais irréversible pour toi aussi.', 'Constant: it crushes the shape to one value. Powerful‑looking, but irreversible for you too.'));
  if (real.length && Math.max(Math.abs(mn), Math.abs(mx)) > 1e6) R.weak.push(tx('Explose très vite (valeurs > 10⁶) : instable, dépendante de la précision des nombres.', 'Blows up very fast (values > 10⁶): unstable, depends on number precision.'));
  const poles = []; for (let i = 1; i < ys.length; i++) if (ys[i].real && ys[i - 1].real && Math.abs(ys[i].re) > 50 * (Math.abs(ys[i - 1].re) + 1) && Math.abs(ys[i].re) > 100) poles.push(ys[i].x);
  if (poles.length) R.weak.push(tx(`Pôle probable près de x ≈ ${poles.slice(0, 2).map(fmt).join(', ')} : un trou s’ouvre dans le domaine et la continuité y est perdue.`, `Likely pole near x ≈ ${poles.slice(0, 2).map(fmt).join(', ')}: a hole opens in the domain and continuity is lost there.`));
  if (R.shielded.length) R.weak.push(tx(`Expulsée par un bouclier ${R.shielded.join(', ')} : l’adversaire qui s’y enferme neutralise ton arme.`, `Expelled by a ${R.shielded.join(', ')} shield: an opponent who locks into it neutralises your weapon.`));
  if (R.selfDmg > 5) R.weak.push(tx(`Utilisée sur toi-même elle te coûte ≈ ${fmt(R.selfDmg)} PV : ne la renvoie pas contre ta propre forme.`, `Used on yourself it costs ≈ ${fmt(R.selfDmg)} HP: do not turn it on your own shape.`));
  if (tC.ok && !t1.rupture && (tC.dPV ?? 0) < R.power * 0.3 && R.power > 10) R.weak.push(tx('Beaucoup moins efficace contre un adversaire qui a déployé ℂ (les conditions de signe y disparaissent).', 'Much less effective against an opponent who deployed ℂ (sign conditions vanish there).'));
  if (R.level > 0) R.limits.push(tx(`Niveau minimal : ${['Collège', 'Lycée', 'L1', 'L2'][R.level]} (elle utilise des fonctions débloquées plus tard).`, `Minimum level: ${['Middle school', 'High school', 'L1', 'L2'][R.level]} (it uses functions unlocked later).`));
  R.limits.push(tx(`Coût : ${R.cost} ⚡ (écriture ${base} + surcharge de puissance ${sur}). Énergie max : ${MAX_ENERGY}.`, `Cost: ${R.cost} ⚡ (writing ${base} + power surcharge ${sur}). Max energy: ${MAX_ENERGY}.`));
  R.limits.push(tx('Taille maximale 40 nœuds ; le moteur applique f à la forme g (g ← f∘g) et recalcule le domaine : aucune loi n’est contournée.', 'Maximum size 40 nodes; the engine applies f to the shape g (g ← f∘g) and recomputes the domain: no law is bypassed.'));
  R.limits.push(tx('Désactivée en mode enseignant « sans expression libre ».', 'Disabled in teacher mode « no free expression ».'));
  // la carte maîtresse
  R.copy = tx(
    `⚠ Carte maîtresse : dans le Clash, toute fonction que tu joues devient lisible par l’adversaire — il peut la recopier et te la renvoyer. Contre une forme standard elle retire ≈ ${fmt(R.copyDmg)} PV : c’est ce que tu risques d’encaisser. Garde-la pour le bon moment, ou protège-toi d’avance (bouclier ${R.shielded.length ? 'déjà expulsé par ' + R.shielded.join(', ') : 'ℕ/ℤ/ℚ'}).`,
    `⚠ Master card: in Clash, any function you play becomes readable by your opponent — they can copy it and send it back. Against a standard shape it removes ≈ ${fmt(R.copyDmg)} HP: that is what you risk taking. Keep it for the right moment, or protect yourself in advance (${R.shielded.length ? 'shield already expelled by ' + R.shielded.join(', ') : 'ℕ/ℤ/ℚ shield'}).`);
  R.status = R.weak.length ? 'caution' : 'certified';
  return R;
}

export function forgeWeapon(name, src) {
  const rep = inspectExpr(src);
  if (rep.status === 'refused') return { ok: false, report: rep };
  const nm = String(name || '').trim().slice(0, 24) || 'Arme';
  const body = { v: 1, kind: 'expr', name: nm, src: String(src).trim(), cost: rep.cost, power: Math.round(rep.power) };
  return { ok: true, report: rep, weapon: { ...body, id: 'w' + hash(nm + src + Date.now()).slice(0, 7), sig: seal(body) } };
}
// Une arme est « certifiée » si l'empreinte correspond ET si l'inspection recalculée redonne le même coût
export function verifyWeapon(w) {
  if (!w || w.kind !== 'expr') return false;
  const body = { v: w.v, kind: w.kind, name: w.name, src: w.src, cost: w.cost, power: w.power };
  if (seal(body) !== w.sig) return false;
  const rep = inspectExpr(w.src);
  return rep.status !== 'refused' && rep.cost === w.cost;
}
// Coût attendu par le Chérif pour un coup « forgé » : sert à l'audit des parties
export const weaponCost = (src) => { const r = inspectExpr(src); return r.status === 'refused' ? null : r.cost; };

// ---------- 1b. Inspection d'une chaîne de compétences pour Battle ----------
const INVERSE_PAIRS = [['add1', 'sub1'], ['sub1', 'add1'], ['add5', 'sub5'], ['sub5', 'add5'], ['neg', 'neg'], ['inv', 'inv'], ['mul2', 'half'], ['half', 'mul2'], ['muli', 'muli']];
export function inspectChain(steps, ci = 9) {
  const R = { kind: 'chain', status: 'refused', errors: [], weak: [], limits: [], copy: null, steps: [...steps], cost: 0, cd: 0, kills: 0, zones: [], tex: steps.map((id) => SKILLS[id]?.tex ?? '?').join(' → ') };
  const err = (fr, en) => { R.errors.push(tx(fr, en)); return R; };
  if (!steps.length) return err('Choisis au moins une étape.', 'Pick at least one step.');
  if (steps.length > MAX_STEPS) return err(`Trop longue : ${MAX_STEPS} étapes au plus.`, `Too long: ${MAX_STEPS} steps at most.`);
  const have = new Set(skillsFor(ci));
  for (const id of steps) {
    if (!SKILLS[id] || SKILLS[id].custom) return err(`Étape inconnue : ${id}.`, `Unknown step: ${id}.`);
    if (!have.has(id)) return err(`« ${SKILLS[id].tex} » n’est pas encore débloquée à cette classe.`, `“${SKILLS[id].tex}” is not unlocked at this class yet.`);
    if (id === 'zero') return err('×0 est interdit dans une chaîne forgée : annuler n’importe quel ennemi en un geste serait une puissance sans loi.', '×0 is forbidden in a forged chain: annulling any enemy in one move would be power without a law.');
  }
  for (let i = 1; i < steps.length; i++) if (INVERSE_PAIRS.some(([a, b]) => a === steps[i - 1] && b === steps[i])) return err(`« ${SKILLS[steps[i - 1]].tex} » puis « ${SKILLS[steps[i]].tex} » s’annulent : la chaîne tourne en rond.`, `“${SKILLS[steps[i - 1]].tex}” then “${SKILLS[steps[i]].tex}” cancel out: the chain goes in circles.`);
  // essais : 40 valeurs par ensemble accessible
  const rng = makeRng(7), mz = maxZoneOf(ci); let tot = 0, killTot = 0;
  for (let z = 0; z <= mz; z++) {
    let ok = 0, kill = 0, n = 0; const why = new Map();
    for (let i = 0; i < 40; i++) {
      let v = makeValue(ci, rng, { zone: z }); n++;
      let failed = null;
      for (let k = 0; k < steps.length; k++) { const r = applySkill(steps[k], v, ctxZ(z)); if (r.fail) { failed = { k, why: r.fail }; break; } v = r.val; }
      if (failed) { const key = `${failed.k + 1}|${failed.why.fr}`; why.set(key, { ...failed, c: (why.get(key)?.c ?? 0) + 1 }); }
      else { ok++; if (isDead(v)) kill++; }
    }
    R.zones.push({ z, sym: ZSYM[z], applies: ok / n, kills: kill / n });
    tot += n; killTot += kill;
    if (ok / n < 0.5) {
      const top = [...why.values()].sort((a, b) => b.c - a.c)[0];
      R.weak.push(tx(`Dans ${ZSYM[z]} elle échoue dans ${Math.round((1 - ok / n) * 100)} % des cas${top ? ` (étape ${top.k + 1} : ${top.why.fr})` : ''}.`, `In ${ZSYM[z]} it fails in ${Math.round((1 - ok / n) * 100)} % of cases${top ? ` (step ${top.k + 1}: ${top.why.en})` : ''}.`));
    }
  }
  R.kills = killTot / tot;
  const best = Math.max(...R.zones.map((z) => z.kills));
  if (best === 0) R.weak.push(tx('Elle n’annule aucun ennemi toute seule : elle prépare un coup (à compléter par une autre compétence).', 'It annuls no enemy by itself: it sets up a move (to be completed by another skill).'));
  if (R.zones.every((z) => z.applies === 1)) R.limits.push(tx('Elle s’applique sans erreur à tous les ennemis testés.', 'It applies without error to every tested enemy.'));
  const cs = steps.reduce((a, id) => a + SKILLS[id].cost, 0), cdt = steps.reduce((a, id) => a + SKILLS[id].cd, 0);
  const sur = Math.ceil(best * 3);
  R.cost = Math.min(MAX_ENERGY_B, cs + steps.length + sur); R.cd = +(cdt + 0.4 * steps.length + best).toFixed(2);
  R.limits.push(tx(`Coût ${R.cost} ⚡ (étapes ${cs} + 1 par étape + surcharge ${sur} selon son taux d’annulation) · recharge ${R.cd} s.`, `Cost ${R.cost} ⚡ (steps ${cs} + 1 per step + surcharge ${sur} from its annulment rate) · cooldown ${R.cd} s.`));
  R.limits.push(tx(`${MAX_STEPS} étapes au plus ; ×0 interdit ; chaque étape reste soumise à ses conditions et à l’ensemble où l’on se trouve.`, `${MAX_STEPS} steps max; ×0 forbidden; each step still obeys its conditions and the set you are in.`));
  R.limits.push(tx('Un geste unique ne donne pas le bonus de combo d’une vraie chaîne enchaînée à la main.', 'A single gesture does not earn the combo bonus of a real chain played by hand.'));
  R.copy = tx('Les armes de Battle ne sont pas recopiables par un adversaire ; mais dans le Clash, c’est une fonction f(x) qui sert d’arme, et elle, elle l’est.', 'Battle weapons cannot be copied by an opponent; in Clash, however, a function f(x) is the weapon, and that one can be copied.');
  R.status = R.weak.length ? 'caution' : 'certified';
  return R;
}
export function forgeChain(name, steps, ci) {
  const rep = inspectChain(steps, ci);
  if (rep.status === 'refused') return { ok: false, report: rep };
  const nm = String(name || '').trim().slice(0, 14) || 'Combo';
  const body = { v: 1, kind: 'chain', name: nm, steps: [...steps], ci, cost: rep.cost, cd: rep.cd };
  return { ok: true, report: rep, weapon: { ...body, id: 'x:' + hash(nm + steps.join() + Date.now()).slice(0, 6), sig: seal(body) } };
}
export function verifyChain(w) {
  if (!w || w.kind !== 'chain') return false;
  const body = { v: w.v, kind: w.kind, name: w.name, steps: w.steps, ci: w.ci, cost: w.cost, cd: w.cd };
  if (seal(body) !== w.sig) return false;
  const rep = inspectChain(w.steps, w.ci);
  return rep.status !== 'refused' && rep.cost === w.cost && Math.abs(rep.cd - w.cd) < 1e-9;
}

// ---------- 3. Audits ----------
export function auditBattle(st) {
  const bad = [];
  const add = (fr, en) => bad.push(tx(fr, en));
  if (!(st.base >= 0 && st.base <= st.baseMax + 1e-6)) add('Points de vie hors limites.', 'Health out of bounds.');
  if (!(st.energy >= -1e-6 && st.energy <= MAX_ENERGY_B + 1e-6)) add('Énergie hors limites.', 'Energy out of bounds.');
  if (st.score < 0 || st.kills < 0 || !Number.isFinite(st.score)) add('Score incohérent.', 'Inconsistent score.');
  if (st.spawned !== undefined && st.kills > st.spawned) add('Plus d’ennemis détruits que d’ennemis apparus.', 'More enemies destroyed than ever appeared.');
  if (Math.hypot(st.hx, st.hy) > ZR + 1) add('Héros hors de l’espace.', 'Hero outside the space.');
  const maxPts = (st.spawned ?? st.kills) * 200 * 5 * 2.6;
  if (st.score > maxPts + 1) add('Score supérieur au maximum théorique.', 'Score above the theoretical maximum.');
  for (const h of st.heroes) for (const [id, v] of Object.entries(h.cd)) if (SKILLS[id] && v > SKILLS[id].cd + 1e-6) add(`Recharge anormale pour ${id}.`, `Abnormal cooldown for ${id}.`);
  return bad;
}
export function auditGame(G) {
  const bad = [];
  const add = (fr, en) => bad.push(tx(fr, en));
  for (const f of G.fighters) {
    if (!(f.energy >= -1e-6 && f.energy <= MAX_ENERGY + 1e-6)) add(`Énergie de ${f.name} hors limites.`, `${f.name}'s energy out of bounds.`);
    if ((f.extra ?? 0) < -1e-6) add(`Bonus de PV illégitime pour ${f.name}.`, `Illegitimate HP bonus for ${f.name}.`);
    if (f.alive && pvF(f) > 200 + 1e-6) add(`PV de ${f.name} au‑dessus du maximum.`, `${f.name}'s HP above the maximum.`);
    if (size(f.g) > 400) add(`Forme de ${f.name} anormalement grande.`, `${f.name}'s shape is abnormally large.`);
  }
  if ((G.copied?.length ?? 0) > 16) add('Journal de copies anormal.', 'Abnormal copy log.');
  return bad;
}

export { setTex };
