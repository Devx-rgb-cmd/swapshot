// Keeps a copy of the page so it works with no internet. New versions are picked up whenever there is a connection.
const KEEP = 'swapshot';
const PAGE = ['./', 'style.css', 'app.js', 'ocr.js', 'detect.js', 'standin.js', 'paint.js', 'icon.svg', 'docs/before.png', 'docs/after.png', 'vendor/grotesk.woff2', 'vendor/tesseract.esm.min.js'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(KEEP).then(c => c.addAll(PAGE))); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(KEEP), old = await c.match(e.request);
    if (old && u.pathname.includes('/vendor/')) return old; // the big engine files don't change
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { if (old) return old; throw x; }
  })());
});
