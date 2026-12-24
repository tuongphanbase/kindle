/* Daily puzzle test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   Checks the calendar arithmetic (day changes at midnight in Vietnam), the rotation, the streak, that every
   puzzle page in KD.GAMES is wired up, and, by running each page against a stand-in for the browser, that
   a day gives the same puzzle every time, that free play is untouched, and that solving is recorded. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

/* A small stand-in for the browser: elements by id, saved data, timers run at once, a fixed clock. */
function open(page, opts) {
  opts = opts || {};
  const els = {}, store = opts.store || {}, now = opts.now, timers = [];
  function El(tag) {
    this.tag = tag; this.kids = []; this.attrs = {}; this.style = {}; this.className = ''; this.html = '';
    this.parentNode = null; this.nextSibling = null;
  }
  El.prototype = {
    set innerHTML(v) { this.html = v; this.kids = []; }, get innerHTML() { return this.html; },
    get text() { return this.kids.map((k) => (k.t !== undefined ? k.t : k.text)).join('') || this.html; },
    appendChild(k) { k.parentNode = this; this.kids.push(k); }, insertBefore(k) { this.appendChild(k); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, setAttribute(k, v) { this.attrs[k] = v; },
    getElementsByTagName() { return []; }, set id(v) { els[v] = this; }
  };
  const body = new El('body'), home = new El('a');
  home.attrs.href = 'index.html';
  const html = read(page), ids = new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]));
  const doc = {
    getElementById(id) {
      if (!els[id]) { if (!ids.has(id)) return null; els[id] = new El('div'); els[id].parentNode = body; }
      return els[id];
    },
    getElementsByTagName: (t) => (t === 'a' ? [home] : []),
    createElement: (t) => new El(t), createTextNode: (t) => ({ t })
  };
  function Clock(a, b, c) { return a === undefined ? new Date(now) : new Date(...arguments); }
  Clock.UTC = Date.UTC;
  const win = {
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }, key: (i) => Object.keys(store)[i], get length() { return Object.keys(store).length; }
    },
    location: { hash: opts.hash || '', pathname: '/kindle/' + page, reload() {} }, innerWidth: 600, innerHeight: 800, confirm: () => true
  };
  const ctx = { window: win, document: doc, Date: Clock, setInterval() {}, clearTimeout() {}, setTimeout(f) { timers.push(f); } };
  vm.createContext(ctx);
  for (const m of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) {
    const file = m[1] && m[1].split('?')[0];
    if (file !== 'offline.js') vm.runInContext(file ? read(file) : m[2], ctx, { filename: file || page });
  }
  while (timers.length) timers.shift()();
  return { ctx, els, store, home, KD: ctx.KD };
}
const at = (s) => Date.parse(s);
const NOON = 'T05:00:00Z'; // noon in Vietnam
const KD = open('caudongay.html', { now: at('2026-12-23' + NOON) }).KD;

test('the day changes at midnight in Vietnam, whatever the device time zone', () => {
  const day = (s) => { const k = open('caudongay.html', { now: at(s) }).KD; return k.iso(k.today()); };
  assert.strictEqual(day('2026-12-23T16:59:59Z'), '2026-12-23');
  assert.strictEqual(day('2026-12-23T17:00:00Z'), '2026-12-24');
  assert.strictEqual(day('2026-12-31T17:00:00Z'), '2027-01-01');
  assert.strictEqual(KD.parse('2026-02-30'), null);
  assert.strictEqual(KD.iso(KD.parse('2028-02-29') + 1), '2028-03-01');
});

test('every game takes its turn at every level', () => {
  const n = KD.GAMES.length;
  assert.notStrictEqual(n % 7, 0, 'a multiple of 7 would tie each game to one weekday');
  assert.strictEqual(new Set(Array.from(KD.GAMES, (g) => g[0])).size, n);
  const seen = new Set();
  for (let d = KD.first(); d < KD.first() + n * 7; d++) seen.add(KD.puzzle(d).name + KD.puzzle(d).hard);
  assert.strictEqual(seen.size, n * 3);
  assert.strictEqual(KD.puzzle(KD.parse('2026-12-21')).hard, 'Dễ'); // a Monday
  assert.strictEqual(KD.puzzle(KD.parse('2026-12-27')).hard, 'Khó'); // a Sunday
});

test('the streak counts days solved in time, and survives until the end of today', () => {
  const t = KD.parse('2027-01-02'), s = (o) => { const r = KD.stats(o, t); return [r.now, r.best, r.total]; };
  assert.deepStrictEqual(s({}), [0, 0, 0]);
  assert.deepStrictEqual(s({ '2026-12-31': 1, '2027-01-01': 1 }), [2, 2, 2]);
  assert.deepStrictEqual(s({ '2026-12-31': 1, '2027-01-01': 1, '2027-01-02': 1 }), [3, 3, 3]);
  assert.deepStrictEqual(s({ '2026-12-30': 1, '2026-12-31': 2, '2027-01-01': 1 }), [1, 1, 3]); // 31/12 was caught up later
  assert.deepStrictEqual(s({ '2026-12-20': 1, '2026-12-21': 1, '2026-12-22': 1, '2026-12-31': 1 }), [0, 3, 4]);
});

test('the daily page shows today, the streak and the calendar', () => {
  const store = { 'kg-ngay': JSON.stringify({ done: { '2026-12-21': 1, '2026-12-22': 1, '2026-12-05': 2 } }), 'kg-ngay-2026-10-01': '{}', 'kg-sudoku': '{}' };
  const p = open('caudongay.html', { now: at('2026-12-23' + NOON), store });
  assert.strictEqual(p.els.ngay.text, 'Thứ Tư, 23/12/2026');
  assert.strictEqual(p.els.chuoi.text, '2');
  assert.strictEqual(p.els.tong.text, '3');
  assert.strictEqual(p.els.choi.attrs.href, KD.puzzle(KD.parse('2026-12-23')).href);
  const cal = p.els.lich.html;
  assert.strictEqual((cal.match(/<a /g) || []).length, 23, 'days up to today can be opened, later ones cannot');
  assert.strictEqual((cal.match(/class="d ok"/g) || []).length, 2);
  assert.strictEqual((cal.match(/class="d late"/g) || []).length, 1);
  assert.ok(!('kg-ngay-2026-10-01' in store), 'old boards are cleared');
  assert.ok('kg-sudoku' in store, 'other games are left alone');
});

test('daily.js is ES5 and the pages are e-ink friendly', () => {
  const code = read('daily.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'/g, "''");
  assert.doesNotMatch(code, /=>|\blet\b|\bconst\b|`|\bclass\b|classList|Math\.imul/);
  assert.doesNotMatch(read('caudongay.html'), /animation\s*:|transition\s*:|@keyframes|display:\s*(flex|grid)/);
});

for (const g of KD.GAMES) {
  test(g[1] + ': same puzzle for the same day, kept apart from free play, solving recorded', () => {
    const file = g[0] + '.html', src = read(file);
    assert.match(src, /<script src="common\.js\?v=[0-9a-f]+"><\/script>\n<script src="daily\.js\?v=[0-9a-f]+"><\/script>/);
    let day = KD.first();
    while (KD.puzzle(day).file !== g[0]) day++;
    const iso = KD.iso(day), key = 'kg-ngay-' + iso, o = () => ({ hash: '#ngay-' + iso, now: at(iso + NOON) });
    const a = open(file, o()), b = open(file, o());
    assert.ok(a.store[key], 'puzzle saved under its date');
    assert.strictEqual(a.store[key], b.store[key]);
    assert.deepStrictEqual(Object.keys(a.store), [key], 'nothing else is written');
    assert.strictEqual(a.els.newBtn.style.display, 'none');
    assert.strictEqual(a.home.attrs.href, 'caudongay.html');
    const state = JSON.parse(a.store[key]);
    assert.strictEqual(String(state.level || state.size), KD.puzzle(day).level);

    // The page tells daily.js when the puzzle is solved: in time, then a day late.
    assert.match(/PZ\.game\(/.test(src) ? read('puzzle.js') : src, /if \([a-z.]+\) KG\.solved\(\);/);
    a.ctx.KG.solved();
    assert.strictEqual(JSON.parse(a.store['kg-ngay']).done[iso], 1);
    const late = open(file, { hash: '#ngay-' + iso, now: at(iso + NOON) + 86400000 });
    late.ctx.KG.solved();
    assert.strictEqual(JSON.parse(late.store['kg-ngay']).done[iso], 2);

    // Without the date, or on a day that has not come, the page is the ordinary game.
    const free = open(file, { now: at(iso + NOON) }), early = open(file, { hash: '#ngay-' + iso, now: at(iso + NOON) - 86400000 });
    for (const p of [free, early]) {
      assert.deepStrictEqual(Object.keys(p.store).filter((k) => k.indexOf('kg-ngay') === 0), []);
      assert.strictEqual(p.home.attrs.href, 'index.html');
    }
  });
}

test('a solved board that is opened calls KG.solved by itself', () => {
  for (const [file, flag] of [['akari', 'done'], ['masyu', 'won'], ['starbattle', 'done']]) {
    let day = KD.first();
    while (KD.puzzle(day).file !== file) day++;
    const iso = KD.iso(day), key = 'kg-ngay-' + iso, o = { hash: '#ngay-' + iso, now: at(iso + NOON) };
    const s = JSON.parse(open(file + '.html', o).store[key]);
    s.g[flag] = true;
    const p = open(file + '.html', { hash: o.hash, now: o.now, store: { [key]: JSON.stringify(s) } });
    assert.strictEqual(JSON.parse(p.store['kg-ngay']).done[iso], 1, file);
    assert.match(p.els['ngay-xong'].text, /Chuỗi: 1 ngày/);
  }
});
