/* Classic books test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   Checks that the book data (sach-*.js) matches the texts in sach/ with the expected number of verses,
   that the reader script stays plain ES5, and that the reader, run against a stand-in for the browser,
   turns pages, keeps the place between visits, goes to a verse and ignores a saved place that does not fit. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const build = require('../tools/build-sach.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

function bookData(file) {
  const ctx = {};
  vm.runInNewContext(read(file), ctx);
  return ctx.SACH;
}

test('book data is up to date (run node tools/build-sach.js if this fails)', () => {
  assert.deepStrictEqual(Object.keys(build.expected()), []);
});

test('each book has the expected number of verses, no empty line, ASCII-only data', () => {
  for (const b of build.BOOKS) {
    const d = bookData(b.out);
    assert.strictEqual(d.id, b.id);
    if (b.kieu === 'vanxuoi') {
      assert.ok(Array.isArray(d.doan) && d.doan.length > 1000, b.id + ' units');
      for (const u of d.doan) assert.ok(u[1].length <= build.PIECE, b.id + ' piece too long: ' + u[1].slice(0, 40));
    } else {
      assert.strictEqual(d.lines.length, b.cau, b.id + ' verse count');
      for (const l of d.lines) assert.ok(l.trim().length > 4, b.id + ' line: ' + l);
    }
    const src = read(b.out);
    for (let i = 0; i < src.length; i++) assert.ok(src.charCodeAt(i) < 128, b.out + ' non-ASCII at ' + i);
    assert.ok(fs.existsSync(path.join(root, b.page)), b.page);
    assert.match(read(b.page), new RegExp('<script src="' + b.out.replace('.', '\\.') + '(\\?v=[0-9a-f]+)?"></script>'));
  }
  const lvt = bookData('sach-lvt.js').lines;
  assert.strictEqual(lvt[0], 'Tr\u01b0\u1edbc \u0111\u00e8n xem truy\u1ec7n T\u00e2y minh,');
  assert.strictEqual(lvt[2081], 'Sanh con sau n\u1ed1i g\u00f3t l\u00e2n \u0111\u1eddi \u0111\u1eddi.');
});

test('the reader script stays plain ES5', () => {
  const js = read('sachdoc.js');
  assert.ok(!/=>|\blet\s|\bconst\s|`|classList|addEventListener/.test(js));
});

function loadKS() {
  const ctx = {};
  vm.runInNewContext(read('sachdoc.js') + '\nthis.KS = KS;', ctx);
  return ctx.KS;
}

test('helpers: saved place, verse number typed, syllable count', () => {
  const KS = loadKS();
  assert.strictEqual(KS.place({ at: 10 }, 100), 10);
  assert.strictEqual(KS.place({ at: 100 }, 100), 0);
  assert.strictEqual(KS.place({ at: -1 }, 100), 0);
  assert.strictEqual(KS.place({ at: 'x' }, 100), 0);
  assert.strictEqual(KS.place(null, 100), 0);
  assert.strictEqual(KS.lineIndex('560', 2082), 559);
  assert.strictEqual(KS.lineIndex(' 1 ', 2082), 0);
  assert.strictEqual(KS.lineIndex('2083', 2082), -1);
  assert.strictEqual(KS.lineIndex('', 2082), -1);
  assert.strictEqual(KS.words('Tr\u01b0\u1edbc \u0111\u00e8n xem truy\u1ec7n T\u00e2y minh,'), 6);
  assert.strictEqual(KS.words(''), 0);
});

/* A small stand-in for the page: elements by id, children counted for heights (one verse = 30 px). */
function open(page, store, height) {
  const els = {};
  function El(tag) { this.tagName = tag; this.kids = []; this.style = {}; this.attrs = {}; this.className = ''; }
  El.prototype = {
    appendChild(k) { this.kids.push(k); k.parentNode = this; return k; },
    removeChild(k) { this.kids.splice(this.kids.indexOf(k), 1); },
    get lastChild() { return this.kids[this.kids.length - 1]; },
    set innerHTML(v) { this.kids = []; }, get innerHTML() { return ''; },
    get offsetHeight() { return this.id === 'trang' ? this.kids.length * 30 : 50; },
    get offsetWidth() { return 600; },
    getBoundingClientRect() { return { left: 0 }; },
    setAttribute(k, v) { this.attrs[k] = v; },
    get text() { return this.kids.map((k) => (k.t !== undefined ? k.t : k.text)).join(''); }
  };
  const doc = {
    getElementById: (id) => els[id] || (els[id] = Object.assign(new El('div'), { id, value: '' })),
    createElement: (t) => new El(t),
    createTextNode: (t) => ({ t }),
    documentElement: { clientHeight: height }
  };
  const win = {
    innerHeight: height,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }
  };
  const ctx = { window: win, document: doc };
  win.document = doc;
  vm.createContext(ctx);
  const html = read(page);
  for (const m of html.matchAll(/<script src="([^"?]+)(?:\?v=[0-9a-f]+)?"><\/script>/g)) {
    if (m[1] === 'offline.js') continue;
    vm.runInContext(read(m[1]).replace(/^var SACH =/m, 'window.SACH ='), ctx, { filename: m[1] });
  }
  return { els, store, pos: () => els.vitri.text, ctx };
}

test('the reader turns pages and keeps the place between visits', () => {
  const store = {};
  const a = open('sach-lvt.html', store, 600);
  assert.match(a.pos(), /^C\u00e2u 1\u2013\d+ \/ 2082$/);
  const per = Number(/\u2013(\d+)/.exec(a.pos())[1]);
  assert.ok(per >= 6 && per < 30, 'verses per page: ' + per);
  assert.strictEqual(a.els.truoc.disabled, true, 'no previous page at the start');
  a.els.sau.onclick();
  assert.strictEqual(a.pos(), 'C\u00e2u ' + (per + 1) + '\u2013' + 2 * per + ' / 2082');
  assert.deepStrictEqual(JSON.parse(store['kg-sach-lvt']), { at: per });
  const b = open('sach-lvt.html', store, 600);
  assert.strictEqual(b.pos(), 'C\u00e2u ' + (per + 1) + '\u2013' + 2 * per + ' / 2082', 'opens where it was left');
  b.els.truoc.onclick();
  assert.match(b.pos(), /^C\u00e2u 1\u2013/);
});

test('the reader goes to a verse, stops at the last page and resets a bad saved place', () => {
  const store = { 'kg-sach-coan': JSON.stringify({ at: 9999 }) };
  const a = open('sach-coan.html', store, 600);
  assert.match(a.pos(), /^C\u00e2u 1\u2013/, 'bad place ignored');
  a.els['so-cau'].value = '350';
  a.els.den.onsubmit();
  assert.match(a.pos(), /^C\u00e2u 350\u2013356 \/ 356$/);
  assert.strictEqual(a.els.sau.disabled, true, 'last page');
  a.els.sau.onclick();
  assert.match(a.pos(), /^C\u00e2u 350\u2013356/);
  a.els['dau-sach'].onclick();
  assert.match(a.pos(), /^C\u00e2u 1\u2013/);
});

test('the text size buttons change and keep the size', () => {
  const store = {};
  const a = open('sach-cpn.html', store, 600);
  a.els.to.onclick();
  assert.strictEqual(store['kg-sach-co'], '24');
  assert.strictEqual(a.els.trang.style.fontSize, '24px');
  const b = open('sach-cpn.html', store, 600);
  assert.strictEqual(b.els.trang.style.fontSize, '24px');
});

test('the library page links every book and names the sources', () => {
  const lib = read('sach.html');
  for (const b of build.BOOKS) assert.ok(lib.indexOf('href="' + b.page + '"') >= 0, b.page);
  assert.ok(lib.indexOf('https://tuongphanbase.github.io/truyenkieu/') >= 0, 'Truy\u1ec7n Ki\u1ec1u link');
  assert.ok(/Wikisource/.test(lib), 'source named');
});

/* Dai Viet su ky (prose): the whole of Ban ky volumes 1-3 from the source repo, cut into pieces. */
test('Dai Viet su ky: all years 968-1138 the source has (not 1065, 1133), every voice, the note that nobody has checked it', () => {
  const d = bookData('sach-dvsk.js');
  assert.strictEqual(d.kieu, 'vanxuoi');
  const starts = (k) => d.doan.filter((u) => u[0] === k && !u[2]).length;
  assert.strictEqual(starts('C'), 882, 'chronicle paragraphs');
  assert.strictEqual(starts('H'), 17, 'Le Van Huu');
  assert.strictEqual(starts('L'), 46, 'Ngo Si Lien');
  assert.strictEqual(starts('T'), 14, 'reign summaries');
  assert.strictEqual(starts('D'), 10, 'reigns');
  const years = new Set(d.doan.filter((u) => u[0] === 'N').map((u) => u[3]));
  for (let y = 968; y <= 1138; y++) if (y !== 1065 && y !== 1133) assert.ok(years.has(y), 'year ' + y);
  assert.ok(!years.has(1065) && !years.has(1133), 'the source records nothing for 1065 and 1133');
  const intro = d.doan.filter((u) => u[0] === 'G').map((u) => u[1]).join(' ');
  assert.match(intro, /Claude Duet d\u1ecbch/);
  assert.match(intro, /ch\u01b0a c\u00f3 ng\u01b0\u1eddi chuy\u00ean m\u00f4n so\u00e1t/);
  assert.ok(!/[\u3014\u3015]/.test(JSON.stringify(d.doan)), 'no CJK brackets (missing from Kindle fonts)');
  const lib = read('sach.html');
  assert.match(lib, /ch\u01b0a c\u00f3 ng\u01b0\u1eddi chuy\u00ean m\u00f4n so\u00e1t/);
  assert.ok(lib.indexOf('https://github.com/tuongphanbase/dai-viet-su-ky-toan-thu') >= 0, 'source repo linked');
});

test('prose pieces: long paragraphs cut at sentence ends, nothing lost', () => {
  const s = 'M\u1ed9t c\u00e2u ng\u1eafn. '.repeat(60).trim();
  const p = build.pieces(s);
  assert.ok(p.length > 1);
  for (const x of p) { assert.ok(x.length <= build.PIECE); assert.match(x, /\.$/); }
  assert.strictEqual(p.join(' '), s);
  const long = ('ch\u1eef, ').repeat(120).trim();
  assert.strictEqual(build.pieces(long).join(' '), long);
  for (const x of build.pieces(long)) assert.ok(x.length <= build.PIECE);
});

test('prose reader: pages by year, keeps the year, goes to a year, voices labelled', () => {
  const store = {};
  const a = open('sach-dvsk.html', store, 600);
  assert.match(a.pos(), /^\u0110inh Ti\u00ean Ho\u00e0ng \u00b7 \d+%$|^\u0110\u1ea1i Vi\u1ec7t/);
  assert.strictEqual(a.els.truoc.disabled, true);
  a.els['so-cau'].value = '1010';
  a.els.den.onsubmit();
  assert.match(a.pos(), /^N\u0103m 1010 \u00b7 \d+%$/);
  const saved = JSON.parse(store['kg-sach-dvsk']);
  assert.strictEqual(saved.nam, 1010);
  assert.strictEqual(typeof saved.n, 'number');
  const top = a.els.trang.kids[0];
  assert.strictEqual(top.className, 'nam');
  assert.strictEqual(top.kids[0].kids[0].t, '1010');
  a.els['so-cau'].value = '1133';
  a.els.den.onsubmit();
  assert.match(a.pos(), /^N\u0103m 1134 /, 'a missing year goes to the next one');
  a.els['so-cau'].value = '1500';
  a.els.den.onsubmit();
  assert.match(a.pos(), /^N\u0103m 1134 /, 'a year past the end is ignored');
  // Opens again in the saved year; a rebuilt book (other size) still opens at the saved year.
  const b = open('sach-dvsk.html', store, 600);
  assert.match(b.pos(), /^N\u0103m 1134 /);
  const moved = { 'kg-sach-dvsk': JSON.stringify({ at: 5, n: 3, nam: 1072 }) };
  const c = open('sach-dvsk.html', moved, 600);
  assert.match(c.pos(), /^N\u0103m 1072 /);
  // Every page: no heading at the foot, and a comment that goes on from the page before is named.
  const d = open('sach-dvsk.html', {}, 600);
  const head = new Set(['quyen', 'doi', 'nam']);
  let pages = 0, named = 0;
  while (!d.els.sau.disabled && pages < 2000) {
    const kids = d.els.trang.kids;
    if (kids.length > 1) assert.ok(!head.has(kids[kids.length - 1].className), 'heading at the foot of page ' + pages);
    if (/\bban\b/.test(kids[0].className)) { assert.strictEqual(kids[0].kids[0].className, 'ai'); named++; }
    d.els.sau.onclick();
    pages++;
  }
  assert.ok(pages > 100 && pages < 2000, 'pages: ' + pages);
  assert.ok(named > 0);
  assert.match(d.pos(), /100%$/);
});

test('the library page shows the year being read in the prose book', () => {
  const lib = read('sach.html');
  const js = /<script>([\s\S]*?)<\/script>/.exec(lib)[1];
  const span = () => ({ kids: [], appendChild(k) { this.kids.push(k); } });
  const spans = [span(), span(), span()];
  const link = { getAttribute: (k) => ({ 'data-id': 'dvsk', 'data-kieu': 'nam' })[k] || null, getElementsByTagName: () => spans };
  const ctx = {
    document: { getElementsByTagName: () => [link], createTextNode: (t) => ({ t }) },
    window: { localStorage: { getItem: () => JSON.stringify({ at: 40, n: 1715, nam: 1009 }) } }
  };
  vm.runInNewContext(js, ctx);
  assert.strictEqual(spans[2].kids[0].t, '\u0110ang \u0111\u1ecdc: n\u0103m 1009');
});
