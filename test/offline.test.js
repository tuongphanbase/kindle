/* Offline play test: run with `node --test test/offline.test.js` from the repo root (no packages needed).
   Checks that:
   - offline.appcache, sw.js and the pages match what tools/build-offline.js writes (so nothing is stale);
   - every file a page loads is in the list of files to save, and every listed file exists;
   - every local script and style sheet is loaded with the ?v= number of its current contents;
   - offline.js stays plain ES5 for the older Kindle browser;
   - sw.js, run against a stand-in for the browser's cache, saves every file on install, serves pages with
     no connection (query strings ignored), sends unknown pages to the home page and drops old versions;
   - offline.js reports "ready" on the home page for both the service worker and the application cache,
     and swaps in a new application cache without reloading a game page. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const build = require('../tools/build-offline.js');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)).sort();

function manifestFiles() {
  const lines = read('offline.appcache').split('\n');
  assert.strictEqual(lines[0], 'CACHE MANIFEST');
  const out = [];
  let section = 'CACHE';
  for (const raw of lines.slice(1)) {
    const l = raw.trim();
    if (!l || l[0] === '#') continue;
    if (/^[A-Z]+:$/.test(l)) { section = l.slice(0, -1); continue; }
    if (section === 'CACHE') out.push(l);
  }
  return out;
}

test('offline files are up to date (run node tools/build-offline.js if this fails)', () => {
  const r = build.expected(ROOT);
  assert.deepStrictEqual(Object.keys(r.outputs), []);
});

test('every page uses the manifest and offline.js', () => {
  assert.ok(pages.length >= 70, 'pages found');
  for (const p of pages) {
    const h = read(p);
    assert.match(h, /<html[^>]*\smanifest="offline\.appcache"/, p + ' has the manifest');
    assert.match(h, build.SCRIPT_TAG_RE, p + ' loads offline.js');
  }
  assert.match(read('index.html'), /id="offline"/, 'home page has the status line');
});

test('the saved list covers every file the pages load, and nothing missing', () => {
  const list = manifestFiles();
  assert.strictEqual(list[0], './');
  for (const f of list.slice(1)) {
    const [name, query] = f.split('?');
    assert.ok(fs.existsSync(path.join(ROOT, name)), name + ' exists');
    if (/\.(js|css)$/.test(name)) assert.strictEqual(query, 'v=' + build.assetVersion(read(name)), f + ' has the number of its contents');
    else assert.strictEqual(query, undefined, f + ' has no ?v=');
  }
  const set = new Set(list);
  for (const p of pages) {
    assert.ok(set.has(p), p + ' listed');
    const re = /(?:src|href)="([^"#:]+)"/g;
    let m;
    while ((m = re.exec(read(p)))) {
      const name = m[1].split('?')[0];
      // A script or style sheet must be asked for under its listed ?v= address; a link to a page may carry options.
      if (/\.(js|css)$/.test(name)) assert.ok(set.has(m[1]), p + ' loads ' + m[1] + ', which is listed');
      else assert.ok(set.has(name), p + ' links to ' + name + ', which is listed');
    }
  }
  assert.ok(!set.has('sw.js') && !set.has('offline.appcache'), 'the worker and manifest are not saved inside themselves');
  const swFiles = vm.runInNewContext(read('sw.js').match(/var FILES = (\[[^\]]*\]);/)[1]);
  assert.deepStrictEqual(Array.from(swFiles), list, 'sw.js saves the same files');
});

test('offline.js is ES5', () => {
  const src = read('offline.js');
  new vm.Script(src);
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/'(?:\\.|[^'\\])*'/g, "''");
  assert.doesNotMatch(code, /=>|\blet\b|\bconst\b|`|\bclass\b/);
});

/* ---- A stand-in for the browser around sw.js ---- */
const BASE = 'https://example.org/kindle/';
function swWorld() {
  const stores = new Map();
  let online = true;
  const fetched = [];
  const handlers = {};
  function Request(url, opts) { this.url = new URL(url, BASE).href; this.method = 'GET'; this.mode = (opts && opts.mode) || 'cors'; }
  const res = url => ({ url, body: 'page ' + url });
  const fetch = req => {
    const url = typeof req === 'string' ? new URL(req, BASE).href : req.url;
    fetched.push(url);
    if (!online) return Promise.reject(new TypeError('Failed to fetch'));
    const name = new URL(url).pathname.replace('/kindle/', '');
    if (name && !fs.existsSync(path.join(ROOT, name))) return Promise.resolve({ url, status: 404 });
    return Promise.resolve(res(url));
  };
  function store() {
    const m = new Map();
    const key = (r, ignoreSearch) => {
      const u = new URL(typeof r === 'string' ? r : r.url, BASE);
      if (ignoreSearch) u.search = '';
      return u.href;
    };
    return {
      m,
      addAll: reqs => Promise.all(reqs.map(r => fetch(r).then(x => {
        if (x.status === 404) throw new Error('404 ' + r.url);
        m.set(key(r), x);
      }))),
      // Like the browser's cache: ignoreSearch drops the query from both the request and the saved addresses.
      match: (r, o) => {
        const want = key(r, o && o.ignoreSearch);
        for (const [k, v] of m) if ((o && o.ignoreSearch ? key(k, true) : k) === want) return Promise.resolve(v);
        return Promise.resolve(undefined);
      },
    };
  }
  const caches = {
    open: n => { if (!stores.has(n)) stores.set(n, store()); return Promise.resolve(stores.get(n)); },
    keys: () => Promise.resolve(Array.from(stores.keys())),
    delete: n => Promise.resolve(stores.delete(n)),
  };
  const self = {
    location: new URL(BASE + 'sw.js'),
    addEventListener: (t, f) => { handlers[t] = f; },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  vm.runInNewContext(read('sw.js'), { self, caches, fetch, Request, URL, Promise });
  function fire(type, extra) {
    let p = Promise.resolve(), resp;
    const ev = Object.assign({ waitUntil: x => { p = x; }, respondWith: x => { resp = x; } }, extra);
    handlers[type](ev);
    return type === 'fetch' ? resp : p;
  }
  return { stores, fetched, fire, Request, setOnline: v => { online = v; } };
}

test('sw.js saves everything, then works with no connection', async () => {
  const w = swWorld();
  const list = manifestFiles();
  w.stores.set('kindle-games-old', { m: new Map() });
  await w.fire('install');
  const names = Array.from(w.stores.keys());
  const current = names.find(n => n !== 'kindle-games-old');
  assert.strictEqual(w.stores.get(current).m.size, list.length, 'every file saved');
  await w.fire('activate');
  assert.deepStrictEqual(Array.from(w.stores.keys()), [current], 'old version dropped');

  w.setOnline(false);
  const before = w.fetched.length;
  for (const u of ['sudoku.html', 'sudoku.html?level=h', 'common.js', list.find(f => /^common\.js\?v=/.test(f)), 'style.css', '']) {
    const r = await w.fire('fetch', { request: new w.Request(BASE + u) });
    assert.ok(r && r.body, u + ' served offline');
  }
  assert.strictEqual(w.fetched.length, before, 'saved files never touch the network');

  const nav = await w.fire('fetch', { request: new w.Request(BASE + 'not-a-game.html', { mode: 'navigate' }) });
  assert.strictEqual(nav.url, BASE + 'index.html', 'unknown page goes home');
  await assert.rejects(w.fire('fetch', { request: new w.Request(BASE + 'missing.png') }));
  assert.strictEqual(w.fire('fetch', { request: new w.Request('https://other.example/x.js') }), undefined, 'other sites left alone');
});

test('sw.js fetches a script whose ?v= number is newer than the saved copy, and falls back to it offline', async () => {
  const w = swWorld();
  await w.fire('install');
  await w.fire('activate');
  const newer = BASE + 'sachdoc.js?v=00000000';
  const before = w.fetched.length;
  const r = await w.fire('fetch', { request: new w.Request(newer) });
  assert.ok(r && r.body, 'served');
  assert.strictEqual(w.fetched[w.fetched.length - 1], newer, 'fetched from the network');
  assert.strictEqual(w.fetched.length, before + 1);
  w.setOnline(false);
  const off = await w.fire('fetch', { request: new w.Request(newer) });
  assert.ok(off && off.body, 'the saved copy is used with no connection');
});

/* ---- A stand-in page around offline.js ---- */
function page(opts) {
  const box = opts.home ? { kids: [], innerHTML: '', appendChild(n) { this.kids.push(n); } } : null;
  const doc = {
    getElementById: id => (id === 'offline' ? box : null),
    createTextNode: t => ({ t }),
  };
  const win = { location: { protocol: opts.protocol || 'https:', hostname: 'example.org', reloaded: 0, reload() { this.reloaded++; } } };
  const nav = {};
  const ctx = { document: doc, window: win, navigator: nav };
  if (opts.appCache) win.applicationCache = opts.appCache;
  if (opts.sw) { nav.serviceWorker = opts.sw; win.Promise = Promise; }
  vm.runInNewContext(read('offline.js'), ctx);
  return { text: () => (box && box.kids.length ? box.kids[box.kids.length - 1].t : ''), win };
}
function fakeAppCache(status) {
  const h = {};
  return { status, swapped: 0, h, addEventListener(t, f) { h[t] = f; }, swapCache() { this.swapped++; } };
}

test('offline.js with the application cache (older Kindle browser)', () => {
  const ac = fakeAppCache(0);
  const home = page({ home: true, appCache: ac });
  ac.h.checking(); ac.h.downloading();
  ac.h.progress({ lengthComputable: true, loaded: 3, total: 81 });
  assert.match(home.text(), /3 of 81/);
  ac.h.cached();
  assert.match(home.text(), /ready/);
  ac.status = 1; ac.h.error();
  assert.match(home.text(), /ready/, 'an offline update check keeps the saved games');
  ac.h.updateready();
  assert.strictEqual(ac.swapped, 1);
  assert.strictEqual(home.win.location.reloaded, 1, 'home reloads to show new games');

  const ac2 = fakeAppCache(4);
  const game = page({ home: false, appCache: ac2 });
  assert.strictEqual(ac2.swapped, 1);
  assert.strictEqual(game.win.location.reloaded, 0, 'a game page never reloads');

  assert.match(page({ home: true, appCache: fakeAppCache(1) }).text(), /ready/, 'already saved before the script ran');
});

test('offline.js with a service worker (newer browsers)', async () => {
  let worker;
  const sw = {
    register: f => {
      assert.strictEqual(f, 'sw.js');
      const h = {};
      worker = { state: 'installing', addEventListener: (t, fn) => { h[t] = fn; }, set(s) { this.state = s; h.statechange(); } };
      return Promise.resolve({ installing: worker, addEventListener() {} });
    },
  };
  const ac = fakeAppCache(0);
  const home = page({ home: true, sw, appCache: ac });
  assert.match(home.text(), /saving/);
  await new Promise(r => setImmediate(r));
  worker.set('activated');
  assert.match(home.text(), /ready/);
  assert.deepStrictEqual(Object.keys(ac.h), [], 'application cache left alone when a worker runs');
  assert.match(page({ home: true, sw, protocol: 'http:' }).text(), /cannot/, 'no worker on plain http');
});
