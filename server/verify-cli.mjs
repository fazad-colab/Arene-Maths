// Pont Node pour le serveur Python (PythonAnywhere) : lit un JSON sur stdin, répond un JSON sur stdout.
// Le MÊME moteur que le jeu fait le rejeu ; la clé de signature vient de la variable d'environnement CHERIF_SECRET.
//   op = 'verify'  : { op, mode:'battle'|'clash', rec, player }  → { ok, reasons, flags, result, points }
//   op = 'certify' : { op, weapon, player }                       → { ok, weapon, cert } | { ok:false, reason }
import crypto from 'node:crypto';
import { verifyBattle, verifyClash, battlePoints, clashPoints } from '../src/verify.js';
import { inspectChain, inspectExpr } from '../src/sheriff.js';
import { pvpRun, pvpSummary, botEvents } from '../src/pvp.js';
import { trapFromSeed } from '../src/quick/traps.js';
import { scoreOf } from '../src/quick/duel.js';

const SECRET = process.env.CHERIF_SECRET ?? '';
const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const canonW = (w, player) => (w.kind === 'chain' ? `chain|${w.id}|${w.name}|${w.steps.join(',')}|${w.ci}|${w.cost}|${w.cd.toFixed(6)}|${player}` : `expr|${w.src}|${w.cost}|${player}`);
const certOkFor = (player) => (w) => typeof w.cert === 'string' && safeEq(w.cert, hmac(w.steps ? canonW({ ...w, kind: 'chain' }, player) : canonW({ kind: 'expr', src: String(w.src).trim(), cost: inspectExpr(w.src).cost }, player)));

let raw = '';
process.stdin.setEncoding('utf8');
for await (const c of process.stdin) raw += c;
let out;
try {
  const m = JSON.parse(raw);
  if (!SECRET) throw new Error('CHERIF_SECRET manquant');
  if (m.op === 'verify') {
    const v = m.mode === 'battle' ? verifyBattle(m.rec, { certOk: certOkFor(m.player) }) : verifyClash(m.rec, { certOk: certOkFor(m.player) });
    let points = 0;
    if (v.ok) points = m.mode === 'battle' ? battlePoints(v.result) : clashPoints(v.result);
    out = { ok: !!v.ok, reasons: v.reasons ?? [], flags: v.flags ?? [], result: v.result ?? null, points };
  } else if (m.op === 'pvp') {   // duel entre joueurs : rejeu complet du journal de coups
    const r = pvpRun(m.cfg, m.log);
    out = r.ok ? { ok: true, ...pvpSummary(m.cfg, r) } : { ok: false, reason: r.reason };
  } else if (m.op === 'pvp_bot') {   // coup d'un bot d'entraînement
    out = botEvents(m.cfg, m.log, ['facile', 'normal', 'difficile'].includes(m.diff) ? m.diff : 'facile');
  } else if (m.op === 'quick') {   // duel éclair : le serveur note la réponse avec le même code que le jeu
    const trap = trapFromSeed(m.seed), correct = !!trap.choices[m.choice]?.ok;
    out = { ok: true, correct, cat: trap.cat, ...scoreOf(correct, m.ms), img: crypto.createHash('sha256').update(trap.q.fr).digest('hex').slice(0, 16) };
  } else if (m.op === 'certify') {
    const w = m.weapon;
    if (!w || typeof w !== 'object') out = { error: 'Arme manquante.' };
    else if (w.kind === 'chain') {
      if (!Array.isArray(w.steps) || !w.steps.every((x) => typeof x === 'string') || !Number.isInteger(w.ci) || typeof w.id !== 'string' || !/^x:[0-9a-z]{1,12}$/.test(w.id)) out = { error: 'Chaîne invalide.' };
      else {
        const rep = inspectChain(w.steps, w.ci);
        if (rep.status === 'refused') out = { ok: false, reason: rep.errors.map((e) => e.fr).join(' ') };
        else { const full = { kind: 'chain', id: w.id, name: String(w.name ?? 'Combo').slice(0, 14), steps: w.steps, ci: w.ci, cost: rep.cost, cd: rep.cd }; out = { ok: true, weapon: full, cert: hmac(canonW(full, m.player)) }; }
      }
    } else if (w.kind === 'expr') {
      if (typeof w.src !== 'string' || w.src.length > 80) out = { error: 'Expression invalide.' };
      else {
        const rep = inspectExpr(w.src);
        if (rep.status === 'refused') out = { ok: false, reason: rep.errors.map((e) => e.fr).join(' ') };
        else { const full = { kind: 'expr', src: w.src.trim(), name: String(w.name ?? 'Arme').slice(0, 24), cost: rep.cost }; out = { ok: true, weapon: full, cert: hmac(canonW(full, m.player)) }; }
      }
    } else out = { error: 'Type d’arme inconnu.' };
  } else out = { error: 'Opération inconnue.' };
} catch (e) { out = { error: 'Erreur de vérification : ' + String(e.message).slice(0, 120) }; }
process.stdout.write(JSON.stringify(out));
