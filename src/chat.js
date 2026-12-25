// Communication entre combattants : messages (texte + voix) et cris de douleur, selon la langue.
// Voix : synthèse vocale du navigateur (speechSynthesis), hors ligne si une voix locale est installée.
import { settings } from './store.js';
import { music } from './music.js';

export const CATS = ['greet', 'threat', 'taunt', 'hurt', 'cheer', 'tactic', 'chat', 'win', 'lose', 'lowhp', 'thanks', 'sorry', 'fail', 'reply'];
// Catégories proposées dans la palette de discussion rapide du joueur
export const QUICK = ['greet', 'threat', 'taunt', 'chat', 'tactic', 'thanks', 'sorry'];

export const MSGS = {
  fr: {
    greet: ['Salut tout le monde, que le meilleur domaine gagne !', 'Bonjour ! Prêts à définir quelques fonctions ?', 'Bonsoir, mathématiciens. Que la rigueur soit avec nous.', 'Coucou ! J’espère que vos domaines sont bien définis.', 'Salutations, équipe. On reste dans ℝ, d’accord ?', 'Bienvenue dans l’arène, que le meilleur théorème l’emporte.', 'Hello ! Je prends la dérivée, vous prenez les limites ?', 'Bonne chance à tous, et surtout, pas de division par zéro.', 'Salut ! Aujourd’hui je me sens continu.', 'Bonjour l’arène ! On commence par une petite composition ?'],
    threat: ['Ton domaine va rétrécir, {n} !', 'Je vais te retirer tes points un par un.', 'Tu ne survivras pas à ma racine carrée.', 'Prépare-toi : ton ensemble de définition est en danger.', 'Je vais te dériver jusqu’à l’extinction.', 'Attention {n}, ça va couper là où ça fait mal.', 'Ta courbe n’est pas assez continue pour m’arrêter.', 'Je te sors de ton domaine, {n} !', 'Tu as un trou dans ta défense, je le sens.', 'Ma série diverge… et toi aussi tu vas diverger.', 'Tes valeurs vont disparaître une à une.', 'Je vise ton existence, {n}, et je ne rate pas.'],
    taunt: ['Même un polynôme de degré 1 attaque mieux que ça.', 'Tu as oublié la condition d’existence, hein ?', 'C’était la preuve la plus faible que j’aie jamais vue.', 'Tu n’es même pas dérivable, {n}.', 'Ton domaine est plus troué qu’un fromage.', 'Encore raté ! Relis ton cours.', 'Tu confonds implication et équivalence, avoue.', 'Je m’attendais à mieux d’un L2.', 'Trop facile, c’est une évidence.', 'Ça converge vers zéro, ton niveau.'],
    hurt: ['Aïe ! Mon domaine !', 'Ouch, ça pique en plein dans l’ensemble de définition.', 'Argh ! Je perds de l’existence.', 'Bien joué… mais je reviens.', 'Touché ! Ça faisait longtemps.', 'Je sens mes points s’envoler.', 'Pas mon intervalle ! Pas mon intervalle !', 'Outch, rupture de continuité.'],
    cheer: ['Beau coup, continue comme ça !', 'Excellent, tu es en pleine convergence.', 'Bravo ! Une démonstration propre.', 'Bien vu ! Ça, c’est de la rigueur.', 'Tu as son domaine en ligne de mire, vas-y.', 'Super, on garde le rythme.', 'Magnifique, c’est exactement ce qu’il fallait.', 'Ne lâche rien, on est plus forts à plusieurs.', 'Du très beau travail d’équipe !'],
    tactic: ['Visons son domaine, c’est sa faiblesse.', 'Attention au trou en zéro, ne t’y aventure pas.', 'Utilisons la racine pour couper ses négatifs.', 'Protégeons-nous dans ℝ, ça bloque les complexes.', 'Je couvre ta position, bouge-toi vers la droite.', 'Réparons d’abord le trou, ensuite on attaque.', 'Combinons nos coups : tu coupes, je dérive.', 'Ne dérive pas sans vérifier la dérivabilité !', 'Garde de l’énergie pour la riposte.', 'Concentrons le feu sur le plus fragile.', 'Pense à la réciproque, elle inverse son effet.', 'On passe dans ℂ pour sortir de l’impasse ?'],
    chat: ['Tu préfères ℝ ou ℂ ? Moi, ℝ, c’est plus ordonné.', 'Savais-tu que √(x²) = |x| ? C’est un classique.', 'Le théorème des valeurs intermédiaires me fait toujours sourire.', 'Une suite bornée et monotone converge, ça rassure.', 'Qui a eu l’idée de diviser par zéro ? Sérieusement.', 'La série harmonique diverge, mais si lentement…', 'Moi, mon rêve, c’est une fonction de classe C∞.', 'Un petit café et on reprend la démonstration ?', 'Les limites, c’est la vie. Il faut savoir s’approcher sans toucher.', 'Euler avait raison sur presque tout.', 'Pense à la densité de ℚ dans ℝ, c’est fascinant.', 'Je crois qu’on tient un bon combat, non ?'],
    win: ['Victoire ! CQFD.', 'Et voilà, démonstration terminée.', 'On a gagné, quelle belle équipe !', 'Ce qu’il fallait démontrer, c’est fait.', 'Bien joué à tous, c’était rigoureux.', 'Le domaine est à nous !'],
    lose: ['Aïe, on a perdu… je révise mes limites.', 'Bien joué à vous, la prochaine fois sera la bonne.', 'Une défaite, une leçon, un contre-exemple.', 'Mon domaine s’est effondré. Revanche ?', 'Je retourne à mes exercices.', 'Respect, c’était propre.'],
    lowhp: ['Je ne tiens plus qu’à un fil, mon domaine est presque vide !', 'Mes PV s’effondrent, couvrez-moi !', 'Attention, je suis au bord de l’inexistence.', 'Il me reste si peu d’ensemble de définition…', 'Je suis en train de disparaître !', 'Un dernier effort, je m’accroche !'],
    thanks: ['Merci, c’était bien joué !', 'Merci pour le coup de main.', 'Un grand merci, équipe.', 'Merci, tu m’as sauvé le domaine !', 'Reconnaissance éternelle, mon ami.'],
    sorry: ['Oups, désolé, mauvaise composition.', 'Pardon, j’ai raté mon coup.', 'Désolé, j’ai oublié une condition.', 'Mea culpa, erreur de signe.', 'Pardon, je recommence plus proprement.'],
    fail: ['Zut, j’ai violé une condition !', 'Oups, rupture de ma part.', 'Raté, je n’avais pas vérifié le domaine.', 'Aïe, mon calcul était faux.', 'Je me suis pris les pieds dans un trou.', 'Mauvaise hypothèse, j’en subis la conséquence.', 'Je n’aurais pas dû diviser par zéro.'],
    reply: ['Reçu, on fait comme ça.', 'D’accord, je te suis.', 'Bonne idée, j’y vais.', 'Ha ha, bien dit !', 'Pas faux, pas faux du tout.', 'Compris !'],
  },
  en: {
    greet: ['Hello everyone, may the best domain win!', 'Hi! Ready to define a few functions?', 'Good evening, mathematicians. May rigor be with us.', 'Hey there! I hope your domains are well defined.', 'Greetings, team. We stay in ℝ, right?', 'Welcome to the arena, may the best theorem prevail.', 'Hello! I take the derivative, you take the limits?', 'Good luck all, and above all, no division by zero.', 'Hi! Today I feel continuous.', 'Hello arena! Shall we start with a little composition?'],
    threat: ['Your domain is about to shrink, {n}!', 'I will remove your points one by one.', 'You will not survive my square root.', 'Brace yourself: your domain of definition is in danger.', 'I will differentiate you into extinction.', 'Careful {n}, this is going to cut where it hurts.', 'Your curve is not continuous enough to stop me.', 'I am taking you out of your domain, {n}!', 'There is a hole in your defense, I can feel it.', 'My series diverges… and so will you.', 'Your values will vanish one by one.', 'I am aiming at your existence, {n}, and I do not miss.'],
    taunt: ['Even a degree-1 polynomial attacks better than that.', 'You forgot the existence condition, didn’t you?', 'That was the weakest proof I have ever seen.', 'You are not even differentiable, {n}.', 'Your domain has more holes than Swiss cheese.', 'Missed again! Reread your lecture notes.', 'You mix up implication and equivalence, admit it.', 'I expected better from a second-year student.', 'Too easy, it is obvious.', 'Your level converges to zero.'],
    hurt: ['Ouch! My domain!', 'Ouch, that stings right in the domain of definition.', 'Argh! I am losing existence.', 'Well played… but I will be back.', 'Hit! It has been a while.', 'I can feel my points flying away.', 'Not my interval! Not my interval!', 'Ouch, continuity broken.'],
    cheer: ['Nice shot, keep it up!', 'Excellent, you are fully converging.', 'Bravo! A clean proof.', 'Well spotted! That is rigor.', 'You have its domain in your sights, go!', 'Great, we keep the pace.', 'Beautiful, exactly what was needed.', 'Do not give up, we are stronger together.', 'Very nice teamwork!'],
    tactic: ['Let us aim at its domain, that is its weakness.', 'Watch out for the hole at zero, do not go there.', 'Let us use the square root to cut its negatives.', 'Let us shelter in ℝ, it blocks the complex numbers.', 'I cover your position, move to the right.', 'Let us fix the hole first, then attack.', 'Let us combine: you cut, I differentiate.', 'Do not differentiate without checking differentiability!', 'Save some energy for the riposte.', 'Let us focus fire on the most fragile one.', 'Think of the inverse function, it reverses its effect.', 'Shall we go into ℂ to get out of the dead end?'],
    chat: ['Do you prefer ℝ or ℂ? I like ℝ, it is more orderly.', 'Did you know √(x²) = |x|? A classic.', 'The intermediate value theorem always makes me smile.', 'A bounded monotone sequence converges, how reassuring.', 'Who had the idea of dividing by zero? Seriously.', 'The harmonic series diverges, but so slowly…', 'My dream is a C∞ function.', 'A little coffee and we resume the proof?', 'Limits are life. You must approach without touching.', 'Euler was right about almost everything.', 'Think about the density of ℚ in ℝ, it is fascinating.', 'I think we have a good fight going, don’t you?'],
    win: ['Victory! QED.', 'And there it is, proof complete.', 'We won, what a great team!', 'What was to be shown has been shown.', 'Well played everyone, that was rigorous.', 'The domain is ours!'],
    lose: ['Ouch, we lost… I am revising my limits.', 'Well played, next time will be ours.', 'One defeat, one lesson, one counterexample.', 'My domain collapsed. Rematch?', 'Back to my exercises.', 'Respect, that was clean.'],
    lowhp: ['I am hanging by a thread, my domain is almost empty!', 'My HP is collapsing, cover me!', 'Careful, I am on the edge of non-existence.', 'So little of my domain remains…', 'I am disappearing!', 'One last effort, I am holding on!'],
    thanks: ['Thanks, that was well played!', 'Thanks for the helping hand.', 'A big thank you, team.', 'Thanks, you saved my domain!', 'Eternal gratitude, my friend.'],
    sorry: ['Oops, sorry, bad composition.', 'Sorry, I missed my shot.', 'Sorry, I forgot a condition.', 'Mea culpa, sign error.', 'Sorry, I will redo it more cleanly.'],
    fail: ['Damn, I violated a condition!', 'Oops, a rupture on my side.', 'Missed, I had not checked the domain.', 'Ouch, my computation was wrong.', 'I tripped on a hole.', 'Wrong hypothesis, I suffer the consequence.', 'I should not have divided by zero.'],
    reply: ['Got it, we do it this way.', 'Okay, I follow you.', 'Good idea, I am on it.', 'Ha ha, well said!', 'Not wrong, not wrong at all.', 'Understood!'],
  },
};
export const CRIES = {
  fr: ['Aïe !', 'Ouch !', 'Argh !', 'Aaah !', 'Hmpf !', 'Ouille !', 'Oh non !', 'Aïe aïe aïe !'],
  en: ['Ouch!', 'Argh!', 'Aaah!', 'Oof!', 'Ugh!', 'Ow!', 'Oh no!', 'Aaagh!'],
};
export const BIG_CRIES = { fr: ['Aaaaargh !', 'Noooon !', 'Aaaaaah !'], en: ['Aaaaargh!', 'Nooooo!', 'Aaaaaah!'] };

export const dictLang = (lang) => (lang === 'en' ? 'en' : 'fr'); // le shikomori retombe sur le français (texte et voix)
export const msgsFor = (lang, cat) => MSGS[dictLang(lang)][cat] ?? [];

const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
let sink = { bubble: () => {}, feed: () => {} };
let lastSay = 0;
const lastIdx = {};
let voices = [];
const loadVoices = () => { try { voices = window.speechSynthesis?.getVoices?.() ?? []; } catch { voices = []; } };
if (typeof window !== 'undefined' && window.speechSynthesis) { loadVoices(); try { window.speechSynthesis.onvoiceschanged = loadVoices; } catch { /* ignoré */ } }

export function setSink(s) { sink = { ...sink, ...s }; }

function pickVoiceUnused(lang, key) {
  const want = dictLang(lang) === 'en' ? 'en' : 'fr';
  const list = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(want));
  if (!list.length) return null;
  return list[hash(key) % list.length];
}
// Profils vocaux : un par combattant (hauteur, vitesse, voix du système si plusieurs), attribués au début de la partie
const PROFILES = [{ p: 1.0, r: 1.0 }, { p: 1.55, r: 1.06 }, { p: 0.62, r: 0.92 }, { p: 1.85, r: 1.12 }, { p: 0.8, r: 0.98 }, { p: 1.3, r: 1.02 }, { p: 0.5, r: 0.9 }, { p: 1.7, r: 1.08 }];
const VOICE = new Map();
export function assignVoices(fighters, humanId, humanPitch = 1) {
  VOICE.clear();
  let k = 1;
  for (const f of fighters) {
    if (f.id === humanId) VOICE.set(f.id, { p: humanPitch, r: 1.0, i: 0 });
    else { const pr = PROFILES[k % PROFILES.length]; VOICE.set(f.id, { p: pr.p, r: pr.r, i: k }); k++; }
  }
}
export function speak(text, fighterKey, lang, { pitchBoost = 0, rate = 1, vol = 1, force = false } = {}) {
  const s = settings();
  if (s.voice === false || !/\p{L}/u.test(String(text))) return;
  try {
    const ss = window.speechSynthesis;
    if (!ss) return;
    const prof = VOICE.get(fighterKey) ?? { p: 0.75 + (hash(fighterKey) % 8) * 0.14, r: 1, i: hash(fighterKey) };
    // synchronisation : la dernière parole prime, on coupe celle en cours (pas de file d'attente qui prend du retard)
    if (ss.speaking || ss.pending) ss.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = dictLang(lang) === 'en' ? 'en-US' : 'fr-FR';
    const list = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(dictLang(lang)));
    if (list.length) u.voice = list[prof.i % list.length];
    u.pitch = Math.max(0.1, Math.min(2, prof.p + pitchBoost));
    u.rate = Math.max(0.7, Math.min(1.6, prof.r * rate));
    u.volume = Math.max(0, Math.min(1, (s.voiceVol ?? 0.9) * vol));
    if (u.volume <= 0) return;
    u.onstart = () => music.duck(true);
    u.onend = u.onerror = () => music.duck(false);
    ss.speak(u);
  } catch { /* synthèse vocale indisponible */ }
}

function pick(lang, cat, vars) {
  const list = msgsFor(lang, cat);
  if (!list.length) return '';
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === lastIdx[cat]) i = (i + 1) % list.length;
  lastIdx[cat] = i;
  return list[i].replace(/\{n\}/g, vars?.n ?? '');
}

// f : combattant (id, name, team) ; opts.user = message choisi par le joueur ; opts.force = ignore la limitation de fréquence
export function say(f, cat, lang, { n = '', text = null, force = false, humanId = 'P' } = {}) {
  const s = settings();
  const mine = f.team === 0;
  if (!force && f.id !== humanId) {
    if (mine && s.chatTeam === false) return null;
    if (!mine && s.chatFoe === false) return null;
    const now = performance.now();
    if (now - lastSay < 3600) return null;
    lastSay = now;
  } else lastSay = performance.now();
  const msg = text ?? pick(lang, cat, { n });
  if (!msg) return null;
  sink.bubble(f.id, msg, f.team);
  sink.feed(f, msg);
  speak(msg, f.id, lang, { force });
  return msg;
}

// Cri de douleur : bref, plus aigu et plus fort si les dégâts sont importants
export function cry(f, dPV, lang) {
  const s = settings();
  if (s.voice === false) return;
  const L = dictLang(lang);
  const big = dPV >= 25;
  const list = big ? BIG_CRIES[L] : CRIES[L];
  const t = list[Math.floor(Math.random() * list.length)];
  speak(t, f.id, lang, { pitchBoost: Math.min(0.5, dPV / 80), rate: big ? 0.9 : 1.15, vol: Math.min(1, 0.55 + dPV / 40), force: true });
}
export function stopVoice() { try { window.speechSynthesis?.cancel(); music.duck(false); } catch { /* ignoré */ } }
