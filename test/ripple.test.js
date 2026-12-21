/* Ripple Effect puzzle bank test: run with `node --test test/ripple.test.js` from the repo root.
   Reads the bank embedded in ripple.html (between the BANK markers) and checks, for every puzzle,
   with a solver written here independently of the page and of tools/gen-ripple.js:
   - the room string, givens and solution are well formed and rooms are connected;
   - the stored solution follows the rules and agrees with the givens;
   - the givens have exactly one solution. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'ripple.html'), 'utf8');
const START = '/*BANK-START*/', END = '/*BANK-END*/';
const a = html.indexOf(START), b = html.indexOf(END);
assert.ok(a >= 0 && b > a, 'bank markers present');
const bank = JSON.parse(html.slice(a + START.length, b));

/* Turn one bank entry into rooms (arrays of cell indexes) and a givens array (0 = empty). */
function parse(n, entry) {
  const [roomStr, givStr, solStr] = entry;
  assert.strictEqual(roomStr.length, n * n);
  assert.strictEqual(givStr.length, n * n);
  assert.strictEqual(solStr.length, n * n);
  const byLabel = new Map();
  for (let i = 0; i < n * n; i++) {
    const ch = roomStr[i];
    if (!byLabel.has(ch)) byLabel.set(ch, []);
    byLabel.get(ch).push(i);
  }
  const rooms = [...byLabel.values()];
  const roomOf = new Array(n * n);
  rooms.forEach((cells, r) => cells.forEach(c => { roomOf[c] = r; }));
  const givens = [...givStr].map(ch => (ch === '.' ? 0 : Number(ch)));
  const sol = [...solStr].map(Number);
  return { rooms, roomOf, givens, sol };
}

function connected(n, cells) {
  const set = new Set(cells), seen = new Set([cells[0]]), todo = [cells[0]];
  while (todo.length) {
    const p = todo.pop(), r = Math.floor(p / n), c = p % n;
    for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      const q = rr * n + cc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n && set.has(q) && !seen.has(q)) { seen.add(q); todo.push(q); }
    }
  }
  return seen.size === cells.length;
}

/* Full rule check of a complete grid. Returns a list of problems (empty if valid). */
function ruleProblems(n, rooms, grid) {
  const out = [];
  rooms.forEach((cells, r) => {
    const vals = cells.map(c => grid[c]).sort((x, y) => x - y);
    for (let k = 0; k < cells.length; k++) if (vals[k] !== k + 1) { out.push('room ' + r + ' is not 1..' + cells.length); break; }
  });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const v = grid[r * n + c];
    for (let d = 1; d <= v; d++) {
      if (c + d < n && grid[r * n + c + d] === v) out.push('row ' + r + ': two ' + v + 's only ' + d + ' apart');
      if (r + d < n && grid[(r + d) * n + c] === v) out.push('col ' + c + ': two ' + v + 's only ' + d + ' apart');
    }
  }
  return out;
}

/* Independent solution counter: most-constrained-cell backtracking over plain arrays,
   with a room check (every missing number must still have a place). Stops at `limit`. */
function countSolutions(n, rooms, roomOf, givens, limit) {
  const N = n * n, grid = givens.slice();
  let found = 0;
  function allowed(p, v) {
    const room = rooms[roomOf[p]];
    for (const q of room) if (q !== p && grid[q] === v) return false;
    const r = Math.floor(p / n), c = p % n;
    for (let d = 1; d <= v; d++) {
      if (c - d >= 0 && grid[p - d] === v) return false;
      if (c + d < n && grid[p + d] === v) return false;
      if (r - d >= 0 && grid[p - d * n] === v) return false;
      if (r + d < n && grid[p + d * n] === v) return false;
    }
    return true;
  }
  function search() {
    let bestCell = -1, bestVals = null;
    for (let p = 0; p < N; p++) {
      if (grid[p]) continue;
      const size = rooms[roomOf[p]].length, vals = [];
      for (let v = 1; v <= size; v++) if (allowed(p, v)) vals.push(v);
      if (!vals.length) return false;
      if (!bestVals || vals.length < bestVals.length) { bestCell = p; bestVals = vals; if (vals.length === 1) break; }
    }
    if (bestCell < 0) { found++; return found >= limit; }
    /* every number still missing from the cell's room needs a free cell that can take it */
    const room = rooms[roomOf[bestCell]];
    for (let v = 1; v <= room.length; v++) {
      if (room.some(q => grid[q] === v)) continue;
      if (!room.some(q => !grid[q] && allowed(q, v))) return false;
    }
    for (const v of bestVals) {
      grid[bestCell] = v;
      if (search()) return true;
      grid[bestCell] = 0;
    }
    return false;
  }
  search();
  return found;
}

test('bank has the expected sizes and enough puzzles', () => {
  for (const size of ['6', '8', '10']) {
    assert.ok(Array.isArray(bank[size]), 'size ' + size + ' present');
    assert.ok(bank[size].length >= 20, 'size ' + size + ' has at least 20 puzzles');
  }
  assert.deepStrictEqual(Object.keys(bank).sort(), ['10', '6', '8']);
});

for (const size of Object.keys(bank)) {
  const n = Number(size);
  test(n + 'x' + n + ' puzzles: valid rooms, valid stored solution, exactly one solution', () => {
    const seen = new Set();
    bank[size].forEach((entry, idx) => {
      const name = n + 'x' + n + ' #' + idx;
      assert.ok(!seen.has(entry[0] + entry[1]), name + ' is not a duplicate');
      seen.add(entry[0] + entry[1]);
      const { rooms, roomOf, givens, sol } = parse(n, entry);
      for (const cells of rooms) {
        assert.ok(cells.length >= 1 && cells.length <= 9, name + ' room size within 1..9');
        assert.ok(connected(n, cells), name + ' rooms are connected');
      }
      assert.deepStrictEqual(ruleProblems(n, rooms, sol), [], name + ' stored solution follows the rules');
      givens.forEach((v, i) => { if (v) assert.strictEqual(sol[i], v, name + ' solution matches given at ' + i); });
      assert.ok(givens.some(v => v), name + ' has at least one given');
      assert.strictEqual(countSolutions(n, rooms, roomOf, givens, 2), 1, name + ' has exactly one solution');
    });
  });
}

test('the counter itself notices a second solution', () => {
  /* Two 2-cell rooms side by side in a 2x2 grid with no givens: rooms {0,1} and {2,3}.
     1 2 / 2 1 and 2 1 / 1 2 both work. */
  const rooms = [[0, 1], [2, 3]], roomOf = [0, 0, 1, 1];
  assert.strictEqual(countSolutions(2, rooms, roomOf, [0, 0, 0, 0], 2), 2);
  assert.strictEqual(countSolutions(2, rooms, roomOf, [1, 0, 0, 0], 2), 1);
  assert.deepStrictEqual(ruleProblems(2, rooms, [1, 2, 1, 2]).length > 0, true);
});
