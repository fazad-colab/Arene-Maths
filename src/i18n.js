// Langues : français (source), anglais, shikomori (modèle à compléter ; repli sur le français).
import fr from './lang/fr.js';
import en from './lang/en.js';
import shi from './lang/shi.js';
import { CARDS } from './engine/game.js';
import { settings } from './store.js';

const DICTS = { fr, en, shi };
let lang = 'fr';
export const LANGS = [['fr', 'Français'], ['en', 'English'], ['shi', 'Shikomori (brouillon)']];

export function setLang(l) {
  lang = DICTS[l] ? l : 'fr';
  try { document.documentElement.lang = lang === 'shi' ? 'fr' : lang; } catch { /* hors navigateur */ }
}
export const getLang = () => lang;
export function initLang() { setLang(settings().lang); }

export function t(key, vars) {
  let s = DICTS[lang][key];
  if (s === undefined || s === '') s = DICTS.fr[key];
  if (s === undefined) s = key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return s;
}
// Objet bilingue { fr, en } (puzzles, énoncés) ; le shikomori retombe sur le français
export const L = (o) => (o && (o[lang] ?? o.fr)) ?? '';

const pick = (key, fallback) => { const v = DICTS[lang][key]; return v !== undefined && v !== '' ? v : fallback; };
export const cardName = (id) => pick(`c.${id}.n`, CARDS[id].name);
export const cardLaw = (id) => pick(`c.${id}.l`, CARDS[id].law);

export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
}

// Modèle de traduction : toutes les clés avec le texte français, à compléter par un locuteur
export function translationTemplate() {
  const out = {};
  for (const [k, v] of Object.entries(DICTS.fr)) out[k] = v;
  for (const id of Object.keys(CARDS)) { out[`c.${id}.n`] = CARDS[id].name; out[`c.${id}.l`] = CARDS[id].law; }
  return JSON.stringify(out, null, 1);
}
