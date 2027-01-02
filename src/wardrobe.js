// Armoire : 7 catégories, plusieurs objets par catégorie, un objet équipé par catégorie (tous cumulables).
// Données pures (testables sans navigateur) ; le dessin est dans rig.js.
export const SLOTS = ['head', 'face', 'top', 'bottom', 'socks', 'shoes', 'cape'];
export const SLOT_ICON = { head: '🎩', face: '🕶', top: '👕', bottom: '👖', socks: '🧦', shoes: '👟', cape: '🦸' };

const I = (slot, id, fr, en, shape, c, c2) => ({ slot, id, name: { fr, en }, shape, c, c2 });
export const ITEMS = [
  // tête
  I('head', 'hat', 'Chapeau', 'Hat', 'hat', '#1f2937'), I('head', 'crown', 'Couronne', 'Crown', 'crown', '#fbbf24'), I('head', 'halo', 'Auréole', 'Halo', 'halo', '#fde68a'),
  I('head', 'band', 'Bandeau', 'Headband', 'band', '#ef4444'), I('head', 'cap', 'Casquette', 'Cap', 'cap', '#3b82f6'), I('head', 'beanie', 'Bonnet', 'Beanie', 'beanie', '#f97316'),
  I('head', 'wizard', 'Chapeau de mage', 'Wizard hat', 'wizard', '#7c3aed', '#fbbf24'), I('head', 'helmet', 'Casque', 'Helmet', 'helmet', '#94a3b8'), I('head', 'phones', 'Casque audio', 'Headphones', 'phones', '#ec4899'),
  // visage
  I('face', 'glasses', 'Lunettes', 'Glasses', 'glasses', '#e5e7eb'), I('face', 'shades', 'Lunettes noires', 'Sunglasses', 'shades', '#0f172a'),
  I('face', 'mask', 'Masque blanc', 'White mask', 'mask', '#f8fafc', '#dc2626'), I('face', 'stache', 'Moustache', 'Moustache', 'stache', '#1f2937'),
  // haut
  I('top', 'tee_r', 'T-shirt rouge', 'Red tee', 'tee', '#ef4444'), I('top', 'tee_b', 'T-shirt bleu', 'Blue tee', 'tee', '#3b82f6'), I('top', 'tee_g', 'T-shirt vert', 'Green tee', 'tee', '#22c55e'),
  I('top', 'tee_y', 'T-shirt jaune', 'Yellow tee', 'tee', '#eab308'), I('top', 'hoodie', 'Sweat à capuche', 'Hoodie', 'hoodie', '#6b7280'), I('top', 'hoodie_v', 'Sweat violet', 'Purple hoodie', 'hoodie', '#7c3aed'),
  I('top', 'jacket', 'Veste noire', 'Black jacket', 'long', '#111827', '#fbbf24'), I('top', 'lab', 'Blouse de labo', 'Lab coat', 'coat', '#f1f5f9'), I('top', 'armor', 'Armure', 'Armor', 'armor', '#64748b', '#fbbf24'),
  I('top', 'suit', 'Costume', 'Suit', 'suit', '#9ca3af', '#f8fafc'),
  // bas
  I('bottom', 'shorts', 'Short bleu', 'Blue shorts', 'shorts', '#2563eb'), I('bottom', 'jeans', 'Jean', 'Jeans', 'pants', '#1d4ed8'), I('bottom', 'pants', 'Pantalon noir', 'Black pants', 'pants', '#1f2937'),
  I('bottom', 'jogger', 'Jogging gris', 'Grey joggers', 'pants', '#6b7280'), I('bottom', 'skirt', 'Jupe rose', 'Pink skirt', 'skirt', '#ec4899'), I('bottom', 'cargo', 'Cargo vert', 'Green cargo', 'pants', '#4d7c0f'),
  I('bottom', 'suitp', 'Pantalon costume', 'Suit trousers', 'pants', '#4b5563'),
  // chaussettes
  I('socks', 'sk_w', 'Chaussettes blanches', 'White socks', 'low', '#f8fafc'), I('socks', 'sk_r', 'Chaussettes rouges', 'Red socks', 'low', '#ef4444'), I('socks', 'sk_b', 'Chaussettes bleues', 'Blue socks', 'low', '#3b82f6'),
  I('socks', 'sk_h', 'Chaussettes hautes', 'Knee socks', 'high', '#22c55e'), I('socks', 'sk_k', 'Chaussettes noires', 'Black socks', 'high', '#111827'),
  // chaussures
  I('shoes', 'sn_w', 'Baskets blanches', 'White sneakers', 'shoe', '#f8fafc'), I('shoes', 'sn_r', 'Baskets rouges', 'Red sneakers', 'shoe', '#ef4444'), I('shoes', 'boots', 'Bottes noires', 'Black boots', 'boot', '#111827'),
  I('shoes', 'sandal', 'Sandales', 'Sandals', 'sandal', '#b45309'), I('shoes', 'gold', 'Chaussures dorées', 'Golden shoes', 'shoe', '#fbbf24'), I('shoes', 'dress', 'Chaussures de ville', 'Dress shoes', 'shoe', '#111827'),
  // cape
  I('cape', 'cape_r', 'Cape rouge', 'Red cape', 'cape', '#b91c1c'), I('cape', 'cape_b', 'Cape bleue', 'Blue cape', 'cape', '#1d4ed8'), I('cape', 'cape_k', 'Cape noire', 'Black cape', 'cape', '#111827'),
  I('cape', 'cape_g', 'Cape dorée', 'Golden cape', 'cape', '#d97706'), I('cape', 'cape_w', 'Cape du souverain', 'Sovereign cape', 'long', '#f8fafc'),
];
// Objets à mériter (v2.7) : rareté liée aux réussites du Duel éclair dans une compétence. [compétence, réussites, rareté]
// Le serveur refait le même contrôle (LOCKED dans wsgi.py) : impossible de les porter en ligne sans les avoir gagnés.
export const RARITY = { rare: 3, epic: 10, legend: 30 };
const EARN = (axis, rank, slot, id, fr, en, shape, c, c2) => ITEMS.push({ ...I(slot, id, fr, en, shape, c, c2), axis, rank, need: RARITY[rank] });
EARN('algebre', 'rare', 'face', 'alkhw', 'Lunettes d’Al-Khwarizmi', 'Al-Khwarizmi glasses', 'glasses', '#fbbf24');
EARN('algebre', 'epic', 'shoes', 'galois', 'Baskets de Galois', 'Galois sneakers', 'shoe', '#8b5cf6');
EARN('algebre', 'legend', 'top', 'noether', 'Veste de Noether', 'Noether jacket', 'long', '#4c1d95', '#fbbf24');
EARN('analyse', 'rare', 'shoes', 'cauchy', 'Chaussures de Cauchy', 'Cauchy shoes', 'shoe', '#06b6d4');
EARN('analyse', 'epic', 'cape', 'riemann', 'Cape de Riemann', 'Riemann cape', 'cape', '#0e7490');
EARN('analyse', 'legend', 'head', 'euler', 'Couronne d’Euler', 'Euler crown', 'crown', '#22d3ee');
EARN('ensembles', 'rare', 'top', 'venn', 'T-shirt de Venn', 'Venn tee', 'tee', '#14b8a6');
EARN('ensembles', 'epic', 'cape', 'cantor', 'Cape de Cantor', 'Cantor cape', 'long', '#134e4a', '#5eead4');
EARN('ensembles', 'legend', 'head', 'hilbert', 'Auréole de Hilbert', 'Hilbert halo', 'halo', '#5eead4');
EARN('suites', 'rare', 'head', 'fibo', 'Bandeau de Fibonacci', 'Fibonacci headband', 'band', '#f59e0b');
EARN('suites', 'epic', 'bottom', 'zenon', 'Pantalon de Zénon', 'Zeno trousers', 'pants', '#b45309');
EARN('suites', 'legend', 'head', 'gauss', 'Chapeau de Gauss', 'Gauss hat', 'wizard', '#b45309', '#fde68a');
// Boutique (v2.8) : jetons gagnés en jouant (missions, succès, saisons), jamais achetés. Mêmes prix que PRICES dans wsgi.py.
const SHOP = (price, slot, id, fr, en, shape, c, c2) => ITEMS.push({ ...I(slot, id, fr, en, shape, c, c2), price });
SHOP(40, 'top', 'tee_pi', 'T-shirt Pi', 'Pi tee', 'tee', '#f43f5e');
SHOP(60, 'face', 'set_glasses', 'Lunettes des ensembles', 'Set glasses', 'glasses', '#2dd4bf');
SHOP(80, 'head', 'cap_sigma', 'Casquette Sigma', 'Sigma cap', 'cap', '#f59e0b');
SHOP(100, 'shoes', 'boot_delta', 'Bottes Delta', 'Delta boots', 'boot', '#0ea5e9');
SHOP(120, 'bottom', 'gold_pants', 'Pantalon du nombre d’or', 'Golden ratio trousers', 'pants', '#ca8a04');
SHOP(200, 'cape', 'frac_cape', 'Cape fractale', 'Fractal cape', 'long', '#312e81', '#a5b4fc');
export const unlocked = (it, have = {}, owned = []) => (it.price ? owned.includes(it.id) : !it.axis || (have[it.axis] ?? 0) >= it.need);

export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemsOf = (slot) => ITEMS.filter((i) => i.slot === slot);
export const COLORS = ['#93c5fd', '#fca5a5', '#86efac', '#fde68a', '#c4b5fd', '#f9a8d4', '#fdba74', '#e2e8f0'];

// Anciens profils : un seul accessoire (acc) → tenue
const ACC2 = { hat: ['head', 'hat'], crown: ['head', 'crown'], halo: ['head', 'halo'], band: ['head', 'band'], glasses: ['face', 'glasses'], cape: ['cape', 'cape_r'] };
export function accToOutfit(acc) { const m = ACC2[acc]; return m ? { [m[0]]: m[1] } : {}; }
// Garde uniquement les objets connus, au bon endroit
export function sanitizeOutfit(o) {
  const out = {};
  if (o && typeof o === 'object') for (const s of SLOTS) { const it = ITEM[o[s]]; if (it && it.slot === s) out[s] = it.id; }
  return out;
}
export const equip = (o, slot, id) => { const n = { ...sanitizeOutfit(o) }; if (!id || id === 'none') delete n[slot]; else if (ITEM[id]?.slot === slot) n[slot] = id; return n; };

// Emotes de la roue du lobby (comme dans Free Fire) : danses du moteur + deux poses
export const EMOTES = [
  { id: 'bounce', kind: 'dance', style: 'bounce', ico: '🕺' }, { id: 'disco', kind: 'dance', style: 'disco', ico: '🪩' },
  { id: 'wave', kind: 'dance', style: 'wave', ico: '👋' }, { id: 'robot', kind: 'dance', style: 'robot', ico: '🤖' },
  { id: 'floss', kind: 'dance', style: 'floss', ico: '💃' }, { id: 'spin', kind: 'dance', style: 'spin', ico: '🌀' },
  { id: 'think', kind: 'think', ico: '🤔' }, { id: 'victory', kind: 'heal', ico: '🏆' },
];
