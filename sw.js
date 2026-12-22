// Keeps the app and card reader on the phone so they work without signal.
const CACHE = 'sketchbook-v3';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'parse.js', 'store.js', 'photos.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-512.png',
  'vendor/tesseract.min.js', 'vendor/worker.min.js', 'vendor/tesseract-core-lstm.wasm.js',
  'vendor/tesseract-core-simd-lstm.wasm.js', 'vendor/eng.traineddata.gz'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('sketchbook-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
