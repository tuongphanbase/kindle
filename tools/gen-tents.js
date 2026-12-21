/* Tents puzzle bank generator for tents.html.
   Usage: node tools/gen-tents.js [--write] [--seed N]
   Puzzle entry: one string of n*n characters, row by row: 'T' tree, 'A' tent (the solution), '.' empty.
   The row and column tent counts shown to the player are counted from the 'A's.
   Every entry is checked to have exactly one tent layout for its trees and counts. */
'use strict';
const fs = require('fs');
const path = require('path');

const SIZES = { 6: 30, 8: 30, 10: 30 };

function rng(seed) {
  let s = seed >>> 0 || 1;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* Count tent layouts (stops at limit). trees: bool array; rows, cols: target counts. */
function countSolutions(n, trees, rows, cols, limit) {
  const N = n * n, tent = new Uint8Array(N), cand = new Uint8Array(N);
  const rowRem = new Array(n).fill(0), colRem = new Array(n).fill(0), rowCnt = new Array(n).fill(0), colCnt = new Array(n).fill(0);
  for (let i = 0; i < N; i++) {
    if (trees[i]) continue;
    const r = Math.floor(i / n), c = i % n;
    if ((r > 0 && trees[i - n]) || (r < n - 1 && trees[i + n]) || (c > 0 && trees[i - 1]) || (c < n - 1 && trees[i + 1])) {
      cand[i] = 1; rowRem[r]++; colRem[c]++;
    }
  }
  for (let r = 0; r < n; r++) if (rowRem[r] < rows[r]) return 0;
  for (let c = 0; c < n; c++) if (colRem[c] < cols[c]) return 0;
  let found = 0;
  function treeOk(t) { /* tree t has a tent next to it */
    const r = Math.floor(t / n), c = t % n;
    return (r > 0 && tent[t - n]) || (r < n - 1 && tent[t + n]) || (c > 0 && tent[t - 1]) || (c < n - 1 && tent[t + 1]);
  }
  function matching() {
    const treeList = [], match = new Map();
    for (let i = 0; i < N; i++) if (trees[i]) treeList.push(i);
    function aug(t, seen) {
      const r = Math.floor(t / n), c = t % n, nb = [];
      if (r > 0) nb.push(t - n); if (r < n - 1) nb.push(t + n); if (c > 0) nb.push(t - 1); if (c < n - 1) nb.push(t + 1);
      for (const p of nb) {
        if (!tent[p] || seen.has(p)) continue;
        seen.add(p);
        if (!match.has(p) || aug(match.get(p), seen)) { match.set(p, t); return true; }
      }
      return false;
    }
    for (const t of treeList) if (!aug(t, new Set())) return false;
    return true;
  }
  function afterCell(i) { /* the tree above i (if any) is now fully decided */
    const up = i - n;
    if (up >= 0 && trees[up] && !treeOk(up)) return false;
    return true;
  }
  function rec(i) {
    if (found >= limit) return;
    if (i === N) {
      for (let c = 0; c < n; c++) if (trees[N - n + c] && !treeOk(N - n + c)) return;
      if (matching()) found++;
      return;
    }
    const r = Math.floor(i / n), c = i % n;
    if (c === 0 && r > 0 && rowCnt[r - 1] !== rows[r - 1]) return;
    if (!cand[i]) { if (afterCell(i)) rec(i + 1); return; }
    rowRem[r]--; colRem[c]--;
    /* place a tent */
    const free = rowCnt[r] < rows[r] && colCnt[c] < cols[c] &&
      !(c > 0 && tent[i - 1]) && !(r > 0 && (tent[i - n] || (c > 0 && tent[i - n - 1]) || (c < n - 1 && tent[i - n + 1])));
    if (free) {
      tent[i] = 1; rowCnt[r]++; colCnt[c]++;
      if (afterCell(i)) rec(i + 1);
      tent[i] = 0; rowCnt[r]--; colCnt[c]--;
    }
    /* leave it empty */
    if (rowCnt[r] + rowRem[r] >= rows[r] && colCnt[c] + colRem[c] >= cols[c] && afterCell(i)) rec(i + 1);
    rowRem[r]++; colRem[c]++;
  }
  rec(0);
  return found;
}

function makeOne(n, rand) {
  const N = n * n, want = Math.round(N * (n === 6 ? 0.2 : n === 8 ? 0.19 : 0.19));
  for (;;) {
    const tree = new Uint8Array(N), tent = new Uint8Array(N), order = [];
    for (let i = 0; i < N; i++) order.push(i);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const x = order[i]; order[i] = order[j]; order[j] = x; }
    let placed = 0;
    for (const i of order) {
      if (placed >= want) break;
      if (tree[i] || tent[i]) continue;
      const r = Math.floor(i / n), c = i % n;
      let near = false;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n && tent[rr * n + cc]) near = true;
      }
      if (near) continue;
      const nb = [];
      if (r > 0) nb.push(i - n); if (r < n - 1) nb.push(i + n); if (c > 0) nb.push(i - 1); if (c < n - 1) nb.push(i + 1);
      const ok = nb.filter(p => !tree[p] && !tent[p]);
      if (!ok.length) continue;
      tent[i] = 1; tree[ok[Math.floor(rand() * ok.length)]] = 1; placed++;
    }
    if (placed < want) continue;
    const rows = new Array(n).fill(0), cols = new Array(n).fill(0);
    for (let i = 0; i < N; i++) if (tent[i]) { rows[Math.floor(i / n)]++; cols[i % n]++; }
    if (countSolutions(n, tree, rows, cols, 2) !== 1) continue;
    let s = '';
    for (let i = 0; i < N; i++) s += tree[i] ? 'T' : tent[i] ? 'A' : '.';
    return s;
  }
}

if (require.main === module) {
  const args = process.argv.slice(2), si = args.indexOf('--seed');
  const rand = rng(si >= 0 ? Number(args[si + 1]) : 20261221);
  const bank = {};
  for (const n of Object.keys(SIZES)) {
    const seen = new Set(), list = [];
    while (list.length < SIZES[n]) { const p = makeOne(Number(n), rand); if (!seen.has(p)) { seen.add(p); list.push(p); } }
    bank[n] = list;
    console.error('size ' + n + ': ' + list.length);
  }
  if (args.indexOf('--write') >= 0) {
    const file = path.join(__dirname, '..', 'tents.html');
    const START = '/*BANK-START*/', END = '/*BANK-END*/', html = fs.readFileSync(file, 'utf8');
    const a = html.indexOf(START), b = html.indexOf(END);
    if (a < 0 || b < a) throw new Error('bank markers missing');
    const body = '{' + Object.keys(bank).map(k => '"' + k + '":[\n' + bank[k].map(e => JSON.stringify(e)).join(',\n') + ']').join(',\n') + '}';
    fs.writeFileSync(file, html.slice(0, a + START.length) + body + html.slice(b));
    console.error('written to tents.html');
  } else console.log(JSON.stringify(bank));
}
module.exports = { countSolutions, makeOne };
