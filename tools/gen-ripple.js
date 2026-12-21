#!/usr/bin/env node
/* Offline generator for the Ripple Effect puzzle bank embedded in ripple.html.
   Usage (from the repo root):
     node tools/gen-ripple.js            -> prints the bank JSON
     node tools/gen-ripple.js --write    -> replaces the bank between the BANK markers in ripple.html
   Options: --count N (puzzles per size, default 25), --seed S (default 20261218).

   Each puzzle is generated like this:
   1. split the n x n grid into random connected rooms of 1..5 cells;
   2. find a random valid filling (backtracking);
   3. remove givens one at a time (random order), keeping a removal only while a logic solver
      (singles, hidden singles in rooms, and "every place for this number in the room ripples onto
      that cell") still solves the whole grid. Such a puzzle has exactly one solution and never needs
      guessing. A separate backtracking counter double-checks uniqueness.
   Bank format: { "6": [[rooms, givens, solution], ...], "8": [...], "10": [...] }
   rooms: one character per cell (room label from ALPHA), givens: digit or '.', solution: digits. */
var fs = require('fs');
var path = require('path');

var ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
var SIZES = (process.env.SIZES || '6,8,10').split(',').map(Number);
var args = process.argv.slice(2);
function opt(name, def) { var i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; }
var WEIGHTS = (process.env.WEIGHTS || '0,1,3,4,3,1').split(',').map(Number);
var COUNT = parseInt(opt('--count', '25'), 10);
var seed = parseInt(opt('--seed', '20261218'), 10) >>> 0;

/* Small seeded PRNG (mulberry32) so the bank can be regenerated exactly. */
function rand() {
  seed = (seed + 0x6D2B79F5) >>> 0;
  var t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function popcount(m) { var c = 0; while (m) { m &= m - 1; c++; } return c; }
function lowbit(m) { var v = 0; while (!(m & (1 << v))) v++; return v; }

/* Build rooms and a valid filling together. Rooms are grown one at a time from the first empty cell
   (row by row); each new room gets a random size and a random arrangement of 1..k that keeps the ripple
   rule with every number already placed. Backtracks when a room cannot be placed; gives up after a budget.
   (Cutting the grid into rooms first and filling afterwards almost never works: the numbers are too dense.) */
function build(n, budget) {
  var N = n * n, owner = [], val = [], rooms = [], steps = 0, i;
  for (i = 0; i < N; i++) { owner.push(-1); val.push(0); }
  function okAt(p, v) {
    var r = Math.floor(p / n), c = p % n, d, q;
    for (d = 1; d <= v; d++) {
      if (c - d >= 0 && val[p - d] === v) return false;
      if (c + d < n && val[p + d] === v) return false;
      if (r - d >= 0 && val[p - d * n] === v) return false;
      if (r + d < n && val[p + d * n] === v) return false;
    }
    return true;
  }
  function sizeOrder() {
    /* weighted order without replacement */
    var w = WEIGHTS.slice(), out = [];
    for (;;) {
      var tot = 0, k; for (k = 1; k < w.length; k++) tot += w[k];
      if (!tot) break;
      var x = rand() * tot;
      for (k = 1; k < w.length; k++) { x -= w[k]; if (x < 0) break; }
      if (k >= w.length) k = w.length - 1;
      out.push(k); w[k] = 0;
    }
    if (out.indexOf(1) < 0) out.push(1);
    return out;
  }
  function grow(s, k) {
    var room = [s], mark = {}; mark[s] = 1;
    while (room.length < k) {
      var opts = [];
      for (var a = 0; a < room.length; a++) {
        var p = room[a], r = Math.floor(p / n), c = p % n, nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
        for (var j = 0; j < 4; j++) {
          if (nb[j][0] < 0 || nb[j][0] >= n || nb[j][1] < 0 || nb[j][1] >= n) continue;
          var q = nb[j][0] * n + nb[j][1];
          if (owner[q] < 0 && !mark[q]) opts.push(q);
        }
      }
      if (!opts.length) return null;
      var pick = opts[Math.floor(rand() * opts.length)];
      mark[pick] = 1; room.push(pick);
    }
    return room;
  }
  function assign(room, idx, used) {
    if (idx === room.length) return true;
    var vs = [];
    for (var v = 1; v <= room.length; v++) if (!used[v]) vs.push(v);
    shuffle(vs);
    for (var a = 0; a < vs.length; a++) {
      if (!okAt(room[idx], vs[a])) continue;
      val[room[idx]] = vs[a]; used[vs[a]] = 1;
      if (assign(room, idx + 1, used)) return true;
      val[room[idx]] = 0; used[vs[a]] = 0;
    }
    return false;
  }
  function rec() {
    if (++steps > budget) return false;
    var s = -1;
    for (var p = 0; p < N; p++) if (owner[p] < 0) { s = p; break; }
    if (s < 0) return true;
    var sizes = sizeOrder();
    for (var a = 0; a < sizes.length; a++) {
      var k = sizes[a];
      for (var t = 0; t < (k === 1 ? 1 : 3); t++) {
        var room = grow(s, k);
        if (!room) break;
        if (!assign(room, 0, {})) continue;
        for (var b = 0; b < room.length; b++) owner[room[b]] = rooms.length;
        rooms.push(room);
        if (rec()) return true;
        if (steps > budget) return false;
        rooms.pop();
        for (b = 0; b < room.length; b++) { owner[room[b]] = -1; val[room[b]] = 0; }
      }
    }
    return false;
  }
  if (!rec()) return null;
  return { owner: owner, rooms: rooms, sol: val };
}

/* Precomputed geometry for a grid: room list, room size per cell, and "sees" lists by distance. */
function geometry(n, owner) {
  var N = n * n, rooms = [], size = [], i;
  for (i = 0; i < N; i++) { while (rooms.length <= owner[i]) rooms.push([]); rooms[owner[i]].push(i); }
  for (i = 0; i < N; i++) size.push(rooms[owner[i]].length);
  /* line[i] = list of [cell, distance] in the same row or column */
  var line = [];
  for (i = 0; i < N; i++) {
    var r = Math.floor(i / n), c = i % n, l = [];
    for (var k = 0; k < n; k++) {
      if (k !== c) l.push([r * n + k, Math.abs(k - c)]);
      if (k !== r) l.push([k * n + c, Math.abs(k - r)]);
    }
    line.push(l);
  }
  return { n: n, N: N, owner: owner, rooms: rooms, size: size, line: line };
}
function full(G, i) { return ((1 << (G.size[i] + 1)) - 1) & ~1; }

/* Does cell j "see" cell i for value v (same row/column within distance v, or same room)? */
function sees(G, i, j, v) {
  if (G.owner[i] === G.owner[j]) return true;
  var n = G.n, ri = Math.floor(i / n), ci = i % n, rj = Math.floor(j / n), cj = j % n;
  if (ri === rj) return Math.abs(ci - cj) <= v;
  if (ci === cj) return Math.abs(ri - rj) <= v;
  return false;
}

/* Logic solver. cand: array of bitmasks (bit v = value v possible). Modifies cand.
   Returns 'solved', 'stuck' or 'contradiction'. */
function logic(G, cand) {
  var N = G.N, done = [], i, k, changed = true;
  for (i = 0; i < N; i++) done.push(false);
  function elim(j, v) {
    if (cand[j] & (1 << v)) { cand[j] &= ~(1 << v); changed = true; }
  }
  while (changed) {
    changed = false;
    /* place singles and ripple them out */
    for (i = 0; i < N; i++) {
      if (!cand[i]) return 'contradiction';
      if (done[i] || popcount(cand[i]) !== 1) continue;
      done[i] = true; changed = true;
      var v = lowbit(cand[i]), room = G.rooms[G.owner[i]];
      for (k = 0; k < room.length; k++) if (room[k] !== i) elim(room[k], v);
      var l = G.line[i];
      for (k = 0; k < l.length; k++) if (l[k][1] <= v) elim(l[k][0], v);
    }
    if (changed) continue;
    /* hidden singles and pointing eliminations per room */
    for (var rI = 0; rI < G.rooms.length; rI++) {
      var rm = G.rooms[rI];
      for (var val = 1; val <= rm.length; val++) {
        var places = [];
        for (k = 0; k < rm.length; k++) if (cand[rm[k]] & (1 << val)) places.push(rm[k]);
        if (!places.length) return 'contradiction';
        if (places.length === 1) {
          if (cand[places[0]] !== (1 << val)) { cand[places[0]] = 1 << val; changed = true; }
          continue;
        }
        /* cells outside the room that every candidate place would ripple onto cannot hold val */
        var first = G.line[places[0]];
        for (k = 0; k < first.length; k++) {
          var j = first[k][0];
          if (G.owner[j] === rI || !(cand[j] & (1 << val))) continue;
          var all = true;
          for (var q = 0; q < places.length; q++) if (!sees(G, places[q], j, val)) { all = false; break; }
          if (all) elim(j, val);
        }
      }
    }
  }
  for (i = 0; i < N; i++) if (popcount(cand[i]) !== 1) return 'stuck';
  return 'solved';
}

/* Backtracking: counts solutions up to `limit`; if fill is given, a random first solution is copied there.
   Returns -1 if the step budget runs out. */
function count(G, start, limit, fillOut, randomOrder, budget) {
  var N = G.N, cnt = 0, steps = 0, gaveUp = false;
  budget = budget || 2000000;
  function propagate(c) {
    /* naked singles only */
    var stack = [], i, k;
    for (i = 0; i < N; i++) { if (!c[i]) return false; if (popcount(c[i]) === 1) stack.push(i); }
    var placed = [];
    for (i = 0; i < N; i++) placed.push(false);
    while (stack.length) {
      i = stack.pop();
      if (placed[i]) continue;
      placed[i] = true;
      var v = lowbit(c[i]), bit = 1 << v, room = G.rooms[G.owner[i]], l = G.line[i], j;
      for (k = 0; k < room.length; k++) {
        j = room[k]; if (j === i || !(c[j] & bit)) continue;
        c[j] &= ~bit; if (!c[j]) return false; if (popcount(c[j]) === 1) stack.push(j);
      }
      for (k = 0; k < l.length; k++) {
        if (l[k][1] > v) continue;
        j = l[k][0]; if (!(c[j] & bit)) continue;
        c[j] &= ~bit; if (!c[j]) return false; if (popcount(c[j]) === 1) stack.push(j);
      }
    }
    return true;
  }
  function rec(c) {
    if (++steps > budget) { gaveUp = true; return true; }
    if (!propagate(c)) return false;
    var best = -1, bc = 99, i;
    for (i = 0; i < N; i++) { var pc = popcount(c[i]); if (pc > 1 && pc < bc) { bc = pc; best = i; } }
    if (best < 0) {
      cnt++;
      if (fillOut && cnt === 1) for (i = 0; i < N; i++) fillOut[i] = lowbit(c[i]);
      return cnt >= limit;
    }
    var vals = [];
    for (var v = 1; v <= G.size[best]; v++) if (c[best] & (1 << v)) vals.push(v);
    if (randomOrder) shuffle(vals);
    for (var k = 0; k < vals.length; k++) {
      var nc = c.slice(); nc[best] = 1 << vals[k];
      if (rec(nc)) return true;
    }
    return false;
  }
  rec(start.slice());
  return gaveUp ? -1 : cnt;
}

function makePuzzle(n) {
  for (var attempt = 0; ; attempt++) {
    var B = build(n, 3000);
    if (!B || B.rooms.length > ALPHA.length) continue;
    var G = geometry(n, B.owner), N = n * n, i, sol = B.sol;
    /* remove givens while the logic solver still finishes */
    var giv = sol.slice(), order = [];
    for (i = 0; i < N; i++) order.push(i);
    shuffle(order);
    for (var t = 0; t < order.length; t++) {
      var p = order[t], keep = giv[p];
      giv[p] = 0;
      var cand = [];
      for (i = 0; i < N; i++) cand.push(giv[i] ? 1 << giv[i] : full(G, i));
      if (logic(G, cand) !== 'solved') giv[p] = keep;
    }
    var c2 = [];
    for (i = 0; i < N; i++) c2.push(giv[i] ? 1 << giv[i] : full(G, i));
    var uc = count(G, c2, 2, null, false);
    if (uc !== 1) throw new Error('logic solver produced a non-unique puzzle');
    var rs = '', gs = '', ss = '';
    for (i = 0; i < N; i++) { rs += ALPHA.charAt(B.owner[i]); gs += giv[i] ? giv[i] : '.'; ss += sol[i]; }
    return [rs, gs, ss];
  }
}

function main() {
var bank = {}, seen = {};
SIZES.forEach(function (n) {
  bank[n] = [];
  var givTotal = 0;
  while (bank[n].length < COUNT) {
    var pz = makePuzzle(n);
    if (seen[pz[0] + pz[1]] || !/[1-9]/.test(pz[1])) continue; /* skip repeats and puzzles with no givens */
    seen[pz[0] + pz[1]] = 1;
    bank[n].push(pz);
    givTotal += pz[1].replace(/\./g, '').length;
  }
  process.stderr.write(n + 'x' + n + ': ' + bank[n].length + ' puzzles, average givens ' + (givTotal / bank[n].length).toFixed(1) + ' of ' + n * n + '\n');
});

var json = JSON.stringify(bank).replace(/\],\[/g, '],\n[').replace(/":\[\[/g, '":[\n[');
if (args.indexOf('--write') >= 0) {
  var file = path.join(__dirname, '..', 'ripple.html');
  var html = fs.readFileSync(file, 'utf8');
  var a = html.indexOf('/*BANK-START*/'), b = html.indexOf('/*BANK-END*/');
  if (a < 0 || b < a) throw new Error('BANK markers not found in ripple.html');
  html = html.slice(0, a + '/*BANK-START*/'.length) + json + html.slice(b);
  fs.writeFileSync(file, html);
  process.stderr.write('wrote bank into ' + file + '\n');
} else {
  process.stdout.write(json + '\n');
}
}
module.exports = { build: build, geometry: geometry, logic: logic, count: count, full: full, makePuzzle: makePuzzle };
if (require.main === module) main();
