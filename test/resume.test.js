/* Resume test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   The games that used to start over when the page was opened again (Tháp Hà Nội, Lật Hình, Đẩy Hộp, Ô Ăn Quan,
   Ba Cây, Bầu Cua, Xóc Đĩa, Xì Dách, Tính Nhẩm) now keep the game in progress: each is played a little against a stand-in for the browser, opened again with the same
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
function open(page, store, opts) {
  opts = opts || {};
  const els = {};
  function El() { this.kids = []; this.html = ''; this.style = {}; this.attrs = {}; }
  El.prototype = {
    set innerHTML(v) { this.html = v; this.kids = []; }, get innerHTML() { return this.html; },
    get text() { return this.kids.map((k) => k.t).join('') || this.html; },
    appendChild(k) { this.kids.push(k); }, getElementsByTagName() { return []; },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  };
  const doc = {
    getElementById: (id) => els[id] || (els[id] = Object.assign(new El(), opts.values && id in opts.values ? { value: opts.values[id] } : {})),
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
  if (opts.start) vm.runInContext(opts.start, ctx);
  /* A tap on the element `id` (the board by default) at the child whose attribute `attr` is `v`. */
  function tap(attr, v, id) {
    const board = els[id || 'board'];
    board.onclick({ target: { getAttribute: (k) => (k === attr ? String(v) : null), parentNode: board } });
  }
  return { els, tap, ctx, status: () => els.status.text, store };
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

/* Ô Ăn Quan has its own script (no common.js); the page starts it from <body onload="initGame()">. */
const OAQ = { start: 'initGame()', values: { mode: 'two', level: '2', anim: 'instant' } };
test('Ô Ăn Quan keeps the board, the scores and whose turn it is', () => {
  const store = { 'oaq-anim': 'instant' };
  const a = open('oanquan.html', store, OAQ);
  a.ctx.pitClick(7); a.ctx.directionClick(1);
  const after = JSON.parse(JSON.stringify(a.ctx.state));
  assert.strictEqual(after.player, 0, 'the top player is next');
  assert.notDeepStrictEqual(after.seeds, [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5]);
  const b = open('oanquan.html', store, Object.assign({}, OAQ, { values: { mode: 'computer', level: '2', anim: 'instant' } }));
  assert.strictEqual(b.els.mode.value, 'two', 'the mode it was played in comes back');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b.ctx.state)), after, 'the same board comes back');
  b.ctx.undoMove();
  assert.deepStrictEqual(Array.from(b.ctx.state.seeds), [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5], 'undo still works after reopening');
  b.ctx.pitClick(7); b.ctx.directionClick(1); b.ctx.newGame();
  assert.deepStrictEqual(JSON.parse(store['oaq-game']).s.seeds, [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5], 'New Game starts over');
});

test('Ô Ăn Quan: the computer moves when the game comes back on its turn; bad data is ignored', () => {
  const store = { 'oaq-anim': 'instant' };
  const a = open('oanquan.html', store, OAQ);
  a.ctx.pitClick(7); a.ctx.directionClick(1);
  const g = JSON.parse(store['oaq-game']);
  g.mode = 'computer';
  store['oaq-game'] = JSON.stringify(g);
  const b = open('oanquan.html', store, OAQ);
  assert.strictEqual(b.ctx.state.player, 1, 'the computer has played and it is your turn');
  for (const bad of ['nope', JSON.stringify({ s: { seeds: [1, 2] } }), JSON.stringify({ s: Object.assign({}, g.s, { player: 7 }) })]) {
    const c = open('oanquan.html', { 'oaq-game': bad, 'oaq-anim': 'instant' }, OAQ);
    assert.deepStrictEqual(Array.from(c.ctx.state.seeds), [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5]);
  }
});

test('Ba Cây keeps a hand that was dealt and paid for', () => {
  const store = {};
  const a = open('bacay.html', store);
  a.els.dealBtn.onclick();
  const g = saved(store, 'kg-bacay').g;
  assert.strictEqual(saved(store, 'kg-bacay').money, 90);
  const b = open('bacay.html', store);
  assert.deepStrictEqual(saved(store, 'kg-bacay').g.hands, g.hands, 'the same cards come back');
  assert.match(b.els.money.html, /Bet: 10/);
  assert.strictEqual(b.els.dealBtn.disabled, true, 'the hand is still being played');
  b.els.showBtn.onclick();
  assert.match(b.status(), /dealer/i, 'the hand can be finished after reopening');
});

test('Bầu Cua keeps the bets on the table', () => {
  const store = {};
  const a = open('baucua.html', store);
  a.tap('data-i', 2); a.tap('data-i', 2);
  const b = open('baucua.html', store);
  assert.deepStrictEqual(saved(store, 'kg-baucua').bets, [0, 0, 20, 0, 0, 0]);
  assert.match(b.els.money.text, /on the table: 20/);
  b.els.clearBtn.onclick();
  assert.deepStrictEqual(saved(store, 'kg-baucua').bets, [0, 0, 0, 0, 0, 0]);
});

test('Xóc Đĩa keeps the bets, which were already taken from the money', () => {
  const store = {};
  const a = open('xocdia.html', store);
  a.tap('data-b', 0);
  assert.strictEqual(saved(store, 'kg-xocdia').money, 90);
  const b = open('xocdia.html', store);
  assert.deepStrictEqual(saved(store, 'kg-xocdia').bets, [10, 0, 0, 0, 0, 0], 'the bet is still on the table');
  b.els.clearBtn.onclick();
  assert.strictEqual(saved(store, 'kg-xocdia').money, 100, 'clearing gives the money back');
});

test('Xì Dách keeps a hand half-way', () => {
  const store = {};
  const a = open('xidach.html', store);
  a.els.dealBtn.onclick();
  const g = saved(store, 'kg-xidach').g;
  const b = open('xidach.html', store);
  assert.deepStrictEqual(saved(store, 'kg-xidach').g.p, g.p, 'the same cards come back');
  if (!g.over) {
    b.els.dealBtn.onclick();
    assert.deepStrictEqual(saved(store, 'kg-xidach').g.p, g.p, 'Deal does nothing while the hand is being played');
  }
  const bad = { 'kg-xidach': JSON.stringify({ chips: 100, bet: '10', g: Object.assign({}, g, { deck: [1, 2] }) }) };
  open('xidach.html', bad);
  assert.strictEqual(saved(bad, 'kg-xidach').g, null, 'a hand with cards missing is not used');
});

test('Tính Nhẩm keeps the round, not counting the time away', () => {
  const store = {};
  const a = open('tinhnham.html', store);
  a.tap('data-k', 1, 'keys'); a.tap('data-k', 'ok', 'keys');
  assert.match(a.status(), /^Question 2 of 10/);
  const s = saved(store, 'kg-tinhnham');
  s.g.used = 5000;
  store['kg-tinhnham'] = JSON.stringify(s);
  const b = open('tinhnham.html', store);
  assert.match(b.status(), /^Question 2 of 10/, 'the round comes back');
  const used = saved(store, 'kg-tinhnham').g.used;
  assert.ok(used >= 5000 && used < 6000, 'the time already used is kept: ' + used);
});
