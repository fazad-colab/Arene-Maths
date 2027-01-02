// Service worker : tout le jeu fonctionne hors ligne après le premier chargement.
const CACHE = 'omnimath-arene-v2800';
const SHELL = [
  './', './index.html', './style.css', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './src/main.js', './src/ai.js', './src/store.js', './src/fx.js', './src/i18n.js', './src/util.js', './src/campaign.js', './src/arena.js', './src/hud.js', './src/rig.js', './src/music.js', './src/snap.js', './src/chat.js', './src/screens/profile.js', './src/wardrobe.js', './src/screens/social.js', './src/screens/salon.js', './src/pvp.js', './src/lobby.js', './src/friends.js',
  './src/tour.js', './src/quick/traps.js', './src/quick/duel.js', './src/quick/card.js', './src/quick/tex.js', './src/screens/quick.js', './src/screens/missions.js', './src/maths.js', './src/phrases.js', './src/steppers.js', './src/pet.js', './src/screens/season.js',
  './src/lang/fr.js', './src/lang/en.js', './src/lang/shi.js',
  './src/screens/campaign.js', './src/screens/trials.js', './src/screens/battle.js', './src/battle/engine.js', './src/classes.js', './src/sheriff.js', './src/screens/forge.js', './src/screens/book.js', './src/screens/legal.js', './src/screens/ranked.js', './src/screens/auth.js', './src/ranked.js', './src/config.js', './src/verify.js', './src/native.js', './docs/LEGAL.fr.md', './docs/LEGAL.en.md', './docs/LIVRE-ARENE.en.md', './legal.html', './docs/LIVRE-ARENE.md', './src/engine/puzzles2.js', './src/engine/trials.js', './src/screens/puzzles.js', './src/screens/counter.js', './src/screens/replay.js', './src/screens/settings.js',
  './src/engine/complex.js', './src/engine/ast.js', './src/engine/parser.js', './src/engine/intervals.js', './src/engine/domain.js',
  './src/engine/calculus.js', './src/engine/game.js', './src/engine/explain.js', './src/engine/counter.js', './src/engine/puzzles.js', './src/engine/props.js', './src/engine/limits.js',
  './vendor/katex/katex.min.css', './vendor/katex/katex.min.js',
  ...['Main-Regular', 'Main-Bold', 'Math-Italic', 'Math-BoldItalic', 'AMS-Regular', 'Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular', 'Main-Italic'].map((f) => `./vendor/katex/fonts/KaTeX_${f}.woff2`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (les mises à jour s'appliquent tout de suite, jamais de mélange ancien/nouveau), cache en secours hors ligne.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
