/* Service worker: keeps every game on the device so the site works with no connection.
   The block between the OFFLINE markers is written by `node tools/build-offline.js`; do not edit it by hand.
   Pages come from the saved copy first (fast on e-ink, works offline); a new VERSION makes the
   browser fetch everything again and drop the old copy. */
/*OFFLINE-START*/
var VERSION = 'bff38affb931';
var FILES = [ "./", "2048.html", "akari.html", "amlich.js?v=6f29ce79", "aquarium.html", "bacay.html", "bangtin.html", "bangtin.js?v=2ae79cfe", "baucua.html", "cangua.html", "caro.html", "caudongay.html", "chess.html", "codam.html", "coganh.html", "cohum.html", "coixay.html", "common.js?v=8bf13cb5", "connect4.html", "coup.html", "covay.html", "daily.js?v=8d83d7f7", "dayhop.html", "doanchu.html", "doanma.html", "dotpha.html", "fillomino.html", "freecell.html", "futoshiki.html", "haichien.html", "hanhtrinh.html", "hasami.html", "hex.html", "heyawake.html", "hitori.html", "hoadungdao.html", "index.html", "kakuro.html", "kenken.html", "khoanhso.html", "killer.html", "kimtuthap.html", "kurodoko.html", "lathinh.html", "lits.html", "loto.html", "masyu.html", "maubinh.html", "mecung.html", "minesweeper.html", "mosaic.html", "nhayco.html", "noidao.html", "noihinh.html", "noio.html", "nonogram.html", "norinori.html", "numberlink.html", "nurikabe.html", "oanquan.html", "offline.js?v=d6fb31f6", "puzzle.js?v=b041d02e", "reversi.html", "ripple.html", "sach-coan.html", "sach-coan.js?v=256c8c21", "sach-cpn.html", "sach-cpn.js?v=14a217ff", "sach-dvsk.html", "sach-dvsk.js?v=236ed785", "sach-lvt.html", "sach-lvt.js?v=741b01cf", "sach.css?v=7d01c6e6", "sach.html", "sachdoc.js?v=1ac2ce6d", "shikaku.html", "skyscrapers.html", "solitaire.html", "starbattle.html", "style.css?v=74b3b057", "sudoku.html", "suguru.html", "takuzu.html", "tamcuc.html", "tatden.html", "tents.html", "thaphanoi.html", "tienlen.html", "timchu.html", "tinh24.html", "tinhnham.html", "uttt.html", "xepso.html", "xiangqi.html", "xidach.html", "xocdia.html", "xucxac.html" ];
/*OFFLINE-END*/
var CACHE = 'kindle-games-' + VERSION;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // cache: 'reload' skips the HTTP cache, so the saved copy matches VERSION.
      return cache.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('kindle-games-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      // A script or style sheet asked for under a ?v= number the saved copy does not have is a newer
      // version than the one saved: fetch it, and use the older saved copy only with no connection.
      // (Otherwise a page updated before the new service worker took over would run an old script.)
      var versioned = /[?&]v=[0-9a-f]+/.test(req.url);
      function saved() {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          // Offline and not saved: send page requests to the home page.
          if (req.mode === 'navigate') return cache.match('index.html');
          throw new Error('offline');
        });
      }
      return cache.match(req).then(function (exact) {
        if (exact) return exact;
        if (versioned) return fetch(req).catch(saved);
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || fetch(req).catch(saved);
        });
      });
    })
  );
});
