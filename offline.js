/* Offline play for the Kindle games. Plain ES5, loaded at the end of every page.
   Two ways to keep the games on the device, whichever the browser has:
   - a service worker (sw.js) in newer browsers, including the newer Chromium-based Kindle browser;
   - the HTML application cache (offline.appcache, named in each page's <html manifest>) in older
     WebKit browsers such as the older Kindle Experimental Browser. Browsers that dropped it ignore it.
   When a service worker is running, the browser skips the application cache.
   The home page shows the state in its #offline line; game pages show nothing. */
(function () {
  var box = document.getElementById('offline');
  var onHome = !!box;

  function show(t) {
    if (!box) return;
    box.innerHTML = '';
    box.appendChild(document.createTextNode(t));
  }

  function useServiceWorker() {
    var sw = navigator.serviceWorker;
    show('Offline: saving the games\u2026');
    sw.register('sw.js').then(function (reg) {
      function watch(w) {
        if (!w) return;
        w.addEventListener('statechange', function () {
          if (w.state === 'activated') show('Offline: ready. All games work without Wi-Fi.');
          else if (w.state === 'redundant') show('Offline: could not save the games. Reload to try again.');
        });
      }
      if (reg.active && !reg.installing && !reg.waiting) show('Offline: ready. All games work without Wi-Fi.');
      watch(reg.installing || reg.waiting);
      reg.addEventListener('updatefound', function () {
        show('Offline: saving the new version\u2026');
        watch(reg.installing);
      });
    }, function () {
      show('Offline: this browser could not save the games.');
    });
  }

  function useAppCache() {
    var ac = window.applicationCache;
    var on = function (name, fn) {
      if (ac.addEventListener) ac.addEventListener(name, fn, false);
      else ac['on' + name] = fn;
    };
    var ready = function () { show('Offline: ready. All games work without Wi-Fi.'); };
    on('checking', function () { show('Offline: checking for updates\u2026'); });
    on('downloading', function () { show('Offline: saving the games\u2026'); });
    on('progress', function (e) {
      if (e && e.lengthComputable && e.total) show('Offline: saving the games, ' + e.loaded + ' of ' + e.total + '\u2026');
    });
    on('cached', ready);
    on('noupdate', ready);
    on('updateready', function () {
      try { ac.swapCache(); } catch (e) {}
      // Only the home page reloads, to show new games; a game in progress is never interrupted.
      if (onHome) window.location.reload();
    });
    on('obsolete', function () { show('Offline: no longer available.'); });
    on('error', function () {
      if (ac.status === 1) show('Offline: ready (no connection now, using the saved games).');
      else show('Offline: could not save the games. Reload with Wi-Fi on to try again.');
    });
    // The events may have fired before this script ran.
    if (ac.status === 1) ready();
    else if (ac.status === 4) {
      try { ac.swapCache(); } catch (e2) {}
      if (onHome) window.location.reload();
    }
  }

  var secure = window.location.protocol === 'https:' || window.location.hostname === 'localhost';
  if (secure && navigator.serviceWorker && window.Promise) useServiceWorker();
  else if (window.applicationCache) useAppCache();
  else if (window.location.protocol === 'file:') show('Offline: running from saved files.');
  else show('Offline: this browser cannot save the games for offline play.');
})();
