/* Aquarium puzzle bank test: run with `node --test test/aquarium.test.js` from the repo root (no packages needed).
   Reads the bank embedded in aquarium.html (between the BANK markers) and checks every puzzle with a solver
   written here, separately from the page and from tools/gen-aquarium.js:
   - the tanks and the solution are well formed, and every tank is one connected piece;
   - the stored water follows the rules (each tank has one flat water level);
   - the tanks and the row and column counts have exactly one solution. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'aquarium.html'), 'utf8');
const START = '/*BANK-START*/', END = '/*BANK-END*/';
const a = html.indexOf(START), b = html.indexOf(END);
assert.ok(a >= 0 && b > a, 'bank markers present');
const bank = JSON.parse(html.slice(a + START.length, b));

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

/* Water follows the rule when, inside every tank, a full square never sits above an empty one,
   and all squares of a tank on the same row agree. */
function flat(n, tank, water) {
  for (let i = 0; i < n * n; i++) for (let j = 0; j < n * n; j++) {
    if (tank[i] !== tank[j]) continue;
    const ri = Math.floor(i / n), rj = Math.floor(j / n);
    if (ri === rj && water[i] !== water[j]) return false;
    if (ri < rj && water[i] && !water[j]) return false;
  }
  return true;
}

/* Fill rows from the bottom up. On each row, every tank segment is full or empty as a whole; a tank that was empty
   on a lower row must stay empty. A row's count must come out exactly; columns are checked as bounds. */
function solutions(n, tank, rows, cols, limit) {
  const T = Math.max.apply(null, tank) + 1, below = new Array(T).fill(-1); /* -1 unknown, 0 empty, 1 full */
  const colCnt = new Array(n).fill(0), colLeft = new Array(n).fill(n);
  let count = 0;
  function rowTanks(r) {
    const m = new Map();
    for (let c = 0; c < n; c++) { const t = tank[r * n + c]; if (!m.has(t)) m.set(t, []); m.get(t).push(c); }
    return [...m.entries()];
  }
  const byRow = [];
  for (let r = 0; r < n; r++) byRow.push(rowTanks(r));
  function rec(r) {
    if (count >= limit) return;
    if (r < 0) {
      for (let c = 0; c < n; c++) if (colCnt[c] !== cols[c]) return;
      count++;
      return;
    }
    const segs = byRow[r];
    for (let c = 0; c < n; c++) colLeft[c]--;
    (function pick(k, filled) {
      if (count >= limit) return;
      if (k === segs.length) {
        if (filled !== rows[r]) return;
        for (let c = 0; c < n; c++) if (colCnt[c] > cols[c] || colCnt[c] + colLeft[c] < cols[c]) return;
        rec(r - 1);
        return;
      }
      const [t, cs] = segs[k], old = below[t];
      for (const v of [0, 1]) {
        if (v === 1 && old === 0) continue;
        if (filled + v * cs.length > rows[r]) continue;
        below[t] = v;
        if (v) for (const c of cs) colCnt[c]++;
        pick(k + 1, filled + v * cs.length);
        if (v) for (const c of cs) colCnt[c]--;
        below[t] = old;
      }
    })(0, 0);
    for (let c = 0; c < n; c++) colLeft[c]++;
  }
  rec(n - 1);
  return count;
}

for (const size of Object.keys(bank)) {
  const n = Number(size);
  test('Aquarium ' + n + 'x' + n + ': every puzzle is valid and has exactly one solution', () => {
    assert.ok(bank[size].length >= 20, 'enough puzzles');
    assert.strictEqual(new Set(bank[size].map(e => e[0])).size, bank[size].length, 'no repeated puzzles');
    bank[size].forEach((e, k) => {
      const where = 'puzzle ' + k;
      assert.strictEqual(e[0].length, n * n, where + ' tank length');
      assert.strictEqual(e[1].length, n * n, where + ' solution length');
      assert.ok(/^[0-9a-zA-Z]+$/.test(e[0]) && /^[01]+$/.test(e[1]), where + ' characters');
      const labels = new Map(), tank = [];
      for (const ch of e[0]) { if (!labels.has(ch)) labels.set(ch, labels.size); tank.push(labels.get(ch)); }
      for (let t = 0; t < labels.size; t++) {
        const cells = [];
        tank.forEach((x, i) => { if (x === t) cells.push(i); });
        assert.ok(cells.length >= 2, where + ' tank ' + t + ' has at least two squares');
        assert.ok(connected(n, cells), where + ' tank ' + t + ' is connected');
      }
      const water = [...e[1]].map(Number), rows = new Array(n).fill(0), cols = new Array(n).fill(0);
      water.forEach((w, i) => { if (w) { rows[Math.floor(i / n)]++; cols[i % n]++; } });
      assert.ok(flat(n, tank, water), where + ' stored water follows the rules');
      assert.strictEqual(solutions(n, tank, rows, cols, 2), 1, where + ' has exactly one solution');
    });
  });
}

test('Aquarium page script is plain ES5', () => {
  const s = html.slice(html.lastIndexOf('<script>'), html.lastIndexOf('</script>')).replace(/\/\*BANK-START\*\/[\s\S]*\/\*BANK-END\*\//, '0');
  assert.ok(!/=>|`|\blet\s|\bconst\s|\bclass\s/.test(s), 'no ES6 syntax');
});
