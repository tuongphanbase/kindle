/* Home page test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   Checks that index.html links every game page in the repo exactly once, that the contents list
   matches the sections, that the page stays e-ink friendly, and that the find box ignores accents. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// Pages in the "every day" block at the top: not games, so not counted with them.
const everyDay = ['caudongay.html', 'bangtin.html'];
// The classic books (sach.html and one sach-<id>.html per book): reached from the books block, not games.
const isBook = (f) => /^sach(-[a-z0-9]+)?\.html$/.test(f);
const games = fs.readdirSync(root).filter((f) => /\.html$/.test(f) && f !== 'index.html' && everyDay.indexOf(f) < 0 && !isBook(f)).sort();

function cardLinks(html) {
  const out = [];
  const re = /<a class="card" href="([^"]+)"[^>]*>/g;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

function sections() {
  const out = [];
  const re = /<div class="sec" id="(?!ngay"|sach")([a-z0-9]+)">([\s\S]*?)<a class="up"/g;
  let m;
  while ((m = re.exec(page))) out.push({ id: m[1], cards: cardLinks(m[2]) });
  return out;
}

test('every game page is on the home page exactly once', () => {
  const linked = sections().reduce((all, s) => all.concat(s.cards), []);
  assert.deepStrictEqual(linked.slice().sort(), games);
  assert.strictEqual(new Set(linked).size, linked.length, 'a game is listed twice');
});

test('the "every day" block comes before the find box and links its pages once each', () => {
  const m = /<div class="sec" id="ngay">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="sec" id="sach">/.exec(page);
  assert.ok(m, 'block #ngay');
  const links = [];
  const re = /<a class="card day" href="([^"]+)"/g;
  let a;
  while ((a = re.exec(m[1]))) links.push(a[1]);
  assert.deepStrictEqual(links, everyDay);
  for (const f of links) assert.ok(fs.existsSync(path.join(root, f)), f + ' is missing');
});

test('the books block comes before the find box and links the library page', () => {
  const m = /<div class="sec" id="sach">([\s\S]*?)<\/div>\s*<\/div>\s*<form id="find"/.exec(page);
  assert.ok(m, 'block #sach before the find box');
  const links = [];
  const re = /<a class="card day" href="([^"]+)"/g;
  let a;
  while ((a = re.exec(m[1]))) links.push(a[1]);
  assert.deepStrictEqual(links, ['sach.html']);
  const lib = fs.readFileSync(path.join(root, 'sach.html'), 'utf8');
  const books = fs.readdirSync(root).filter((f) => /^sach-[a-z0-9]+\.html$/.test(f)).sort();
  assert.ok(books.length >= 3, 'book pages');
  for (const b of books) assert.ok(lib.indexOf('href="' + b + '"') >= 0, 'library links ' + b);
});

test('every local link points to a file that exists', () => {
  for (const href of cardLinks(page)) {
    if (/^https?:/.test(href)) continue;
    assert.ok(fs.existsSync(path.join(root, href)), href + ' is missing');
  }
});

test('the game count in the subtitle matches the pages', () => {
  const m = /<div class="subtitle">(\d+) game/.exec(page);
  assert.ok(m, 'subtitle with a count');
  assert.strictEqual(Number(m[1]), games.length);
});

test('the contents list jumps to every section, with the right counts', () => {
  const secs = sections();
  const toc = [];
  const re = /<a class="toc" href="#([a-z0-9]+)">[\s\S]*?<span class="tcount">(\d+) game/g;
  let m;
  while ((m = re.exec(page))) toc.push({ id: m[1], n: Number(m[2]) });
  assert.deepStrictEqual(toc.map((t) => t.id), secs.map((s) => s.id));
  for (const t of toc) {
    const s = secs.find((x) => x.id === t.id);
    assert.strictEqual(t.n, s.cards.length, 'count for #' + t.id);
    assert.ok(s.cards.length > 0, '#' + t.id + ' is empty');
  }
  assert.ok(/id="top"/.test(page), 'a #top anchor for the back-to-contents links');
});

test('the page stays e-ink friendly', () => {
  assert.ok(!/animation\s*:|transition\s*:|@keyframes/i.test(page), 'no animation or transition');
  assert.ok(!/<script[^>]+src="[^"]*:|<link[^>]+href=|@import/i.test(page), 'no files from other sites');
  assert.ok(!/=>|\blet\s|\bconst\s|`|classList|addEventListener/.test(page), 'script stays plain ES5');
  for (let i = 0; i < page.length; i++) {
    assert.ok(page.charCodeAt(i) < 128, 'non-ASCII character at ' + i + ' (use an HTML entity or \\u escape)');
  }
});

function loadKH() {
  const m = /<script>([\s\S]*?)<\/script>/.exec(page);
  assert.ok(m, 'inline script');
  const ctx = {};
  vm.runInNewContext(m[1] + '\nthis.KH = KH;', ctx);
  return ctx.KH;
}

test('the find box ignores accents and case', () => {
  const KH = loadKH();
  assert.strictEqual(KH.fold('C\u1edd T\u01b0\u1edbng'), 'co tuong');
  assert.strictEqual(KH.fold('\u0110O\u00c1N CH\u1eee'), 'doan chu');
  assert.strictEqual(KH.fold('Co\u0300'), 'co'); // decomposed accent
  assert.ok(KH.matches('C\u1edd T\u01b0\u1edbng Chinese chess xiangqi', 'co tuong'));
  assert.ok(KH.matches('C\u1edd T\u01b0\u1edbng Chinese chess xiangqi', '  T\u01af\u1edaNG  '));
  assert.ok(KH.matches('Sudoku Number puzzle sudoku', ''));
  assert.ok(!KH.matches('Sudoku Number puzzle sudoku', 'chess'));
  assert.ok(KH.matches('Killer Sudoku Sudoku with sums killer', 'sudoku sums'));
});

test('searching "co" finds the board games and "bai" the card games', () => {
  const KH = loadKH();
  const names = [];
  const re = /<a class="card" href="([a-z0-9]+)\.html"(?: data-k="([^"]*)")?><span class="name">([^<]*)<\/span><span class="desc">([^<]*)<\/span>/g;
  let m;
  const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&');
  while ((m = re.exec(page))) names.push({ file: m[1], text: decode(m[3] + ' ' + m[4] + ' ' + (m[2] || '')) + ' ' + m[1] });
  const hits = names.filter((n) => KH.matches(n.text, 'co')).map((n) => n.file);
  for (const f of ['xiangqi', 'coganh', 'cohum', 'covay', 'chess']) assert.ok(hits.indexOf(f) >= 0, f);
  const cardsHits = names.filter((n) => KH.matches(n.text, 'bai')).map((n) => n.file);
  for (const f of ['tienlen', 'solitaire', 'freecell', 'maubinh']) assert.ok(cardsHits.indexOf(f) >= 0, 'bai: ' + f);
});
