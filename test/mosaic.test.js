/* Mosaic puzzle bank test: run with `node --test test/mosaic.test.js` from the repo root (no packages needed).
   Reads the bank embedded in mosaic.html (between the BANK markers) and checks every puzzle with a solver
   written here, separately from the page and from tools/gen-mosaic.js:
   - the clues and the solution are well formed;
   - every clue agrees with the stored solution;
   - the clues have exactly one solution. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'mosaic.html'), 'utf8');
const START = '/*BANK-START*/', END = '/*BANK-END*/';
const a = html.indexOf(START), b = html.indexOf(END);
assert.ok(a >= 0 && b > a, 'bank markers present');
const bank = JSON.parse(html.slice(a + START.length, b));

function block(n, i) {
  const r = Math.floor(i / n), c = i % n, o = [];
  for (let rr = r - 1; rr <= r + 1; rr++) for (let cc = c - 1; cc <= c + 1; cc++) if (rr >= 0 && rr < n && cc >= 0 && cc < n) o.push(rr * n + cc);
  return o;
}

/* Square-by-square search in reading order; every clue keeps a shaded count and an open count. */
function solutions(n, clue, limit) {
  const N = n * n, grid = new Array(N).fill(0), shaded = new Array(N).fill(0), open = new Array(N).fill(0), touch = [];
  for (let i = 0; i < N; i++) touch.push([]);
  for (let k = 0; k < N; k++) if (clue[k] >= 0) for (const p of block(n, k)) { touch[p].push(k); open[k]++; }
  let count = 0;
  function rec(i) {
    if (count >= limit) return;
    if (i === N) { count++; return; }
    for (const v of [0, 1]) {
      let ok = true;
      for (const k of touch[i]) { open[k]--; shaded[k] += v; if (shaded[k] > clue[k] || shaded[k] + open[k] < clue[k]) ok = false; }
      grid[i] = v;
      if (ok) rec(i + 1);
      for (const k of touch[i]) { open[k]++; shaded[k] -= v; }
      if (count >= limit) return;
    }
  }
  rec(0);
  return count;
}

for (const size of Object.keys(bank)) {
  const n = Number(size);
  test('Mosaic ' + n + 'x' + n + ': every puzzle is valid and has exactly one solution', () => {
    assert.ok(bank[size].length >= 20, 'enough puzzles');
    assert.strictEqual(new Set(bank[size].map(e => e[0])).size, bank[size].length, 'no repeated puzzles');
    bank[size].forEach((e, k) => {
      const where = 'puzzle ' + k;
      assert.strictEqual(e[0].length, n * n, where + ' clue length');
      assert.strictEqual(e[1].length, n * n, where + ' solution length');
      assert.ok(/^[0-9.]+$/.test(e[0]) && /^[01]+$/.test(e[1]), where + ' characters');
      const clue = [...e[0]].map(ch => (ch === '.' ? -1 : Number(ch))), sol = [...e[1]].map(Number);
      for (let i = 0; i < n * n; i++) if (clue[i] >= 0) {
        assert.strictEqual(block(n, i).reduce((s, p) => s + sol[p], 0), clue[i], where + ' clue at ' + i + ' agrees with the solution');
      }
      assert.strictEqual(solutions(n, clue, 2), 1, where + ' has exactly one solution');
    });
  });
}

test('Mosaic page script is plain ES5', () => {
  const s = html.slice(html.lastIndexOf('<script>'), html.lastIndexOf('</script>')).replace(/\/\*BANK-START\*\/[\s\S]*\/\*BANK-END\*\//, '0');
  assert.ok(!/=>|`|\blet\s|\bconst\s|\bclass\s/.test(s), 'no ES6 syntax');
});
