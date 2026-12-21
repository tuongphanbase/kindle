/* Tents puzzle bank test: run with `node --test test/tents.test.js` from the repo root (no packages needed).
   Reads the bank embedded in tents.html (between the BANK markers) and checks every puzzle with a solver
   written here, separately from the page and from tools/gen-tents.js:
   - the entry is well formed (only 'T', 'A', '.'; as many tents as trees);
   - the stored tents follow the rules (no two touch, each tree gets its own tent next to it);
   - the trees and the row and column counts allow exactly one tent layout. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'tents.html'), 'utf8');
const START = '/*BANK-START*/', END = '/*BANK-END*/';
const a = html.indexOf(START), b = html.indexOf(END);
assert.ok(a >= 0 && b > a, 'bank markers present');
const bank = JSON.parse(html.slice(a + START.length, b));

function orth(n, i) {
  const r = Math.floor(i / n), c = i % n, o = [];
  if (r > 0) o.push(i - n);
  if (r < n - 1) o.push(i + n);
  if (c > 0) o.push(i - 1);
  if (c < n - 1) o.push(i + 1);
  return o;
}
function touching(n, i, j) {
  return i !== j && Math.abs(Math.floor(i / n) - Math.floor(j / n)) <= 1 && Math.abs((i % n) - (j % n)) <= 1;
}

/* Each tree picks one neighbouring square for its tent. Collects distinct tent layouts, up to `limit` of them. */
function layouts(n, trees, rows, cols, limit) {
  const tent = new Set(), rowCnt = new Array(n).fill(0), colCnt = new Array(n).fill(0), found = new Set();
  const treeSet = new Set(trees);
  /* after tree k, every row/column must still be reachable: count of squares later trees could use is an upper bound */
  function rec(k) {
    if (found.size >= limit) return;
    if (k === trees.length) {
      for (let r = 0; r < n; r++) if (rowCnt[r] !== rows[r]) return;
      for (let c = 0; c < n; c++) if (colCnt[c] !== cols[c]) return;
      found.add([...tent].sort((x, y) => x - y).join(','));
      return;
    }
    for (const p of orth(n, trees[k])) {
      if (treeSet.has(p) || tent.has(p)) continue;
      const r = Math.floor(p / n), c = p % n;
      if (rowCnt[r] >= rows[r] || colCnt[c] >= cols[c]) continue;
      let bad = false;
      for (const q of tent) if (touching(n, p, q)) { bad = true; break; }
      if (bad) continue;
      tent.add(p); rowCnt[r]++; colCnt[c]++;
      rec(k + 1);
      tent.delete(p); rowCnt[r]--; colCnt[c]--;
      if (found.size >= limit) return;
    }
  }
  rec(0);
  return found;
}

for (const size of Object.keys(bank)) {
  const n = Number(size);
  test('Tents ' + n + 'x' + n + ': every puzzle is valid and has exactly one solution', () => {
    assert.ok(bank[size].length >= 20, 'enough puzzles');
    assert.strictEqual(new Set(bank[size]).size, bank[size].length, 'no repeated puzzles');
    bank[size].forEach((e, k) => {
      const where = 'puzzle ' + k;
      assert.strictEqual(e.length, n * n, where + ' length');
      assert.ok(/^[TA.]+$/.test(e), where + ' characters');
      const trees = [], tents = [], rows = new Array(n).fill(0), cols = new Array(n).fill(0);
      for (let i = 0; i < n * n; i++) {
        if (e[i] === 'T') trees.push(i);
        if (e[i] === 'A') { tents.push(i); rows[Math.floor(i / n)]++; cols[i % n]++; }
      }
      assert.ok(trees.length >= 4, where + ' has trees');
      assert.strictEqual(tents.length, trees.length, where + ' one tent per tree');
      for (const p of tents) for (const q of tents) assert.ok(!touching(n, p, q), where + ' tents touch');
      const sols = layouts(n, trees, rows, cols, 2);
      assert.ok(sols.has(tents.join(',')), where + ' stored tents are a solution');
      assert.strictEqual(sols.size, 1, where + ' has exactly one solution');
    });
  });
}

test('Tents page script is plain ES5', () => {
  const s = html.slice(html.lastIndexOf('<script>'), html.lastIndexOf('</script>')).replace(/\/\*BANK-START\*\/[\s\S]*\/\*BANK-END\*\//, '0');
  assert.ok(!/=>|`|\blet\s|\bconst\s|\bclass\s/.test(s), 'no ES6 syntax');
});
