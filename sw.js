// Keeps the game playable offline. Raise the number with every change, or phones keep the old version.
const CACHE = 'fizzy-dragon-1';
const FILES = ['./', 'main.js', 'board.js', 'fizzy.js', 'logic.js', 'manifest.webmanifest', 'icon.png',
  'pour1.wav', 'pour2.wav', 'pour3.wav', 'pour4.wav', 'cork.wav', 'win.wav'];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// Other sites under the same address have caches too: only touch this game's.
addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k.startsWith('fizzy-dragon-') && k !== CACHE).map(k => caches.delete(k))))));
addEventListener('fetch', e => {
  if (e.request.method === 'GET') e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit ?? fetch(e.request)));
});
