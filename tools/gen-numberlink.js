// Offline generator for the Numberlink puzzle bank (numberlink.html).
// Rules: join each pair of equal numbers with an orthogonal path; paths never cross or branch,
// and every cell is used. Every puzzle kept has exactly one solution under these rules.
//
// Method: random Hamiltonian path (backbite moves) cut into pieces of length >= 3 whose two
// ends are not adjacent; a solver (solveEdges) counts solutions up to 2. While a second solution exists, a
// piece is split at a cell where the two solutions differ (adding one more pair of numbers).
//
// Usage (from the repo root):
//   node tools/gen-numberlink.js            print the bank JSON
//   node tools/gen-numberlink.js --write    replace the bank inside numberlink.html
//   options: --count 25 --seed 12345
// Also usable as a module: require('./tools/gen-numberlink.js').solve(n, clues, limit)

var SIZES = { 5: { min: 4, max: 6, maxLen: 9 }, 7: { min: 6, max: 10, maxLen: 13 }, 9: { min: 8, max: 14, maxLen: 18 } };
var DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

var seed = 20261218;
function rnd() { // mulberry32
  seed = (seed + 0x6D2B79F5) | 0;
  var t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function ri(k) { return Math.floor(rnd() * k); }

function nbs(n, i) {
  var r = Math.floor(i / n), c = i % n, o = [];
  if (r > 0) o.push(i - n);
  if (c < n - 1) o.push(i + 1);
  if (r < n - 1) o.push(i + n);
  if (c > 0) o.push(i - 1);
  return o;
}
function adj(n, a, b) {
  var ra = Math.floor(a / n), rb = Math.floor(b / n);
  return (ra === rb && Math.abs(a - b) === 1) || (a % n === b % n && Math.abs(ra - rb) === 1);
}

// ---- Random Hamiltonian path by backbite moves ----
function hamPath(n) {
  var p = [], r, c, i;
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) p.push(r * n + (r % 2 ? n - 1 - c : c));
  var steps = n * n * n * 12;
  for (i = 0; i < steps; i++) {
    if (rnd() < 0.5) p.reverse();
    var end = p[p.length - 1], nb = nbs(n, end), x = nb[ri(nb.length)], k = p.indexOf(x);
    if (k === p.length - 2) continue;
    var tail = p.slice(k + 1).reverse();
    p = p.slice(0, k + 1).concat(tail);
  }
  return p;
}

function cutPath(n, p, maxLen) {
  for (var tries = 0; tries < 200; tries++) {
    var pieces = [], at = 0, ok = true;
    while (at < p.length) {
      var left = p.length - at, len = 3 + ri(maxLen - 2);
      if (left - len < 3) len = left;
      if (len > maxLen + 2) { ok = false; break; }
      pieces.push(p.slice(at, at + len));
      at += len;
    }
    if (!ok) continue;
    for (var j = 0; j < pieces.length; j++) if (adj(n, pieces[j][0], pieces[j][pieces[j].length - 1])) ok = false;
    if (ok) return pieces;
  }
  return null;
}

function cluesOf(n, pieces) {
  var cl = [], i;
  for (i = 0; i < n * n; i++) cl.push(0);
  for (i = 0; i < pieces.length; i++) { cl[pieces[i][0]] = i + 1; cl[pieces[i][pieces[i].length - 1]] = i + 1; }
  return cl;
}

// ---- Solver: grow paths from both ends one step at a time, with dead-end and region pruning ----
// clues: array n*n of 0 or label 1..k (each label exactly twice). Returns { count, sols } where
// sols holds up to `limit` solutions, each an array of paths (cell lists from one end to the other).
// Branching: pick the path end with the fewest possible next cells; its next cell in any solution is
// either an empty neighbour or the other end of its own path (join), so branches never overlap.
function solve(n, clues, limit) {
  var N = n * n, grid = clues.slice(), k = 0, i, j;
  for (i = 0; i < N; i++) if (grid[i] > k) k = grid[i];
  var ends = [], done = [], ha = [], hb = [], pa = [], pb = [];
  for (j = 0; j <= k; j++) { ends.push([]); done.push(false); }
  for (i = 0; i < N; i++) if (grid[i]) ends[grid[i]].push(i);
  var NB = [];
  for (i = 0; i < N; i++) NB.push(nbs(n, i));
  ha.push(-1); hb.push(-1); pa.push(null); pb.push(null);
  for (j = 1; j <= k; j++) {
    if (ends[j].length !== 2) throw new Error('label ' + j + ' appears ' + ends[j].length + ' times');
    ha.push(ends[j][0]); hb.push(ends[j][1]); pa.push([ends[j][0]]); pb.push([ends[j][1]]);
  }
  var role = []; // role[cell] = pair whose unfinished path end sits here, else 0
  for (i = 0; i < N; i++) role.push(0);
  var empty = 0;
  for (i = 0; i < N; i++) if (!grid[i]) empty++;
  var count = 0, sols = [], comp = [], stack = [], served = [], mark = [];
  for (i = 0; i < N; i++) { comp.push(-1); served.push(false); mark.push(0); }
  var stamp = 0;

  function feasible() {
    var c, q, p, nc = 0;
    for (c = 0; c < N; c++) role[c] = 0;
    for (p = 1; p <= k; p++) if (!done[p]) { role[ha[p]] = p; role[hb[p]] = p; }
    for (c = 0; c < N; c++) {
      if (grid[c]) continue;
      var m = 0, r1 = 0, mixed = false;
      for (q = 0; q < NB[c].length; q++) {
        var d = NB[c][q];
        if (!grid[d]) m += 2;
        else if (role[d]) { m++; if (r1 && r1 !== role[d]) mixed = true; r1 = role[d]; }
      }
      if (m < 2) return false;
      if (m === 2 && mixed) return false; // only two path ends, of different numbers
    }
    for (c = 0; c < N; c++) comp[c] = -1;
    for (c = 0; c < N; c++) {
      if (grid[c] || comp[c] >= 0) continue;
      comp[c] = nc; served[nc] = false; stack.length = 0; stack.push(c);
      while (stack.length) {
        var x = stack.pop();
        for (q = 0; q < NB[x].length; q++) { var y = NB[x][q]; if (!grid[y] && comp[y] < 0) { comp[y] = nc; stack.push(y); } }
      }
      nc++;
    }
    for (p = 1; p <= k; p++) {
      if (done[p]) continue;
      var any = adj(n, ha[p], hb[p]);
      stamp++;
      for (q = 0; q < NB[ha[p]].length; q++) { var u = NB[ha[p]][q]; if (!grid[u]) mark[comp[u]] = stamp; }
      for (q = 0; q < NB[hb[p]].length; q++) { var v = NB[hb[p]][q]; if (!grid[v] && mark[comp[v]] === stamp) { served[comp[v]] = true; any = true; } }
      if (!any) return false;
    }
    for (c = 0; c < nc; c++) if (!served[c]) return false;
    return true;
  }

  function rec() {
    var p, q, s, bp = -1, bs = 0, bestOpts = null;
    for (p = 1; p <= k; p++) {
      if (done[p]) continue;
      for (s = 0; s < 2; s++) {
        var h = s ? hb[p] : ha[p], other = s ? ha[p] : hb[p], opts = [];
        for (q = 0; q < NB[h].length; q++) { var d = NB[h][q]; if (!grid[d] || d === other) opts.push(d); }
        if (!opts.length) return;
        if (!bestOpts || opts.length < bestOpts.length) { bp = p; bs = s; bestOpts = opts; }
      }
    }
    if (bp < 0) {
      if (empty === 0) {
        count++;
        if (sols.length < limit) {
          var sol = [];
          for (p = 1; p <= k; p++) sol.push(pa[p].concat(pb[p].slice().reverse()));
          sols.push(sol);
        }
      }
      return;
    }
    p = bp;
    var H = bs ? hb : ha, P = bs ? pb : pa, oth = bs ? ha[p] : hb[p];
    for (q = 0; q < bestOpts.length; q++) {
      var to = bestOpts[q], old = H[p];
      if (to === oth) {
        done[p] = true;
        if (feasible()) rec();
        done[p] = false;
      } else {
        grid[to] = p; H[p] = to; P[p].push(to); empty--;
        if (feasible()) rec();
        empty++; P[p].pop(); H[p] = old; grid[to] = 0;
      }
      if (count >= limit) return;
    }
  }
  if (feasible()) rec();
  return { count: count, sols: sols };
}


// Faster solver used while generating (the path-growing solve() above can take many seconds on 9x9).
// Goes square by square and decides the edges to the right and below, so each plain square gets two
// line ends and each number square one; a union-find with undo forbids loops and joining two numbers.
// Returns { count, maps }, where maps[k][cell] is the sorted list of linked neighbours (as linkMap gives).
function solveEdges(n, clues, limit) {
  var N = n * n, parent = [], size = [], label = [], undo = [], left = [], up = [], R = [], D = [], i;
  for (i = 0; i < N; i++) { parent.push(i); size.push(1); label.push(clues[i]); left.push(0); up.push(0); R.push(0); D.push(0); }
  var count = 0, maps = [];
  function find(x) { while (parent[x] !== x) x = parent[x]; return x; }
  function join(x, y) {
    var rx = find(x), ry = find(y), t;
    if (rx === ry) return false;
    if (label[rx] && label[ry] && label[rx] !== label[ry]) return false;
    if (size[rx] < size[ry]) { t = rx; rx = ry; ry = t; }
    undo.push([ry, rx, label[rx]]);
    parent[ry] = rx; size[rx] += size[ry]; if (!label[rx]) label[rx] = label[ry];
    return true;
  }
  function unjoin() { var u = undo.pop(); parent[u[0]] = u[0]; size[u[1]] -= size[u[0]]; label[u[1]] = u[2]; }
  function record() {
    var L = [], j;
    for (j = 0; j < N; j++) L.push([]);
    for (j = 0; j < N; j++) { if (R[j]) { L[j].push(j + 1); L[j + 1].push(j); } if (D[j]) { L[j].push(j + n); L[j + n].push(j); } }
    for (j = 0; j < N; j++) L[j] = L[j].sort(function (a, b) { return a - b; }).join(',');
    maps.push(L);
  }
  function rec(i) {
    if (i === N) { count++; if (maps.length < limit) record(); return count >= limit; }
    var r = Math.floor(i / n), c = i % n, need = (clues[i] ? 1 : 2) - left[i] - up[i], opts = [], k;
    if (need < 0) return false;
    if (need === 0) opts.push([0, 0]);
    else if (need === 1) { if (c < n - 1) opts.push([1, 0]); if (r < n - 1) opts.push([0, 1]); }
    else if (c < n - 1 && r < n - 1) opts.push([1, 1]);
    for (k = 0; k < opts.length; k++) {
      var er = opts[k][0], ed = opts[k][1], joins = 0, ok = true, stop = false;
      if (er) { if (join(i, i + 1)) joins++; else ok = false; }
      if (ok && ed) { if (join(i, i + n)) joins++; else ok = false; }
      if (ok) {
        R[i] = er; D[i] = ed; if (er) left[i + 1] = 1; if (ed) up[i + n] = 1;
        stop = rec(i + 1);
        R[i] = 0; D[i] = 0; if (er) left[i + 1] = 0; if (ed) up[i + n] = 0;
      }
      while (joins--) unjoin();
      if (stop) return true;
    }
    return false;
  }
  rec(0);
  return { count: count, maps: maps };
}

// Map cell -> sorted neighbour links, to compare two solutions.
function linkMap(n, paths) {
  var L = [], i, j;
  for (i = 0; i < n * n; i++) L.push([]);
  for (i = 0; i < paths.length; i++) for (j = 1; j < paths[i].length; j++) {
    L[paths[i][j - 1]].push(paths[i][j]); L[paths[i][j]].push(paths[i][j - 1]);
  }
  for (i = 0; i < L.length; i++) L[i] = L[i].sort(function (a, b) { return a - b; }).join(',');
  return L;
}

function encode(n, clues) {
  // Relabel by first appearance so equivalent puzzles compare equal.
  var map = {}, next = 1, s = '';
  for (var i = 0; i < n * n; i++) {
    if (!clues[i]) { s += '.'; continue; }
    if (!map[clues[i]]) map[clues[i]] = next++;
    s += DIGITS.charAt(map[clues[i]]);
  }
  return s;
}
function transform(n, clues, t) {
  var out = [], r, c;
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
    var rr = r, cc = c, x;
    if (t & 4) { x = rr; rr = cc; cc = x; }
    if (t & 1) rr = n - 1 - rr;
    if (t & 2) cc = n - 1 - cc;
    out[rr * n + cc] = clues[r * n + c];
  }
  return out;
}
function canonical(n, clues) {
  var best = null;
  for (var t = 0; t < 8; t++) { var s = encode(n, transform(n, clues, t)); if (best === null || s < best) best = s; }
  return best;
}

function makePuzzle(n) {
  var cfg = SIZES[n];
  for (var attempt = 0; attempt < 500; attempt++) {
    var pieces = cutPath(n, hamPath(n), cfg.maxLen);
    if (!pieces || pieces.length < cfg.min - 1 || pieces.length > cfg.max) continue;
    for (var round = 0; round < 12; round++) {
      var clues = cluesOf(n, pieces), res = solveEdges(n, clues, 2);
      if (res.count === 1) {
        if (pieces.length < cfg.min || pieces.length > cfg.max) break;
        return { clues: clues, pieces: pieces };
      }
      if (res.count === 0) throw new Error('generator bug: own solution not found');
      // Split a piece at a cell where the other solution differs.
      var A = linkMap(n, pieces), B = res.maps[0], diff = [], i;
      for (i = 0; i < n * n; i++) if (A[i] !== B[i] && !clues[i]) diff.push(i);
      var cands = [];
      for (var pi = 0; pi < pieces.length; pi++) {
        var P = pieces[pi];
        for (var at = 1; at < P.length - 1; at++) {
          if (diff.indexOf(P[at]) < 0) continue;
          var splits = [at, at + 1]; // first piece ends at P[at-1] or at P[at]
          for (var s = 0; s < 2; s++) {
            var x = P.slice(0, splits[s]), y = P.slice(splits[s]);
            if (x.length < 3 || y.length < 3) continue;
            if (adj(n, x[0], x[x.length - 1]) || adj(n, y[0], y[y.length - 1])) continue;
            cands.push([pi, x, y]);
          }
        }
      }
      if (!cands.length) break;
      var pick = cands[ri(cands.length)];
      pieces = pieces.slice(0, pick[0]).concat([pick[1], pick[2]], pieces.slice(pick[0] + 1));
      if (pieces.length > cfg.max) break;
    }
  }
  return null;
}

function buildBank(count) {
  var bank = {}, sizes = [5, 7, 9];
  for (var s = 0; s < sizes.length; s++) {
    var n = sizes[s], list = [], seen = {}, t0 = Date.now();
    while (list.length < count) {
      var pz = makePuzzle(n);
      if (!pz) continue;
      var key = canonical(n, pz.clues);
      if (seen[key]) continue;
      seen[key] = 1;
      list.push(encode(n, pz.clues));
      process.stderr.write(n + 'x' + n + ': ' + list.length + '/' + count + ' (' + pz.pieces.length + ' pairs)\n');
    }
    process.stderr.write(n + 'x' + n + ' done in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');
    bank[n] = list;
  }
  return bank;
}

module.exports = { solve: solve, solveEdges: solveEdges, encode: encode, DIGITS: DIGITS, makePuzzle: makePuzzle, linkMap: linkMap, cutPath: cutPath, hamPath: hamPath, cluesOf: cluesOf };

if (require.main === module) {
  var args = process.argv.slice(2), count = 25, write = false;
  for (var a = 0; a < args.length; a++) {
    if (args[a] === '--write') write = true;
    else if (args[a] === '--count') count = +args[++a];
    else if (args[a] === '--seed') seed = +args[++a];
  }
  var bank = buildBank(count), json = JSON.stringify(bank);
  if (write) {
    var fs = require('fs'), path = require('path'), file = path.join(__dirname, '..', 'numberlink.html');
    var html = fs.readFileSync(file, 'utf8'), A = '/*BANK-START*/', B = '/*BANK-END*/';
    var i0 = html.indexOf(A), i1 = html.indexOf(B);
    if (i0 < 0 || i1 < i0) throw new Error('bank markers not found in ' + file);
    fs.writeFileSync(file, html.slice(0, i0 + A.length) + json + html.slice(i1));
    process.stderr.write('wrote ' + file + '\n');
  } else process.stdout.write(json + '\n');
}
