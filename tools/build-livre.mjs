// Génère docs/LIVRE-ARENE.md : texte du livre (tools/livre-source.md) + annexes de lois extraites du code (donc toujours exactes).
// Usage : node tools/build-livre.mjs
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
const { SKILLS, ZSYM, ZLAW, maxZoneOf, startZoneOf } = await import(R + 'src/battle/engine.js');
const { CARDS } = await import(R + 'src/engine/game.js');
const { CLASSES } = await import(R + 'src/classes.js');
const fr = (await import(R + 'src/lang/fr.js')).default;
const en = (await import(R + 'src/lang/en.js')).default;
const D = { fr, en };
const LV = { fr: ['Collège', 'Lycée', 'L1', 'L2'], en: ['Middle school', 'High school', 'Year 1', 'Year 2'] };
const c = (x) => String(x).replace(/\|/g, '∣');
const TXT = {
  fr: { annex: 'ANNEXES — LES LOIS EN TABLEAUX', note: 'Générées automatiquement à partir du code du jeu : ce que tu lis ici est exactement ce que le moteur applique.', A: 'Annexe A — Les cinq mondes', B: 'Annexe B — Les compétences de Battle', C: 'Annexe C — Les cartes du Clash',
    th1: ['Monde', 'Loi'], th2: ['Classe', 'Monde de départ', 'Monde maximal'], th3: ['Symbole', 'Nom', 'Famille', 'Classe', 'Coût ⚡', 'Loi'], th4: ['Carte', 'Coût ⚡', 'Niveau', 'Loi'], role: { alg: 'Algèbre', ana: 'Analyse', ens: 'Ensembles' }, src: 'livre-source.md', out: 'LIVRE-ARENE.md' },
  en: { annex: 'ANNEXES — THE LAWS IN TABLES', note: 'Automatically generated from the game code: what you read here is exactly what the engine applies.', A: 'Annex A — The five worlds', B: 'Annex B — Battle skills', C: 'Annex C — Clash cards',
    th1: ['World', 'Law'], th2: ['Class', 'Starting world', 'Maximum world'], th3: ['Symbol', 'Name', 'Family', 'Class', 'Cost ⚡', 'Law'], th4: ['Card', 'Cost ⚡', 'Level', 'Law'], role: { alg: 'Algebra', ana: 'Analysis', ens: 'Sets' }, src: 'livre-source.en.md', out: 'LIVRE-ARENE.en.md' },
};
const row = (a) => `| ${a.join(' | ')} |\n|${a.map(() => '---').join('|')}|\n`;
for (const lg of ['fr', 'en']) {
  const X = TXT[lg], d = D[lg];
  const nm = (id) => d['c.' + id + '.n'] ?? CARDS[id].name;
  let a = `\n---\n\n# ${X.annex}\n\n*${X.note}*\n\n## ${X.A}\n\n` + row(X.th1);
  ZSYM.forEach((z, i) => { a += `| ${z} | ${c(ZLAW[i][lg])} |\n`; });
  a += '\n' + row(X.th2);
  CLASSES.forEach((k, i) => { a += `| ${k.name[lg]} | ${ZSYM[startZoneOf(i)]} | ${ZSYM[maxZoneOf(i)]} |\n`; });
  a += `\n## ${X.B}\n\n` + row(X.th3);
  for (const k of Object.values(SKILLS)) if (!k.custom) a += `| ${c(k.tex)} | ${c(k.name[lg])} | ${X.role[k.role]} | ${CLASSES[k.min]?.name[lg] ?? k.min} | ${k.cost} | ${c(k.law[lg])} |\n`;
  a += `\n## ${X.C}\n\n` + row(X.th4);
  for (const [id, k] of Object.entries(CARDS)) a += `| ${c(nm(id))} | ${k.cost} | ${LV[lg][k.level]} | ${c(d['c.' + id + '.l'] ?? k.law)} |\n`;
  const src = fs.readFileSync(R + 'tools/' + X.src, 'utf8');
  fs.writeFileSync(R + 'docs/' + X.out, src.replace('<!--ANNEXES-->', a));
  console.log('docs/' + X.out, fs.statSync(R + 'docs/' + X.out).size, 'octets');
}
