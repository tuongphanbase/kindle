/* Numberlink puzzle bank test: run with `node --test test/numberlink.test.js` from the repo root.
   Reads the bank embedded in numberlink.html (between the BANK markers) and checks every puzzle with a
   solver written here, independently of the page and of tools/gen-numberlink.js:
   - each number appears exactly twice and no two equal numbers are side by side;
   - under the rules (join equal numbers, no crossing or branching, every square used) the puzzle has
     exactly one solution.
   The solver goes square by square and decides the edges to the right and below, so each plain square
   gets two line ends and each number square one; a union-find with undo forbids loops and joining two
   different numbers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const html = fs.readFileSync(path.join(__dirname, '..', 'numberlink.html'), 'utf8');
const START = '/*BANK-START*/', END = '/*BANK-END*/';
const a = html.indexOf(START), b = html.indexOf(END);
assert.ok(a >= 0 && b > a, 'bank markers present');
const bank = JSON.parse(html.slice(a + START.length, b));

function parse(n, s) {
  assert.strictEqual(s.length, n * n, 'length');
  const clues = [];
  for (const ch of s) {
    if (ch === '.') { clues.push(0); continue; }
    const v = DIGITS.indexOf(ch);
    assert.ok(v > 0, 'bad clue character ' + ch);
    clues.push(v);
  }
  return clues;
}

/* Count solutions up to `limit`. */
function countSolutions(n, clues, limit) {
  const N = n * n, parent = [], size = [], label = [], undo = [];
  for (let i = 0; i < N; i++) { parent.push(i); size.push(1); label.push(clues[i]); }
  const left = new Array(N).fill(0), up = new Array(N).fill(0);
  let count = 0;
  function find(x) { while (parent[x] !== x) x = parent[x]; return x; }
  function join(x, y) { // returns false if this edge would make a loop or join different numbers
    let rx = find(x), ry = find(y);
    if (rx === ry) return false;
    if (label[rx] && label[ry] && label[rx] !== label[ry]) return false;
    if (size[rx] < size[ry]) { const t = rx; rx = ry; ry = t; }
    undo.push([ry, rx, label[rx]]);
    parent[ry] = rx; size[rx] += size[ry]; if (!label[rx]) label[rx] = label[ry];
    return true;
  }
  function unjoin() {
    const [ry, rx, lab] = undo.pop();
    parent[ry] = ry; size[rx] -= size[ry]; label[rx] = lab;
  }
  function rec(i) {
    if (i === N) { count++; return count >= limit; }
    const r = Math.floor(i / n), c = i % n, target = clues[i] ? 1 : 2;
    const need = target - left[i] - up[i];
    if (need < 0) return false;
    const canR = c < n - 1, canD = r < n - 1;
    const options = [];
    if (need === 0) options.push([0, 0]);
    else if (need === 1) { if (canR) options.push([1, 0]); if (canD) options.push([0, 1]); }
    else if (canR && canD) options.push([1, 1]);
    for (const [er, ed] of options) {
      let joins = 0, ok = true;
      if (er) { if (join(i, i + 1)) joins++; else ok = false; }
      if (ok && ed) { if (join(i, i + n)) joins++; else ok = false; }
      if (ok) {
        if (er) left[i + 1] = 1;
        if (ed) up[i + n] = 1;
        const stop = rec(i + 1);
        if (er) left[i + 1] = 0;
        if (ed) up[i + n] = 0;
        while (joins--) unjoin();
        if (stop) return true;
      } else while (joins--) unjoin();
    }
    return false;
  }
  rec(0);
  return count;
}

test('solver sanity: tiny grids', () => {
  assert.strictEqual(countSolutions(2, [1, 1, 2, 2], 3), 1);
  assert.strictEqual(countSolutions(2, [1, 0, 0, 1], 3), 0);  // one line can't use both empty squares
  assert.strictEqual(countSolutions(3, [1, 0, 0, 0, 0, 0, 0, 0, 1], 5), 2);  // corner to corner through all 9: two ways
  assert.strictEqual(countSolutions(3, [1, 0, 1, 2, 0, 2, 3, 0, 3], 3), 1);
  assert.strictEqual(countSolutions(2, [1, 2, 2, 1], 3), 0);
});

for (const size of Object.keys(bank)) {
  test(size + 'x' + size + ' puzzles: well formed and exactly one solution', () => {
    const n = +size, list = bank[size];
    assert.ok(list.length >= 10, 'at least 10 puzzles');
    assert.strictEqual(new Set(list).size, list.length, 'no duplicates');
    list.forEach((s, k) => {
      const clues = parse(n, s), seen = {};
      clues.forEach((v, i) => { if (v) (seen[v] = seen[v] || []).push(i); });
      const labels = Object.keys(seen).map(Number).sort((x, y) => x - y);
      labels.forEach((v, j) => {
        assert.strictEqual(v, j + 1, size + ' #' + k + ' numbers run 1..k');
        assert.strictEqual(seen[v].length, 2, size + ' #' + k + ' number ' + v + ' appears twice');
        const [p, q] = seen[v];
        const adj = Math.abs(p - q) === n || (Math.abs(p - q) === 1 && Math.floor(p / n) === Math.floor(q / n));
        assert.ok(!adj, size + ' #' + k + ' pair ' + v + ' not side by side');
      });
      assert.strictEqual(countSolutions(n, clues, 2), 1, size + ' #' + k + ' has exactly one solution');
    });
  });
}
