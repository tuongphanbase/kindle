// Rules engine tests for hasami.html. Run from the repo root: node --test test/hasami.test.js
'use strict';
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');

var html = fs.readFileSync(path.join(__dirname, '..', 'hasami.html'), 'utf8');
var a = html.indexOf('/*ENGINE-START*/'), z = html.indexOf('/*ENGINE-END*/');
assert.ok(a > 0 && z > a, 'engine markers present');
var HS = new Function(html.slice(a, z) + '\nreturn HS;')();

/* Build a state from a 9-line picture: '.' empty, 'b' black, 'w' white. */
function pos(rows, t, nc) {
  var b = [];
  for (var r = 0; r < 9; r++) for (var c = 0; c < 9; c++) {
    var ch = rows[r].charAt(c);
    b.push(ch === 'b' || ch === 'w' ? ch : '');
  }
  return { b: b, t: t || 'b', nc: nc || 0, lc: 0 };
}
function sq(r, c) { return r * 9 + c; }
function has(ms, f, t) { for (var i = 0; i < ms.length; i++) if (ms[i].f === f && ms[i].t === t) return true; return false; }
function isLegal(s, m) { return has(HS.moves(s.b, s.t), m.f, m.t); }

test('initial position: 9 pieces each, Black to move, 63 legal moves', function () {
  var s = HS.newState();
  assert.strictEqual(s.t, 'b');
  assert.strictEqual(HS.count(s.b, 'b'), 9);
  assert.strictEqual(HS.count(s.b, 'w'), 9);
  assert.strictEqual(HS.moves(s.b, 'b').length, 63);
  assert.strictEqual(HS.moves(s.b, 'w').length, 63);
  assert.strictEqual(HS.result(s, 'all'), null);
});

test('rook-style movement stops at pieces, no jumping, no diagonals', function () {
  var s = pos([
    '.........',
    '.........',
    '....w....',
    '.........',
    '..b.b..w.',
    '.........',
    '.........',
    '.........',
    '.........']);
  var ms = HS.moves(s.b, 'b').filter(function (m) { return m.f === sq(4, 4); });
  // up: rows 3 only (white on row 2), down: rows 5-8 (4), left: col 3 only (black on col 2), right: cols 5,6 (white on 7)
  assert.strictEqual(ms.length, 1 + 4 + 1 + 2);
  assert.ok(has(ms, sq(4, 4), sq(3, 4)));
  assert.ok(!has(ms, sq(4, 4), sq(2, 4)), 'cannot land on a piece');
  assert.ok(!has(ms, sq(4, 4), sq(1, 4)), 'cannot jump');
  assert.ok(!has(ms, sq(4, 4), sq(4, 1)), 'cannot jump own piece');
  assert.ok(has(ms, sq(4, 4), sq(4, 6)));
  assert.ok(!has(ms, sq(4, 4), sq(4, 8)));
  assert.ok(!has(ms, sq(4, 4), sq(3, 3)), 'no diagonal');
  assert.ok(has(ms, sq(4, 4), sq(8, 4)));
});

test('single sandwich capture', function () {
  var s = pos([
    '.........',
    '.........',
    '.........',
    '...b.....',
    '...w.....',
    '.........',
    '.....b...',
    '.........',
    '.........']);
  var m = { f: sq(6, 5), t: sq(5, 5) };
  assert.ok(isLegal(s, m));
  // moving to (5,5) does not capture (not in line)
  assert.strictEqual(HS.make(s, m).lc, 0);
  var m2 = { f: sq(6, 5), t: sq(6, 3) };
  assert.ok(isLegal(s, m2));
  // (6,3) is not adjacent to (4,3); need (5,3)
  assert.strictEqual(HS.make(s, m2).lc, 0);
  var s2 = pos([
    '.........',
    '.........',
    '.........',
    '...b.....',
    '...w.....',
    '.....b...',
    '.........',
    '.........',
    '.........']);
  var m3 = { f: sq(5, 5), t: sq(5, 3) };
  var n = HS.make(s2, m3);
  assert.strictEqual(n.lc, 1);
  assert.strictEqual(n.b[sq(4, 3)], '');
  assert.strictEqual(HS.count(n.b, 'w'), 0);
  assert.strictEqual(n.nc, 0);
  assert.strictEqual(n.t, 'w');
});

test('multi-piece line capture and capture in two directions at once', function () {
  var s = pos([
    '.........',
    '.........',
    '.........',
    '.........',
    'b.www.w..',
    '.....w...',
    '.....b...',
    '.....b...',
    '.........']);
  // black moves (6,5)? no: move (7,5)->... use piece at (4,0) -> (4,1): captures (4,2..4)? bracket needs black at (4,5) - empty, so no.
  var n0 = HS.make(s, { f: sq(4, 0), t: sq(4, 1) });
  assert.strictEqual(n0.lc, 0, 'open line is not captured');
  // a black piece arriving at (4,5) sandwiches w(4,2..4) with b(4,0)? no, (4,1) empty -> no. Set up properly:
  var s2 = pos([
    '.........',
    '.........',
    '.........',
    '.........',
    '.bwww.wb.',
    '.....w...',
    '.....b...',
    '.........',
    '....b....']);
  // b from (8,4)? must reach (4,5): move (6,5)? blocked by w(5,5). Use a piece arriving from above.
  s2.b[sq(0, 5)] = 'b';
  var m = { f: sq(0, 5), t: sq(4, 5) };
  assert.ok(isLegal(s2, m));
  var n = HS.make(s2, m);
  // left: w(4,4),(4,3),(4,2) then b(4,1) -> 3; right: w(4,6) then b(4,7) -> 1; down: w(5,5) then b(6,5) -> 1
  assert.strictEqual(n.lc, 5);
  assert.strictEqual(HS.count(n.b, 'w'), 0);
});

test('a broken line or a line ending at the edge is not captured', function () {
  var s = pos([
    '.........',
    '.........',
    '.........',
    '.........',
    'ww.w....b',
    '.........',
    '.........',
    '.........',
    '..b......']);
  var n = HS.make(s, { f: sq(8, 2), t: sq(4, 2) });
  assert.strictEqual(n.lc, 0, 'w(4,0),(4,1) run to the edge; w(4,3) has empty beyond');
});

test('moving into a sandwich is safe', function () {
  var s = pos([
    '.........',
    '.........',
    '.........',
    '...w.w...',
    '.........',
    '.........',
    '....b....',
    '.........',
    '.........']);
  var n = HS.make(s, { f: sq(6, 4), t: sq(3, 4) });
  assert.strictEqual(n.b[sq(3, 4)], 'b');
  assert.strictEqual(HS.count(n.b, 'b'), 1);
  assert.strictEqual(n.lc, 0);
  // and White cannot capture it by moving a third piece elsewhere
  var w = HS.make(n, { f: sq(3, 3), t: sq(4, 3) });
  assert.strictEqual(w.b[sq(3, 4)], 'b');
});

test('corner capture: both squares next to the corner, moved piece is one of them', function () {
  var s = pos([
    'wb.......',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    'b........']);
  var n = HS.make(s, { f: sq(8, 0), t: sq(1, 0) });
  assert.strictEqual(n.lc, 1);
  assert.strictEqual(n.b[sq(0, 0)], '');
  // other three corners
  var s2 = pos([
    '.......bw',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    'b.......b',
    'w.......w']);
  s2.b[sq(4, 8)] = 'b';
  var top = HS.make(s2, { f: sq(4, 8), t: sq(1, 8) });
  assert.strictEqual(top.b[sq(0, 8)], '', 'top-right corner captured');
  var bl = HS.make(s2, { f: sq(7, 0), t: sq(7, 1) });
  assert.strictEqual(bl.lc, 0, 'needs both neighbours');
  var s3 = pos([
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '........b',
    '...b....w']);
  var br = HS.make(s3, { f: sq(8, 3), t: sq(8, 7) });
  assert.strictEqual(br.lc, 1, 'bottom-right corner captured');
  // a corner piece is not captured when the attacker on its side was already there and another piece moves
  var s4 = pos([
    'wb.......',
    '.........',
    '.b.......',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........']);
  var n4 = HS.make(s4, { f: sq(2, 1), t: sq(2, 0) });
  assert.strictEqual(n4.lc, 0);
});

test('win rule "Capture all": opponent down to one piece', function () {
  var s = pos([
    '.........',
    '.........',
    '.........',
    '...b.....',
    '...w.....',
    '.....b...',
    '.........',
    '.........',
    'w.......b']);
  assert.strictEqual(HS.result(s, 'all'), null);
  var n = HS.make(s, { f: sq(5, 5), t: sq(5, 3) });
  assert.deepStrictEqual(HS.result(n, 'all'), { w: 'b', why: 'all' });
  var s2 = pos(['b........', '.........', '.........', '.........', '.........', '.........', '.........', '.........', 'wwww.....'], 'w');
  assert.deepStrictEqual(HS.result(s2, 'all'), { w: 'w', why: 'all' });
});

test('win rule "Lead by 3": three more captures than the opponent', function () {
  // Black 9, White 6: Black captured 3, White 0
  var s = HS.newState();
  s.b[sq(0, 0)] = ''; s.b[sq(0, 1)] = ''; s.b[sq(0, 2)] = '';
  assert.deepStrictEqual(HS.result(s, 'lead3'), { w: 'b', why: 'lead' });
  assert.strictEqual(HS.result(s, 'all'), null, 'not a win under Capture all');
  // 7 vs 5 is only a lead of 2
  var s2 = HS.newState();
  s2.b[sq(8, 0)] = ''; s2.b[sq(8, 1)] = '';
  s2.b[sq(0, 0)] = ''; s2.b[sq(0, 1)] = ''; s2.b[sq(0, 2)] = ''; s2.b[sq(0, 3)] = '';
  assert.strictEqual(HS.result(s2, 'lead3'), null);
  s2.b[sq(0, 4)] = '';
  assert.deepStrictEqual(HS.result(s2, 'lead3'), { w: 'b', why: 'lead' });
  // White leading
  var s3 = HS.newState();
  s3.b[sq(8, 6)] = ''; s3.b[sq(8, 7)] = ''; s3.b[sq(8, 8)] = '';
  assert.deepStrictEqual(HS.result(s3, 'lead3'), { w: 'w', why: 'lead' });
});

test('a side with no legal move loses', function () {
  var s = pos([
    'wb.......',
    'b........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '........w',
    '.......wb'], 'w');
  // White to move: w(0,0) is boxed in; w(7,8),(8,7) can move -> not stuck
  assert.strictEqual(HS.result(s, 'lead3'), null);
  var s2 = pos([
    'wb.......',
    'b........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '........b'], 'w');
  // under lead3: White has 1 piece, Black 3 -> lead 2, game not won on captures; White cannot move -> loses
  assert.deepStrictEqual(HS.result(s2, 'lead3'), { w: 'b', why: 'stuck' });
  assert.strictEqual(HS.moves(s2.b, 'w').length, 0);
});

test('draw after 100 moves in a row without a capture', function () {
  var s = HS.newState();
  s.nc = 99;
  assert.strictEqual(HS.result(s, 'all'), null);
  var n = HS.make(s, { f: sq(8, 0), t: sq(7, 0) });
  assert.strictEqual(n.nc, 100);
  assert.deepStrictEqual(HS.result(n, 'all'), { w: '', why: 'draw' });
  // a capture resets the counter
  var c = pos(['.........', '.........', '.........', '...b.....', '...w.....', '.....b...', '.........', '.........', 'ww.....bb'], 'b', 99);
  var cn = HS.make(c, { f: sq(5, 5), t: sq(5, 3) });
  assert.strictEqual(cn.nc, 0);
  assert.strictEqual(HS.result(cn, 'all'), null);
});

test('computer takes a free capture and avoids an immediate loss', function () {
  var s = pos([
    '.........',
    '.........',
    '.........',
    '...b.....',
    '...w.....',
    '.....b...',
    '.........',
    '.........',
    'ww.....bb']);
  ['2', '3'].forEach(function (lv) {
    var m = HS.best(s, 'all', lv);
    assert.deepStrictEqual(m, { f: sq(5, 5), t: sq(5, 3) }, 'level ' + lv);
  });
});

test('computer returns a legal move quickly at every level (both sides, several positions)', function () {
  var times = {};
  ['1', '2', '3'].forEach(function (lv) {
    var s = HS.newState(), worst = 0, total = 0, n = 0;
    for (var ply = 0; ply < 30 && !HS.result(s, 'all'); ply++) {
      var t0 = Date.now(), m = HS.best(s, 'all', lv), dt = Date.now() - t0;
      assert.ok(m && isLegal(s, m), 'legal move at level ' + lv);
      worst = Math.max(worst, dt); total += dt; n++;
      s = HS.make(s, m);
    }
    times[lv] = { worst: worst, avg: Math.round(total / n), moves: n };
    assert.ok(worst < 2000, 'level ' + lv + ' worst ' + worst + ' ms');
  });
  // lead3 rule at Hard too
  var s2 = HS.newState(), t1 = Date.now(), m2 = HS.best(s2, 'lead3', '3');
  assert.ok(isLegal(s2, m2));
  times.lead3 = Date.now() - t1;
  console.log('AI times (ms):', JSON.stringify(times));
});
