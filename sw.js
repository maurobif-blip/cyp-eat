/* CYP EAT: keeps the app on the phone so it opens without internet. VERSION changes at every update. */
var VERSION = 'cyp-eat-beta-1.53-2cb9dea3';
var FILES = ['./', 'index.html', 'core.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-48.png', 'tokens.css', 'ds/bundle.css', 'fonts/Ubuntu-Medium.woff2', 'fonts/Ubuntu-Bold.woff2', 'fonts/OpenSans-Regular.woff2', 'fonts/OpenSans-Bold.woff2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
/* beta 1.31 (Mauro, 1/12: Seferino's phone without internet stayed on the logo): with the data on but no bundle, or a wifi without internet, a
   request to GitHub can hang for minutes, and the page waits for it. The newer file is asked for WAIT ms; after that the file kept on the phone
   opens, and the newer one, when it comes, is kept for the next opening. Without a file kept, the request is awaited */
var WAIT = 3000;
/* beta 1.37: after one request waited in vain, the next ones for 30 s take the kept file at once (the page and core.js waited 3 s each) */
var slowUntil = 0;
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; /* the database is never kept here */
  var net = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) { if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); } return res; });
  function kept() { return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || (req.mode === 'navigate' ? caches.match('index.html') : null); }); }
  try { e.waitUntil(net.then(function () {}, function () {})); } catch (x) {}
  e.respondWith(new Promise(function (ok, no) {
    var done = false;
    function give(r) { if (!done && r) { done = true; ok(r); } return !!r; }
    var timer = setTimeout(function () { slowUntil = Date.now() + 30000; kept().then(give); }, Date.now() < slowUntil ? 0 : WAIT);
    net.then(function (res) {
      clearTimeout(timer);
      /* GitHub answered with an error: the file kept, when there is one */
      if (res && res.ok) { slowUntil = 0; return give(res); }
      kept().then(function (hit) { give(hit || res); });
    }, function () {
      clearTimeout(timer);
      kept().then(function (hit) { if (!give(hit) && !done) { done = true; no(new TypeError('offline')); } });
    });
  }));
});
