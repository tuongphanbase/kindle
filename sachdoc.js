/* Book reader for the classic books (sach-*.html). Plain ES5 for old Kindle browsers.
   The page loads its book first (sach-xxx.js sets window.SACH = { id, ten, tacgia, the, nguon, lines }),
   then this script. One page of verses fills the screen; the place you stopped is kept in localStorage
   (key "kg-sach-<id>") and the text size in "kg-sach-co", so the book opens where you left it.
   Turning pages: the Truoc / Sau buttons, a tap on the left or right part of the text, or the arrow keys.
   Lines with six syllables (the "luc" lines of luc bat) are indented, as books print them. */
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
  return { SIZES: SIZES, load: load, save: save, words: words, place: place, lineIndex: lineIndex };
})();

if (typeof document !== 'undefined' && document.getElementById && window.SACH) (function () {
  var B = window.SACH, L = B.lines, n = L.length;
  var KEY = 'kg-sach-' + B.id, SKEY = 'kg-sach-co';
  var box = document.getElementById('trang'), pos = document.getElementById('vitri');
  var at = KS.place(KS.load(KEY), n), shown = 0, back = [];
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

  function draw() {
    var max = room(), i, end;
    box.style.fontSize = size + 'px';
    box.innerHTML = '';
    shown = 0;
    for (i = at; i < n; i++) {
      box.appendChild(row(i));
      shown++;
      if (box.offsetHeight > max && shown > 1) { box.removeChild(box.lastChild); shown--; break; }
    }
    if (at + shown >= n) {
      var het = document.createElement('div');
      het.className = 'het';
      het.appendChild(document.createTextNode('\u2014 H\u1ebft \u2014'));
      box.appendChild(het);
      if (box.offsetHeight > max && shown > 1) { box.removeChild(het); }
    }
    end = at + shown;
    pos.innerHTML = '';
    pos.appendChild(document.createTextNode('C\u00e2u ' + (at + 1) + '\u2013' + end + ' / ' + n));
    document.getElementById('truoc').disabled = at === 0;
    document.getElementById('sau').disabled = end >= n;
    KS.save(KEY, { at: at });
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
  q.setAttribute('placeholder', '1\u2013' + n);
  form.onsubmit = function () {
    go(KS.lineIndex(q.value, n));
    q.value = '';
    if (q.blur) q.blur();
    return false;
  };
  window.onresize = function () { draw(); };
  draw();
})();
