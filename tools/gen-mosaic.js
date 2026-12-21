/* Mosaic (Fill-a-Pix) puzzle bank generator for mosaic.html.
   Usage: node tools/gen-mosaic.js [--write] [--seed N]
   Puzzle entry: [clues, solution], each n*n characters row by row.
   clues: a digit 0-9 is the number of shaded squares in the 3x3 block centred on that square (itself included), '.' no clue.
   solution: '1' shaded, '0' not shaded. Every entry is checked to have exactly one solution. */
'use strict';
const fs = require('fs');
const path = require('path');

const SIZES = { 6: 30, 8: 30, 10: 30 };

function rng(seed) {
  let s = seed >>> 0 || 1;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function windows(n) { /* win[i] = squares in the 3x3 block around i */
  const win = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, w = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) w.push(rr * n + cc);
    }
    win.push(w);
  }
  return win;
}

/* Count solutions (stops at limit). clue[i] = -1 for no clue. Propagation plus branching. */
function countSolutions(n, clue, limit) {
  const N = n * n, win = windows(n), clues = [];
  for (let i = 0; i < N; i++) if (clue[i] >= 0) clues.push(i);
  const covered = new Uint8Array(N);
  for (const k of clues) for (const p of win[k]) covered[p] = 1;
  for (let i = 0; i < N; i++) if (!covered[i]) return limit; /* a free square: never unique */
  let found = 0;
  function propagate(v) {
    for (let changed = true; changed;) {
      changed = false;
      for (const k of clues) {
        let b = 0, u = 0;
        for (const p of win[k]) { if (v[p] === 1) b++; else if (v[p] < 0) u++; }
        if (b > clue[k] || b + u < clue[k]) return false;
        if (u && (b === clue[k] || b + u === clue[k])) {
          const set = b === clue[k] ? 0 : 1;
          for (const p of win[k]) if (v[p] < 0) v[p] = set;
          changed = true;
        }
      }
    }
    return true;
  }
  function rec(v) {
    if (found >= limit) return;
    if (!propagate(v)) return;
    let pick = -1;
    for (let i = 0; i < N; i++) if (v[i] < 0) { pick = i; break; }
    if (pick < 0) { found++; return; }
    for (const val of [1, 0]) { const w = v.slice(); w[pick] = val; rec(w); if (found >= limit) return; }
  }
  rec(new Array(N).fill(-1));
  return found;
}

function makeOne(n, rand) {
  const N = n * n, win = windows(n);
  for (;;) {
    const sol = [];
    for (let i = 0; i < N; i++) sol.push(rand() < 0.5 ? 1 : 0);
    const clue = sol.map((x, i) => win[i].reduce((s, p) => s + sol[p], 0));
    if (countSolutions(n, clue, 2) !== 1) continue;
    const order = [];
    for (let i = 0; i < N; i++) order.push(i);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const x = order[i]; order[i] = order[j]; order[j] = x; }
    for (const i of order) {
      const keep = clue[i];
      clue[i] = -1;
      if (countSolutions(n, clue, 2) !== 1) clue[i] = keep;
    }
    return [clue.map(x => (x < 0 ? '.' : String(x))).join(''), sol.join('')];
  }
}

if (require.main === module) {
  const args = process.argv.slice(2), si = args.indexOf('--seed');
  const rand = rng(si >= 0 ? Number(args[si + 1]) : 20261221);
  const bank = {};
  for (const n of Object.keys(SIZES)) {
    const seen = new Set(), list = [];
    while (list.length < SIZES[n]) { const p = makeOne(Number(n), rand); if (!seen.has(p[0])) { seen.add(p[0]); list.push(p); } }
    bank[n] = list;
    console.error('size ' + n + ': ' + list.length);
  }
  if (args.indexOf('--write') >= 0) {
    const file = path.join(__dirname, '..', 'mosaic.html');
    const START = '/*BANK-START*/', END = '/*BANK-END*/', html = fs.readFileSync(file, 'utf8');
    const a = html.indexOf(START), b = html.indexOf(END);
    if (a < 0 || b < a) throw new Error('bank markers missing');
    const body = '{' + Object.keys(bank).map(k => '"' + k + '":[\n' + bank[k].map(e => JSON.stringify(e)).join(',\n') + ']').join(',\n') + '}';
    fs.writeFileSync(file, html.slice(0, a + START.length) + body + html.slice(b));
    console.error('written to mosaic.html');
  } else console.log(JSON.stringify(bank));
}
module.exports = { countSolutions, makeOne };
