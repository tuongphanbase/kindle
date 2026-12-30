/* Book reader for the classic books (sach-*.html). Plain ES5 for old Kindle browsers.
   The page loads its book first (sach-xxx.js sets window.SACH = { id, ten, tacgia, the, nguon, lines }),
   then this script. One page of verses fills the screen; the place you stopped is kept in localStorage
   (key "kg-sach-<id>") and the text size in "kg-sach-co", so the book opens where you left it.
   Turning pages: the Truoc / Sau buttons, a tap on the left or right part of the text, or the arrow keys.
   Lines with six syllables (the "luc" lines of luc bat) are indented, as books print them.
   A prose book (SACH.kieu === 'vanxuoi', units in SACH.doan, see tools/build-sach.js) is read the same way,
   one unit after another; the place shown is the year, the box goes to a year, and the saved place also keeps
   the year ({ at, n, nam }) so it still fits if the book is rebuilt. Each voice has its own look in black and white. */
var KS = (function () {
  var SIZES = [18, 21, 24, 28];

  function load(k) {
    try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function save(k, v) {
    try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function words(s) {
    var w = String(s).replace(/^\s+|\s+$/g, '').split(/\s+/);
    return w.length === 1 && w[0] === '' ? 0 : w.length;
  }
  /* The saved place, or the start when nothing fits (another book, damaged data). */
  function place(st, n) {
    return st && typeof st.at === 'number' && st.at >= 0 && st.at < n && Math.floor(st.at) === st.at ? st.at : 0;
  }
  /* A line number typed by the reader (1-based) as an index, or -1. */
  function lineIndex(txt, n) {
    var v = parseInt(String(txt).replace(/[^0-9]/g, ''), 10);
    return v >= 1 && v <= n ? v - 1 : -1;
  }
  /* For a prose book: the year of each unit (0 before the first year heading) and the index of each year. */
  function years(units) {
    var y = 0, at = [], first = {}, i, u;
    for (i = 0; i < units.length; i++) {
      u = units[i];
      if (u[0] === 'N') { y = u[3]; if (y > 0 && !(y in first)) first[y] = i; }
      at.push(y);
    }
    return { at: at, first: first };
  }
  /* A year typed by the reader as the index of its heading (or of the next year the book has), or -1. */
  function yearIndex(txt, ys, n) {
    var v = parseInt(String(txt).replace(/[^0-9]/g, ''), 10), best = -1, y;
    if (!(v > 0)) return -1;
    for (y in ys.first) if (ys.first.hasOwnProperty(y) && Number(y) >= v && (best < 0 || ys.first[y] < best)) best = ys.first[y];
    return best < n ? best : -1;
  }
  /* The saved place in a prose book; when the book changed size, the start of the saved year. */
  function placeYear(st, n, ys) {
    if (st && st.n === n) return place(st, n);
    if (st && typeof st.nam === 'number' && st.nam > 0) { var i = yearIndex(String(st.nam), ys, n); if (i >= 0) return i; }
    return 0;
  }
  return { SIZES: SIZES, load: load, save: save, words: words, place: place, lineIndex: lineIndex,
    years: years, yearIndex: yearIndex, placeYear: placeYear };
})();

if (typeof document !== 'undefined' && document.getElementById && window.SACH) (function () {
  var B = window.SACH, VX = B.kieu === 'vanxuoi', L = VX ? B.doan : B.lines, n = L.length;
  var KEY = 'kg-sach-' + B.id, SKEY = 'kg-sach-co';
  var box = document.getElementById('trang'), pos = document.getElementById('vitri');
  var YS = VX ? KS.years(L) : null;
  var at = VX ? KS.placeYear(KS.load(KEY), n, YS) : KS.place(KS.load(KEY), n), shown = 0, back = [];
  var DOI = [], i0, d0 = '';
  if (VX) for (i0 = 0; i0 < n; i0++) { if (L[i0][0] === 'D') d0 = L[i0][1]; DOI.push(d0); }
  var size = KS.load(SKEY);
  if (KS.SIZES.indexOf(size) < 0) size = 21;

  function room() {
    var h = window.innerHeight || document.documentElement.clientHeight || 600;
    var used = 0, ids = ['dau', 'dieukhien', 'chan'], i, el;
    for (i = 0; i < ids.length; i++) { el = document.getElementById(ids[i]); if (el) used += el.offsetHeight; }
    return Math.max(h - used - 48, size * 6);
  }

  function row(i) {
    var d = document.createElement('div'), num = document.createElement('span'), t = document.createElement('span');
    d.className = KS.words(L[i]) === 6 ? 'cau l6' : 'cau';
    num.className = 'so';
    num.appendChild(document.createTextNode((i + 1) % 5 === 0 || i === at ? String(i + 1) : ''));
    t.className = 'chu';
    t.appendChild(document.createTextNode(L[i]));
    d.appendChild(num);
    d.appendChild(t);
    return d;
  }

  var WHO = { H: 'L\u00ea V\u0103n H\u01b0u b\u00e0n', L: 'Ng\u00f4 S\u0129 Li\u00ean b\u00e0n' };
  var LOOK = { G: 'gt', Q: 'quyen', D: 'doi', N: 'nam', T: 'doan tom', C: 'doan', H: 'doan ban lvh', L: 'doan ban nsl', J: 'chuthich' };
  /* One unit of a prose book; top is true for the first unit on the page. */
  function unit(i, top) {
    var u = L[i], d = document.createElement('div'), b;
    d.className = (LOOK[u[0]] || 'doan') + (u[2] ? ' tiep' : '');
    if (WHO[u[0]] && (!u[2] || top)) {
      b = document.createElement('b');
      b.className = 'ai';
      b.appendChild(document.createTextNode(WHO[u[0]] + (u[2] ? ' (ti\u1ebfp)' : '') + ': '));
      d.appendChild(b);
    }
    if (u[0] === 'N' && u[3] > 0) {
      b = document.createElement('b');
      b.appendChild(document.createTextNode(String(u[3])));
      d.appendChild(b);
      d.appendChild(document.createTextNode(u[1] ? ' \u00b7 ' + u[1] : ''));
    } else if (u[0] === 'J') {
      d.appendChild(document.createTextNode('Ch\u00fa: ' + u[1]));
    } else {
      d.appendChild(document.createTextNode(u[1]));
    }
    return d;
  }
  function heading(i) { var k = L[i][0]; return k === 'Q' || k === 'D' || k === 'N'; }
  function where(a, end) {
    var y = YS.at[a];
    return (y > 0 ? 'N\u0103m ' + y : DOI[a] || B.ten) + ' \u00b7 ' + Math.floor(end * 100 / n) + '%';
  }

  function draw() {
    var max = room(), i, end;
    box.style.fontSize = size + 'px';
    box.innerHTML = '';
    shown = 0;
    for (i = at; i < n; i++) {
      box.appendChild(VX ? unit(i, i === at) : row(i));
      shown++;
      if (box.offsetHeight > max && shown > 1) { box.removeChild(box.lastChild); shown--; break; }
    }
    /* A heading is never left alone at the foot of a page. */
    while (VX && shown > 1 && at + shown < n && heading(at + shown - 1)) { box.removeChild(box.lastChild); shown--; }
    if (at + shown >= n) {
      var het = document.createElement('div');
      het.className = 'het';
      het.appendChild(document.createTextNode('\u2014 H\u1ebft \u2014'));
      box.appendChild(het);
      if (box.offsetHeight > max && shown > 1) { box.removeChild(het); }
    }
    end = at + shown;
    pos.innerHTML = '';
    pos.appendChild(document.createTextNode(VX ? where(at, end) : 'C\u00e2u ' + (at + 1) + '\u2013' + end + ' / ' + n));
    document.getElementById('truoc').disabled = at === 0;
    document.getElementById('sau').disabled = end >= n;
    KS.save(KEY, VX ? { at: at, n: n, nam: YS.at[at] } : { at: at });
  }

  function next() {
    if (at + shown >= n) return;
    back.push(at);
    at += shown;
    draw();
  }
  function prev() {
    if (at === 0) return;
    at = back.length ? back.pop() : Math.max(0, at - Math.max(shown, 1));
    draw();
  }
  function go(i) {
    if (i < 0) return;
    back = [];
    at = i;
    draw();
  }

  document.getElementById('truoc').onclick = prev;
  document.getElementById('sau').onclick = next;
  /* A tap on the left third of the text goes back, anywhere else goes on. */
  box.onclick = function (e) {
    e = e || window.event;
    var x = e.clientX, w = box.offsetWidth || 1, r = box.getBoundingClientRect ? box.getBoundingClientRect().left : 0;
    if (typeof x === 'number' && x - r < w / 3) prev(); else next();
  };
  document.onkeydown = function (e) {
    e = e || window.event;
    var k = e.keyCode;
    if (e.target && e.target.tagName === 'INPUT') return true;
    if (k === 37 || k === 33) { prev(); return false; }
    if (k === 39 || k === 34 || k === 32) { next(); return false; }
    return true;
  };
  document.getElementById('nho').onclick = function () {
    var i = KS.SIZES.indexOf(size);
    if (i > 0) { size = KS.SIZES[i - 1]; KS.save(SKEY, size); back = []; draw(); }
  };
  document.getElementById('to').onclick = function () {
    var i = KS.SIZES.indexOf(size);
    if (i < KS.SIZES.length - 1) { size = KS.SIZES[i + 1]; KS.save(SKEY, size); back = []; draw(); }
  };
  document.getElementById('dau-sach').onclick = function () { go(0); };
  var form = document.getElementById('den'), q = document.getElementById('so-cau');
  q.setAttribute('placeholder', VX && B.nam ? B.nam[0] + '\u2013' + B.nam[1] : '1\u2013' + n);
  form.onsubmit = function () {
    go(VX ? KS.yearIndex(q.value, YS, n) : KS.lineIndex(q.value, n));
    q.value = '';
    if (q.blur) q.blur();
    return false;
  };
  window.onresize = function () { draw(); };
  draw();
})();
