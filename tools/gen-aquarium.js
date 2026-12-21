/* Aquarium puzzle bank generator for aquarium.html.
   Usage: node tools/gen-aquarium.js [--write] [--seed N]
   Puzzle entry: [tanks, solution], each n*n characters row by row.
   tanks: one base-62 label per square; squares with the same label form one tank.
   solution: '1' water, '0' air. The row and column water counts shown to the player are counted from it.
   Every entry is checked to have exactly one solution. */
'use strict';
const fs = require('fs');
const path = require('path');

const SIZES = { 6: 40, 8: 40, 10: 40 };
const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* Count solutions (stops at limit). tank[i] = tank number; rows, cols = water counts. */
function countSolutions(n, tank, rows, cols, limit) {
  const N = n * n, T = Math.max.apply(null, tank) + 1, cells = [];
  for (let t = 0; t < T; t++) cells.push([]);
  for (let i = 0; i < N; i++) cells[tank[i]].push(i);
  /* each tank's choices: water level L = a row of the tank (squares at row >= L are water) or n (no water) */
  const tanks = cells.map(cs => {
    const rowsIn = [...new Set(cs.map(i => Math.floor(i / n)))].sort((a, b) => a - b);
    return { cs, levels: rowsIn.concat([n]), top: rowsIn[0] };
  }).sort((a, b) => b.cs.length - a.cs.length);
  const rowCnt = new Array(n).fill(0), colCnt = new Array(n).fill(0), rowRem = new Array(n).fill(0), colRem = new Array(n).fill(0);
  for (let i = 0; i < N; i++) { rowRem[Math.floor(i / n)]++; colRem[i % n]++; }
  let found = 0;
  function ok(cs) {
    for (const i of cs) {
      const r = Math.floor(i / n), c = i % n;
      if (rowCnt[r] > rows[r] || rowCnt[r] + rowRem[r] < rows[r] || colCnt[c] > cols[c] || colCnt[c] + colRem[c] < cols[c]) return false;
    }
    return true;
  }
  function rec(k) {
    if (found >= limit) return;
    if (k === tanks.length) { found++; return; }
    const tk = tanks[k];
    for (const i of tk.cs) { rowRem[Math.floor(i / n)]--; colRem[i % n]--; }
    for (const L of tk.levels) {
      for (const i of tk.cs) if (Math.floor(i / n) >= L) { rowCnt[Math.floor(i / n)]++; colCnt[i % n]++; }
      if (ok(tk.cs)) rec(k + 1);
      for (const i of tk.cs) if (Math.floor(i / n) >= L) { rowCnt[Math.floor(i / n)]--; colCnt[i % n]--; }
      if (found >= limit) break;
    }
    for (const i of tk.cs) { rowRem[Math.floor(i / n)]++; colRem[i % n]++; }
  }
  rec(0);
  return found;
}

function makeTanks(n, rand) {
  const N = n * n, tank = new Array(N).fill(-1);
  let t = 0;
  const order = [];
  for (let i = 0; i < N; i++) order.push(i);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const x = order[i]; order[i] = order[j]; order[j] = x; }
  function nbs(i) {
    const r = Math.floor(i / n), c = i % n, o = [];
    if (r > 0) o.push(i - n); if (r < n - 1) o.push(i + n); if (c > 0) o.push(i - 1); if (c < n - 1) o.push(i + 1);
    return o;
  }
  for (const s of order) {
    if (tank[s] >= 0) continue;
    const size = 2 + Math.floor(rand() * (n >= 8 ? 5 : 4)), group = [s];
    tank[s] = t;
    while (group.length < size) {
      const front = [];
      for (const g of group) for (const q of nbs(g)) if (tank[q] < 0) front.push(q);
      if (!front.length) break;
      const q = front[Math.floor(rand() * front.length)];
      tank[q] = t; group.push(q);
    }
    t++;
  }
  /* merge single squares into a neighbouring tank */
  const size = new Array(t).fill(0);
  for (let i = 0; i < N; i++) size[tank[i]]++;
  for (let i = 0; i < N; i++) if (size[tank[i]] === 1) {
    const nb = nbs(i), q = nb[Math.floor(rand() * nb.length)];
    size[tank[i]]--; tank[i] = tank[q]; size[tank[q]]++;
  }
  /* renumber 0..T-1 in reading order */
  const map = new Map(), out = [];
  for (let i = 0; i < N; i++) { if (!map.has(tank[i])) map.set(tank[i], map.size); out.push(map.get(tank[i])); }
  return out;
}

function makeOne(n, rand) {
  const N = n * n;
  for (;;) {
    const tank = makeTanks(n, rand), T = Math.max.apply(null, tank) + 1;
    if (T > B62.length) continue;
    const lev = [];
    for (let t = 0; t < T; t++) {
      const rowsIn = [...new Set(tank.map((x, i) => (x === t ? Math.floor(i / n) : -1)).filter(r => r >= 0))].sort((a, b) => a - b);
      const choices = rowsIn.concat([n]);
      lev.push(choices[Math.floor(rand() * choices.length)]);
    }
    const sol = tank.map((t, i) => (Math.floor(i / n) >= lev[t] ? 1 : 0));
    const water = sol.reduce((a, b) => a + b, 0);
    if (water < N * 0.3 || water > N * 0.65) continue;
    const rows = new Array(n).fill(0), cols = new Array(n).fill(0);
    sol.forEach((w, i) => { if (w) { rows[Math.floor(i / n)]++; cols[i % n]++; } });
    if (countSolutions(n, tank, rows, cols, 2) !== 1) continue;
    return [tank.map(x => B62[x]).join(''), sol.join('')];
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
    const file = path.join(__dirname, '..', 'aquarium.html');
    const START = '/*BANK-START*/', END = '/*BANK-END*/', html = fs.readFileSync(file, 'utf8');
    const a = html.indexOf(START), b = html.indexOf(END);
    if (a < 0 || b < a) throw new Error('bank markers missing');
    const body = '{' + Object.keys(bank).map(k => '"' + k + '":[\n' + bank[k].map(e => JSON.stringify(e)).join(',\n') + ']').join(',\n') + '}';
    fs.writeFileSync(file, html.slice(0, a + START.length) + body + html.slice(b));
    console.error('written to aquarium.html');
  } else console.log(JSON.stringify(bank));
}
module.exports = { countSolutions, makeOne, makeTanks };
