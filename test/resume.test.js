/* Resume test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   The puzzles that used to start over when the page was opened again (Tháp Hà Nội, Lật Hình, Đẩy Hộp) now keep
   the game in progress: each is played a little against a stand-in for the browser, opened again with the same
   saved data, and must show the same game; New/Reset still starts a fresh one, and a saved game that does not
   fit (another size or level, or damaged data) is ignored. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

/* Elements by id, saved data in a plain object, buttons with onclick; scripts run in one context. */
function open(page, store) {
  const els = {};
  function El() { this.kids = []; this.html = ''; this.style = {}; this.attrs = {}; }
  El.prototype = {
    set innerHTML(v) { this.html = v; this.kids = []; }, get innerHTML() { return this.html; },
    get text() { return this.kids.map((k) => k.t).join('') || this.html; },
    appendChild(k) { this.kids.push(k); }, getElementsByTagName() { return []; },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  };
  const doc = {
    getElementById: (id) => els[id] || (els[id] = new El()),
    createTextNode: (t) => ({ t })
  };
  const win = {
    innerWidth: 600, innerHeight: 800,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }
  };
  const ctx = { window: win, document: doc, setTimeout: (f) => f() };
  vm.createContext(ctx);
  const html = read(page);
  for (const m of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) {
    const file = m[1] && m[1].split('?')[0];
    if (file !== 'offline.js') vm.runInContext(file ? read(file) : m[2], ctx, { filename: file || page });
  }
  /* A tap on the board square whose attribute `attr` is `v`. */
  function tap(attr, v) {
    const board = els.board;
    board.onclick({ target: { getAttribute: (k) => (k === attr ? String(v) : null), parentNode: board } });
  }
  return { els, tap, status: () => els.status.text, store };
}
const saved = (store, key) => JSON.parse(store[key]);

test('Tháp Hà Nội keeps the discs where they were left', () => {
  const store = {};
  const a = open('thaphanoi.html', store);
  a.tap('data-p', 0); a.tap('data-p', 2);
  a.tap('data-p', 0); a.tap('data-p', 1);
  assert.match(a.status(), /^Moves: 2/);
  assert.deepStrictEqual(saved(store, 'kg-thaphanoi').g.pegs, [[4, 3], [2], [1]]);
  const b = open('thaphanoi.html', store);
  assert.match(b.status(), /^Moves: 2/, 'the game comes back');
  b.els.undoBtn.onclick();
  assert.deepStrictEqual(saved(store, 'kg-thaphanoi').g.pegs, [[4, 3, 2], [], [1]], 'undo still works after reopening');
  b.els.resetBtn.onclick();
  assert.match(b.status(), /^Moves: 0/, 'Reset starts over');
  assert.deepStrictEqual(saved(store, 'kg-thaphanoi').g.pegs, [[4, 3, 2, 1], [], []]);
});

test('Tháp Hà Nội ignores a saved game that does not fit', () => {
  for (const g of [{ pegs: [[5, 4, 3, 2, 1], [], []], moves: 0, hist: [] }, { pegs: [[1, 2, 3, 4], [], []], moves: 0, hist: [] }, { pegs: 'x' }]) {
    const store = { 'kg-thaphanoi': JSON.stringify({ n: '4', g }) };
    open('thaphanoi.html', store);
    assert.deepStrictEqual(saved(store, 'kg-thaphanoi').g.pegs, [[4, 3, 2, 1], [], []]);
  }
});

test('Lật Hình keeps the cards, the pairs found and the turn count', () => {
  const store = {};
  const a = open('lathinh.html', store);
  const g = saved(store, 'kg-lathinh').g;
  const first = g.cards.indexOf('A'), second = g.cards.lastIndexOf('A');
  a.tap('data-sq', first); a.tap('data-sq', second);
  assert.match(a.status(), /^Turns: 1/);
  const b = open('lathinh.html', store);
  const g2 = saved(store, 'kg-lathinh').g;
  assert.deepStrictEqual(g2.cards, g.cards, 'same cards in the same places');
  assert.strictEqual(g2.state[first], 2, 'the pair found stays found');
  assert.strictEqual(g2.left, 7);
  assert.match(b.status(), /^Turns: 1/);
  b.els.newBtn.onclick();
  assert.strictEqual(saved(store, 'kg-lathinh').g.left, 8, 'New Game starts over');
  const c = { 'kg-lathinh': JSON.stringify({ size: '6x6', g: g2 }) };
  open('lathinh.html', c);
  assert.strictEqual(saved(c, 'kg-lathinh').g.cards.length, 36, 'a game of another size is not used');
});

test('Đẩy Hộp keeps the boxes and the player half-way through a level', () => {
  const store = { 'kg-dayhop': JSON.stringify({ lvl: 2 }) };
  const a = open('dayhop.html', store);
  a.els.up.onclick(); a.els.up.onclick();
  assert.match(a.status(), /^Moves: 2/);
  const pl = saved(store, 'kg-dayhop').g.pl;
  const b = open('dayhop.html', store);
  assert.match(b.status(), /^Moves: 2/, 'the level comes back half-way');
  assert.strictEqual(saved(store, 'kg-dayhop').g.pl, pl);
  b.els.undoBtn.onclick();
  assert.match(b.status(), /^Moves: 1/, 'undo still works after reopening');
  b.els.resetBtn.onclick();
  assert.match(b.status(), /^Moves: 0/, 'Restart starts the level over');
  // A game saved for another level, or with a box in a wall, is not used.
  const s = saved(store, 'kg-dayhop');
  s.g.moves = 5;
  const other = { 'kg-dayhop': JSON.stringify(Object.assign({}, s, { lvl: 3 })) };
  assert.match(open('dayhop.html', other).status(), /^Moves: 0/);
  const box = s.g.box.slice(); box[0] = 1;
  const bad = { 'kg-dayhop': JSON.stringify(Object.assign({}, s, { g: Object.assign({}, s.g, { box }) })) };
  assert.match(open('dayhop.html', bad).status(), /^Moves: 0/);
});
