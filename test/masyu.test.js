// Checks every Masyu puzzle in masyu.html has exactly one loop.
// Run from the repo root: node --test test/masyu.test.js
// The solver here is separate from the page and from tools/gen-masyu.js: it gives every cell a set of possible
// pieces (empty, two straights, four corners) and narrows the sets, instead of deciding edges one by one.
'use strict';
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');

var UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
var DIR = [UP, RIGHT, DOWN, LEFT], BACK = [DOWN, LEFT, UP, RIGHT];
var PIECES = [0, UP | DOWN, LEFT | RIGHT, UP | RIGHT, RIGHT | DOWN, DOWN | LEFT, LEFT | UP];
var ALL = 127, EMPTY = 1, VERT = 2, HORIZ = 4, CORNERS = 8 | 16 | 32 | 64;

function readBank() {
  var html = fs.readFileSync(path.join(__dirname, '..', 'masyu.html'), 'utf8');
  var a = html.indexOf('/*BANK-START*/'), b = html.indexOf('/*BANK-END*/');
  assert.ok(a >= 0 && b > a, 'bank markers present');
  return JSON.parse(html.slice(a + '/*BANK-START*/'.length, b));
}

// Which pieces (as a bit set over PIECES) have / lack direction bit `dir`.
function withDir(dir) { var m = 0; for (var i = 0; i < 7; i++) if (PIECES[i] & dir) m |= 1 << i; return m; }
var HAS = [withDir(UP), withDir(RIGHT), withDir(DOWN), withDir(LEFT)];
function straightFor(k) { return k === 0 || k === 2 ? VERT : HORIZ; }

function countLoops(n, puzzle, limit) {
  var N = n * n, clue = [], circles = 0, p, k, count = 0;
  for (p = 0; p < N; p++) { var ch = puzzle.charAt(p); clue.push(ch === 'b' ? 2 : (ch === 'w' ? 1 : 0)); if (clue[p]) circles++; }
  function nb(q, kk) {
    var r = Math.floor(q / n), c = q % n;
    if (kk === 0) return r > 0 ? q - n : -1;
    if (kk === 1) return c < n - 1 ? q + 1 : -1;
    if (kk === 2) return r < n - 1 ? q + n : -1;
    return c > 0 ? q - 1 : -1;
  }
  var NB = [];
  for (p = 0; p < N; p++) for (k = 0; k < 4; k++) NB.push(nb(p, k));

  // Fix the domains as far as the local rules allow; false on a contradiction.
  function narrow(dom) {
    var again = true, q, kk, o;
    while (again) {
      again = false;
      for (q = 0; q < N; q++) {
        var d = dom[q], before = d;
        for (kk = 0; kk < 4; kk++) {
          o = NB[q * 4 + kk];
          if (o < 0) { d &= ~HAS[kk]; continue; }
          var other = dom[o];
          if (!(other & HAS[(kk + 2) % 4])) d &= ~HAS[kk];
          if (!(other & ~HAS[(kk + 2) % 4])) d &= HAS[kk];
        }
        if (clue[q] === 2) {
          d &= CORNERS;
          for (kk = 0; kk < 4; kk++) {
            o = NB[q * 4 + kk];
            if (o < 0 || !(dom[o] & straightFor(kk))) d &= ~HAS[kk];
          }
        } else if (clue[q] === 1) {
          d &= VERT | HORIZ;
          for (kk = 0; kk < 2; kk++) {
            var s = kk === 0 ? VERT : HORIZ, a = NB[q * 4 + kk], b = NB[q * 4 + kk + 2];
            if (a < 0 || b < 0 || ((dom[a] & ~s) === 0 && (dom[b] & ~s) === 0)) d &= ~s;
          }
        }
        if (!d) return false;
        if (d !== before) { dom[q] = d; again = true; }
        // Rules that reach the neighbours.
        if (clue[q] === 2) for (kk = 0; kk < 4; kk++) {
          if ((d & HAS[kk]) !== d) continue;
          o = NB[q * 4 + kk];
          var nd = dom[o] & straightFor(kk);
          if (!nd) return false;
          if (nd !== dom[o]) { dom[o] = nd; again = true; }
        }
        if (clue[q] === 1 && (d === VERT || d === HORIZ)) {
          var ax = d === VERT ? 0 : 1, a2 = NB[q * 4 + ax], b2 = NB[q * 4 + ax + 2];
          if (dom[a2] === d && (dom[b2] & d)) { dom[b2] &= ~d; again = true; if (!dom[b2]) return false; }
          if (dom[b2] === d && (dom[a2] & d)) { dom[a2] &= ~d; again = true; if (!dom[a2]) return false; }
        }
      }
    }
    return true;
  }

  // Lines that are certain; no loop may close before it holds every line and every circle.
  function loopCheck(dom) {
    var sure = [], q, kk, total = 0, seen = [], changed = false;
    for (q = 0; q < N; q++) {
      var m = 0;
      for (kk = 0; kk < 4; kk++) if ((dom[q] & HAS[kk]) === dom[q]) m |= DIR[kk];
      sure.push(m); seen.push(false);
      for (kk = 0; kk < 4; kk++) if (m & DIR[kk]) total++;
    }
    total /= 2;
    function deg(x) { var c = 0; for (var j = 0; j < 4; j++) if (sure[x] & DIR[j]) c++; return c; }
    function follow(x) {
      var from = -1, cur = x, len = 0, circ = 0;
      while (true) {
        seen[cur] = true; if (clue[cur]) circ++;
        var nx = -1;
        for (var j = 0; j < 4; j++) if ((sure[cur] & DIR[j]) && NB[cur * 4 + j] !== from) { nx = NB[cur * 4 + j]; break; }
        if (nx < 0) return { end: cur, len: len, circ: circ, closed: false };
        from = cur; cur = nx; len++;
        if (cur === x) return { end: cur, len: len, circ: circ, closed: true };
      }
    }
    // Open paths first: two ends next to each other may only be joined to finish the whole loop.
    for (q = 0; q < N; q++) {
      if (seen[q] || deg(q) !== 1) continue;
      var w = follow(q);
      for (kk = 0; kk < 4; kk++) {
        if (NB[q * 4 + kk] !== w.end || (sure[q] & DIR[kk])) continue;
        if (!(w.len === total && w.circ === circles) && (dom[q] & HAS[kk])) {
          dom[q] &= ~HAS[kk];
          if (!dom[q]) return -1;
          changed = true;
        }
      }
    }
    // Anything left with two sure lines is on a closed ring: it must be the whole answer.
    for (q = 0; q < N; q++) {
      if (seen[q] || deg(q) !== 2) continue;
      var f = follow(q);
      if (!f.closed || f.len !== total || f.circ !== circles) return -1;
      for (var y = 0; y < N; y++) if (!sure[y]) {
        if (!(dom[y] & EMPTY)) return -1;
        if (dom[y] !== EMPTY) { dom[y] = EMPTY; changed = true; }
      }
      break;
    }
    return changed ? 1 : 0;
  }

  // Full rule check of a finished board.
  function validLeaf(dom) {
    var shape = [], q, kk, used = 0, start = -1;
    for (q = 0; q < N; q++) {
      var piece = -1;
      for (var i = 0; i < 7; i++) if (dom[q] === 1 << i) piece = PIECES[i];
      shape.push(piece);
      if (piece) { used++; if (start < 0) start = q; }
    }
    for (q = 0; q < N; q++) for (kk = 0; kk < 4; kk++) {
      var o = NB[q * 4 + kk], here = !!(shape[q] & DIR[kk]);
      if (o < 0 ? here : here !== !!(shape[o] & BACK[kk])) return false;
    }
    if (start < 0) return false;
    var from = -1, cur = start, steps = 0;
    do {
      var nx = -1;
      for (kk = 0; kk < 4; kk++) if ((shape[cur] & DIR[kk]) && NB[cur * 4 + kk] !== from) { nx = NB[cur * 4 + kk]; break; }
      from = cur; cur = nx; steps++;
    } while (cur !== start && steps <= N);
    if (steps !== used) return false;
    function straightAt(x, kk2) { return shape[x] === (kk2 % 2 ? (LEFT | RIGHT) : (UP | DOWN)); }
    for (q = 0; q < N; q++) {
      if (!clue[q]) continue;
      var s = shape[q], isStraight = s === (UP | DOWN) || s === (LEFT | RIGHT);
      if (!s) return false;
      if (clue[q] === 2) {
        if (isStraight) return false;
        for (kk = 0; kk < 4; kk++) if ((s & DIR[kk]) && !straightAt(NB[q * 4 + kk], kk)) return false;
      } else {
        if (!isStraight) return false;
        var turn = false;
        for (kk = 0; kk < 4; kk++) if ((s & DIR[kk]) && !straightAt(NB[q * 4 + kk], kk)) turn = true;
        if (!turn) return false;
      }
    }
    return true;
  }

  function search(dom) {
    if (count >= limit) return;
    while (true) {
      if (!narrow(dom)) return;
      var lc = loopCheck(dom);
      if (lc < 0) return;
      if (lc === 0) break;
    }
    var best = -1, bestScore = 99, q;
    for (q = 0; q < N; q++) {
      var d = dom[q];
      if (!(d & (d - 1))) continue;
      var size = 0;
      for (var i = 0; i < 7; i++) if (d & (1 << i)) size++;
      // Prefer cells that the line surely enters, then circles, then small domains.
      var entered = !(d & EMPTY);
      var score = size + (entered ? 0 : 10) + (clue[q] ? 0 : 5);
      if (score < bestScore) { bestScore = score; best = q; }
    }
    if (best < 0) { if (validLeaf(dom)) count++; return; }
    for (var v = 0; v < 7 && count < limit; v++) {
      if (!(dom[best] & (1 << v))) continue;
      var next = dom.slice();
      next[best] = 1 << v;
      search(next);
    }
  }

  var start = [];
  for (p = 0; p < N; p++) start.push(clue[p] ? ALL & ~EMPTY : ALL);
  search(start);
  return count;
}

var bank = readBank();

test('bank has puzzles of each size, all well formed', function () {
  var sizes = ['6', '8', '10'];
  for (var i = 0; i < sizes.length; i++) {
    var list = bank[sizes[i]], n = +sizes[i];
    assert.ok(Array.isArray(list) && list.length >= 10, sizes[i] + ' has at least 10 puzzles');
    var seen = {};
    for (var j = 0; j < list.length; j++) {
      assert.strictEqual(list[j].length, n * n);
      assert.ok(/^[.wb]+$/.test(list[j]));
      assert.ok(!seen[list[j]], 'no duplicates');
      seen[list[j]] = 1;
    }
  }
});

test('solver sanity: a tiny known puzzle and an impossible one', function () {
  // 3x3 ring around the centre, pinned by black circles at the corners.
  assert.strictEqual(countLoops(3, 'b.b...b.b', 2), 1);
  // Two black circles side by side cannot both be satisfied.
  assert.strictEqual(countLoops(4, '.....bb.........', 2), 0);
  // One white circle alone: many loops.
  assert.strictEqual(countLoops(4, '.......w........', 2), 2);
});

Object.keys(bank).forEach(function (sz) {
  test('every ' + sz + 'x' + sz + ' puzzle has exactly one loop', function () {
    var list = bank[sz];
    for (var i = 0; i < list.length; i++) {
      assert.strictEqual(countLoops(+sz, list[i], 2), 1, sz + 'x' + sz + ' puzzle #' + (i + 1));
    }
  });
});
