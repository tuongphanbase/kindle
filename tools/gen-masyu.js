// Generates the Masyu puzzle bank for masyu.html.
// Usage: node tools/gen-masyu.js [seed]          -> prints the bank JSON
//        node tools/gen-masyu.js [seed] --write  -> also writes it into masyu.html between the BANK markers
// Method: grow a random hole-free region of "faces" (the squares between four cell centres); its outline is a
// simple loop through cell centres. Put a circle on every cell where one would be valid, check that the clues
// give exactly one loop, then remove circles in random order as long as the solver still proves the loop unique.
// Each puzzle is a string of n*n characters, row by row: '.' empty, 'w' white circle, 'b' black circle.
'use strict';
var fs = require('fs');
var path = require('path');

var OPP = [2, 3, 0, 1]; // directions: 0 up, 1 right, 2 down, 3 left

function geometry(n) {
  var N = n * n, H = n * (n - 1), E = 2 * H, cellE = [], nbr = [], i;
  for (i = 0; i < N * 4; i++) { cellE.push(-1); nbr.push(-1); }
  for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
    var p = r * n + c, e;
    if (c < n - 1) { e = r * (n - 1) + c; cellE[p * 4 + 1] = e; cellE[(p + 1) * 4 + 3] = e; nbr[p * 4 + 1] = p + 1; nbr[(p + 1) * 4 + 3] = p; }
    if (r < n - 1) { e = H + r * n + c; cellE[p * 4 + 2] = e; cellE[(p + n) * 4 + 0] = e; nbr[p * 4 + 2] = p + n; nbr[(p + n) * 4 + 0] = p; }
  }
  return { n: n, N: N, E: E, cellE: cellE, nbr: nbr };
}

// Full rule check of a finished drawing: on[e] = 1 for each segment. clues: array of 0 / 1 (white) / 2 (black).
function isSolution(G, clues, on) {
  var N = G.N, deg = [], p, d, total = 0, start = -1;
  function has(q, dd) { var e = G.cellE[q * 4 + dd]; return e >= 0 && on[e] === 1; }
  for (p = 0; p < N; p++) {
    var k = 0;
    for (d = 0; d < 4; d++) if (has(p, d)) k++;
    if (k !== 0 && k !== 2) return false;
    deg.push(k);
    if (k) { total++; if (start < 0) start = p; }
  }
  if (start < 0) return false;
  // One cycle through every used cell.
  var prev = -1, cur = start, steps = 0;
  do {
    var nx = -1;
    for (d = 0; d < 4; d++) if (has(cur, d) && G.nbr[cur * 4 + d] !== prev) { nx = G.nbr[cur * 4 + d]; break; }
    if (nx < 0) { for (d = 0; d < 4; d++) if (has(cur, d)) nx = G.nbr[cur * 4 + d]; }
    prev = cur; cur = nx; steps++;
  } while (cur !== start && steps <= N);
  if (steps !== total) return false;
  for (p = 0; p < N; p++) {
    if (!clues[p]) continue;
    if (deg[p] !== 2) return false;
    var straight = (has(p, 0) && has(p, 2)) || (has(p, 1) && has(p, 3));
    if (clues[p] === 2) {
      if (straight) return false;
      for (d = 0; d < 4; d++) if (has(p, d) && !has(G.nbr[p * 4 + d], d)) return false;
    } else {
      if (!straight) return false;
      var turns = 0;
      for (d = 0; d < 4; d++) if (has(p, d)) { var q = G.nbr[p * 4 + d]; if (!has(q, d)) turns++; }
      if (!turns) return false;
    }
  }
  return true;
}

// Counts loops up to `limit`. Edge states: 0 unknown, 1 line, 2 no line. Returns { count, sol, aborted }.
function solve(n, clues, limit, maxNodes) {
  var G = geometry(n), N = G.N, E = G.E, cellE = G.cellE, nbr = G.nbr;
  var totalCirc = 0, count = 0, sol = null, sols = [], nodes = 0, aborted = false, st, changed, bad, p;
  for (p = 0; p < N; p++) if (clues[p]) totalCirc++;
  limit = limit || 2; maxNodes = maxNodes || 2000000;

  function get(e) { return e < 0 ? 2 : st[e]; }
  function set(e, v) {
    if (e < 0) { if (v !== 2) bad = true; return; }
    if (st[e] === v) return;
    if (st[e] !== 0) { bad = true; return; }
    st[e] = v; changed = true;
  }
  function local() {
    changed = true;
    while (changed && !bad) {
      changed = false;
      for (var q = 0; q < N && !bad; q++) {
        var on = 0, un = 0, d, e, cl = clues[q];
        for (d = 0; d < 4; d++) { var s = get(cellE[q * 4 + d]); if (s === 1) on++; else if (s === 0) un++; }
        if (on > 2) { bad = true; break; }
        if (on === 2) { if (un) for (d = 0; d < 4; d++) { e = cellE[q * 4 + d]; if (get(e) === 0) set(e, 2); } }
        else if (on === 1) {
          if (!un) { bad = true; break; }
          if (un === 1) for (d = 0; d < 4; d++) { e = cellE[q * 4 + d]; if (get(e) === 0) set(e, 1); }
        } else if (cl) {
          if (un < 2) { bad = true; break; }
          if (un === 2) for (d = 0; d < 4; d++) { e = cellE[q * 4 + d]; if (get(e) === 0) set(e, 1); }
        } else if (un === 1) for (d = 0; d < 4; d++) { e = cellE[q * 4 + d]; if (get(e) === 0) set(e, 2); }
        if (cl === 2) {
          for (d = 0; d < 4; d++) {
            e = cellE[q * 4 + d];
            var m = nbr[q * 4 + d], ext = m < 0 ? -1 : cellE[m * 4 + d];
            if (get(e) === 1) { set(cellE[q * 4 + OPP[d]], 2); set(ext, 1); }
            else if (get(e) === 0 && get(ext) === 2) set(e, 2);
          }
        } else if (cl === 1) {
          for (var ax = 0; ax < 2; ax++) {
            var a0 = ax ? 0 : 1, a1 = ax ? 2 : 3, b0 = ax ? 1 : 0, b1 = ax ? 3 : 2;
            var e1 = cellE[q * 4 + a0], e2 = cellE[q * 4 + a1], s1 = get(e1), s2 = get(e2);
            var m0 = nbr[q * 4 + a0], m1 = nbr[q * 4 + a1];
            var x = m0 < 0 ? -1 : cellE[m0 * 4 + a0], y = m1 < 0 ? -1 : cellE[m1 * 4 + a1];
            if (s1 === 1 || s2 === 1) {
              set(e1, 1); set(e2, 1); set(cellE[q * 4 + b0], 2); set(cellE[q * 4 + b1], 2);
              if (get(x) === 1) set(y, 2);
              if (get(y) === 1) set(x, 2);
            }
            if (s1 === 2 || s2 === 2 || (get(x) === 1 && get(y) === 1)) { set(e1, 2); set(e2, 2); }
          }
        }
      }
    }
    return !bad;
  }
  // Stops loops that close too early; once the loop is closed, everything else is empty.
  function loops() {
    var deg = [], seen = [], endOf = [], plen = [], pcirc = [], T = 0, q, d, e, res = 1;
    for (q = 0; q < N; q++) {
      var k = 0;
      for (d = 0; d < 4; d++) if (get(cellE[q * 4 + d]) === 1) k++;
      deg.push(k); seen.push(0); endOf.push(-1); plen.push(0); pcirc.push(0); T += k;
    }
    T /= 2;
    function walk(s0) {
      var prevE = -1, cur = s0, len = 0, circ = 0;
      while (true) {
        seen[cur] = 1; if (clues[cur]) circ++;
        var ne = -1;
        for (var dd = 0; dd < 4; dd++) { var ee = cellE[cur * 4 + dd]; if (ee >= 0 && ee !== prevE && st[ee] === 1) { ne = dd; break; } }
        if (ne < 0) break;
        prevE = cellE[cur * 4 + ne]; cur = nbr[cur * 4 + ne]; len++;
        if (cur === s0) return { end: cur, len: len, circ: circ };
      }
      return { end: cur, len: len, circ: circ };
    }
    for (q = 0; q < N; q++) if (deg[q] === 1 && !seen[q]) {
      var w = walk(q);
      endOf[q] = w.end; endOf[w.end] = q; plen[q] = plen[w.end] = w.len; pcirc[q] = pcirc[w.end] = w.circ;
    }
    for (q = 0; q < N; q++) if (deg[q] === 2 && !seen[q]) {
      var cyc = walk(q);
      if (cyc.len !== T || cyc.circ !== totalCirc) return 0;
      for (e = 0; e < E; e++) if (st[e] === 0) { st[e] = 2; res = 2; }
      return res;
    }
    for (q = 0; q < N; q++) if (deg[q] === 1) for (d = 1; d < 3; d++) {
      e = cellE[q * 4 + d];
      if (e < 0 || st[e] !== 0) continue;
      var o = nbr[q * 4 + d];
      if (endOf[q] === o && !(plen[q] === T && pcirc[q] === totalCirc)) { st[e] = 2; res = 2; }
    }
    return res;
  }
  function fix() {
    while (true) {
      bad = false;
      if (!local()) return false;
      var r = loops();
      if (r === 0) return false;
      if (r === 1) return true;
    }
  }
  function rec(s) {
    if (count >= limit || aborted) return;
    st = s;
    if (!fix()) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    var best = -1, bestUn = 9, q, d, e;
    for (q = 0; q < N; q++) {
      var on = 0, un = 0, first = -1;
      for (d = 0; d < 4; d++) { e = cellE[q * 4 + d]; var v = get(e); if (v === 1) on++; else if (v === 0) { un++; if (first < 0) first = e; } }
      if (!un) continue;
      var score = on === 1 ? un : (clues[q] ? 4 + un : 9);
      if (score < bestUn) { bestUn = score; best = first; }
    }
    if (best < 0) for (e = 0; e < E; e++) if (st[e] === 0) { best = e; break; }
    if (best < 0) {
      var on2 = [];
      for (e = 0; e < E; e++) on2.push(st[e] === 1 ? 1 : 0);
      if (isSolution(G, clues, on2)) { count++; sols.push(on2); if (!sol) sol = on2; }
      return;
    }
    var a = s.slice(); a[best] = 1; rec(a);
    if (count >= limit || aborted) return;
    var b = s.slice(); b[best] = 2; rec(b);
  }
  var init = [];
  for (var e0 = 0; e0 < E; e0++) init.push(0);
  rec(init);
  return { count: count, sol: sol, sols: sols, aborted: aborted, nodes: nodes };
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Outline of a random hole-free set of faces; returns on[] edges or null.
function randomLoop(n, rnd) {
  var G = geometry(n), m = n - 1, F = m * m, H = n * (n - 1), inR = [], i;
  for (i = 0; i < F; i++) inR.push(0);
  function faceEdges(f) {
    var r = Math.floor(f / m), c = f % m;
    return [r * (n - 1) + c, (r + 1) * (n - 1) + c, H + r * n + c, H + r * n + c + 1];
  }
  function outline() {
    var on = [], e, f, k;
    for (e = 0; e < G.E; e++) on.push(0);
    for (f = 0; f < F; f++) if (inR[f]) { var fe = faceEdges(f); for (k = 0; k < 4; k++) on[fe[k]] ^= 1; }
    return on;
  }
  function simple(on) {
    var deg = [], p, d, total = 0, start = -1;
    for (p = 0; p < G.N; p++) {
      var k = 0;
      for (d = 0; d < 4; d++) { var e = G.cellE[p * 4 + d]; if (e >= 0 && on[e]) k++; }
      if (k !== 0 && k !== 2) return false;
      if (k) { total++; if (start < 0) start = p; }
    }
    var prev = -1, cur = start, steps = 0;
    do {
      var nx = -1;
      for (d = 0; d < 4; d++) { var e2 = G.cellE[cur * 4 + d]; if (e2 >= 0 && on[e2] && G.nbr[cur * 4 + d] !== prev) { nx = G.nbr[cur * 4 + d]; break; } }
      prev = cur; cur = nx; steps++;
    } while (cur !== start && steps <= G.N);
    return steps === total;
  }
  var target = Math.floor(F * (0.35 + 0.35 * rnd())), size = 1, fails = 0;
  inR[Math.floor(rnd() * F)] = 1;
  while (size < target && fails < 400) {
    var cand = [];
    for (i = 0; i < F; i++) {
      if (inR[i]) continue;
      var r = Math.floor(i / m), c = i % m;
      if ((r > 0 && inR[i - m]) || (r < m - 1 && inR[i + m]) || (c > 0 && inR[i - 1]) || (c < m - 1 && inR[i + 1])) cand.push(i);
    }
    if (!cand.length) break;
    var f = cand[Math.floor(rnd() * cand.length)];
    inR[f] = 1;
    if (simple(outline())) size++; else { inR[f] = 0; fails++; }
  }
  var on = outline();
  return simple(on) ? on : null;
}

// Every circle that the loop allows.
function allClues(n, on) {
  var G = geometry(n), clues = [], p, d;
  function has(q, dd) { var e = G.cellE[q * 4 + dd]; return e >= 0 && on[e] === 1; }
  for (p = 0; p < G.N; p++) {
    var k = 0;
    for (d = 0; d < 4; d++) if (has(p, d)) k++;
    var v = 0;
    if (k === 2) {
      var straight = (has(p, 0) && has(p, 2)) || (has(p, 1) && has(p, 3));
      if (straight) {
        for (d = 0; d < 4; d++) if (has(p, d) && !has(G.nbr[p * 4 + d], d)) v = 1;
      } else {
        v = 2;
        for (d = 0; d < 4; d++) if (has(p, d) && !has(G.nbr[p * 4 + d], d)) v = 0;
      }
    }
    clues.push(v);
  }
  return clues;
}

function encode(clues) {
  var s = '';
  for (var i = 0; i < clues.length; i++) s += clues[i] === 2 ? 'b' : (clues[i] === 1 ? 'w' : '.');
  return s;
}
function decode(s) {
  var out = [];
  for (var i = 0; i < s.length; i++) out.push(s.charAt(i) === 'b' ? 2 : (s.charAt(i) === 'w' ? 1 : 0));
  return out;
}

function makePuzzle(n, rnd, maxNodes) {
  while (true) {
    var on = randomLoop(n, rnd);
    if (!on) continue;
    var used = 0, G = geometry(n);
    for (var p = 0; p < G.N; p++) { for (var d = 0; d < 4; d++) { var e = G.cellE[p * 4 + d]; if (e >= 0 && on[e]) { used++; break; } } }
    if (used < G.N * 0.5) continue;
    // If the circles allow other loops, switch to one of them: its circles include all the old ones (and
    // usually more), so a few rounds normally end with circles that fit only one loop.
    var clues = allClues(n, on), first = solve(n, clues, 2, maxNodes), rounds = 0;
    while (first.count > 1 && !first.aborted && rounds < 30) {
      var other = first.sols[0].join('') === on.join('') ? first.sols[1] : first.sols[0];
      if (rnd() < 0.5 && first.sols[1].join('') !== on.join('')) other = first.sols[1];
      on = other; clues = allClues(n, on); first = solve(n, clues, 2, maxNodes); rounds++;
    }
    if (first.count !== 1 || first.aborted) continue;
    var order = [];
    for (p = 0; p < G.N; p++) if (clues[p]) order.push(p);
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    for (i = 0; i < order.length; i++) {
      var tryC = clues.slice();
      tryC[order[i]] = 0;
      var r = solve(n, tryC, 2, maxNodes);
      if (r.count === 1 && !r.aborted) clues = tryC;
    }
    return encode(clues);
  }
}

function main() {
  var args = process.argv.slice(2), seed = 20261218, write = false;
  for (var i = 0; i < args.length; i++) { if (args[i] === '--write') write = true; else seed = parseInt(args[i], 10); }
  var rnd = mulberry32(seed), want = { 6: 25, 8: 25, 10: 25 }, bank = {};
  [6, 8, 10].forEach(function (n) {
    var list = [], seen = {}, t0 = Date.now();
    while (list.length < want[n]) {
      var s = makePuzzle(n, rnd, n === 10 ? 300000 : 1000000);
      if (seen[s]) continue;
      seen[s] = 1; list.push(s);
      process.stderr.write(n + 'x' + n + ' #' + list.length + ' circles ' + s.replace(/\./g, '').length + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)\n');
    }
    bank[n] = list;
  });
  var json = JSON.stringify(bank);
  if (write) {
    var file = path.join(__dirname, '..', 'masyu.html'), html = fs.readFileSync(file, 'utf8');
    var a = html.indexOf('/*BANK-START*/'), b = html.indexOf('/*BANK-END*/');
    if (a < 0 || b < 0) throw new Error('bank markers not found');
    html = html.slice(0, a + 14) + json + html.slice(b);
    fs.writeFileSync(file, html);
    process.stderr.write('wrote bank into masyu.html\n');
  } else process.stdout.write(json + '\n');
}

module.exports = { geometry: geometry, solve: solve, isSolution: isSolution, decode: decode, encode: encode, randomLoop: randomLoop, allClues: allClues };
if (require.main === module) main();
