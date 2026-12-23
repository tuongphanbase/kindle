/* Daily puzzle (caudongay.html). Plain ES5, no other file needed.
   One puzzle a day, the same on every device: the date picks the game and the size, and seeds the
   random numbers that the game's own generator uses, so no puzzle is stored anywhere.
   - caudongay.html shows today's puzzle, the streak and a calendar (KD.home).
   - The puzzle pages in KD.GAMES load this file after common.js. Opened as page.html#ngay-2026-12-23
     they play that day's puzzle; opened without it nothing below changes them.
   - A page calls KG.solved() when its puzzle is solved (a no-op in common.js outside daily play).
   - The home page only shows one line about today, in #ngay-desc.
   The day changes at midnight in Vietnam (UTC+7) whatever time zone the device is set to.
   Changing KD.GAMES or a game's generator changes which puzzle a day has. Boards already started and
   the streak are kept, since both are saved by date. */
var KD = {};
KD.TZ = 7;
KD.START = '2026-12-01';
KD.KEY = 'kg-ngay';
KD.KEEP = 40; /* days to keep a started board */

/* file, name, [size on easy, medium, hard days], those sizes in words, the rule in one line.
   Number, shading and line puzzles take turns. The list length must not be a multiple of 7, so every
   game gets easy, medium and hard days in turn. */
KD.GAMES = [
  ['sudoku', 'Sudoku', ['e', 'm', 'h'], ['9×9', '9×9', '9×9'], 'Mỗi hàng, cột và ô 3×3 có đủ số 1 đến 9.'],
  ['tents', 'Tents', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Dựng một lều cạnh mỗi cây, các lều không chạm nhau.'],
  ['numberlink', 'Numberlink', ['5', '7', '9'], ['5×5', '7×7', '9×9'], 'Nối từng cặp số, đường không cắt nhau và phủ kín bảng.'],
  ['kenken', 'KenKen', ['4', '5', '6'], ['4×4', '5×5', '6×6'], 'Điền số sao cho mỗi khung ra đúng kết quả phép tính.'],
  ['nonogram', 'Nonogram', ['5', '8', '10'], ['5×5', '8×8', '10×10'], 'Tô ô theo các dãy số ở đầu hàng và đầu cột.'],
  ['takuzu', 'Takuzu', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Điền 0 và 1, không quá hai số giống nhau liền nhau.'],
  ['shikaku', 'Shikaku', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Cắt bảng thành hình chữ nhật, mỗi hình có đúng số ô ghi trong đó.'],
  ['futoshiki', 'Futoshiki', ['4', '5', '6'], ['4×4', '5×5', '6×6'], 'Điền số theo các dấu lớn hơn, nhỏ hơn.'],
  ['aquarium', 'Aquarium', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Đổ nước vào bể cho đúng số ô ở mỗi hàng và cột.'],
  ['kakuro', 'Kakuro', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Ô chữ bằng số: mỗi dãy cộng lại đúng tổng cho trước.'],
  ['noidao', 'Nối Đảo', ['7', '9', '11'], ['7×7', '9×9', '11×11'], 'Bắc cầu nối các đảo, mỗi đảo đủ số cầu ghi trên đó.'],
  ['starbattle', 'Star Battle', ['5', '6', '8'], ['5×5', '6×6', '8×8'], 'Mỗi hàng, cột và vùng có một ngôi sao, sao không chạm nhau.'],
  ['suguru', 'Suguru', ['6', '7', '8'], ['6×6', '7×7', '8×8'], 'Mỗi vùng điền từ 1 đến số ô của vùng, số giống nhau không chạm nhau.'],
  ['mosaic', 'Mosaic', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Mỗi số cho biết có bao nhiêu ô đen quanh nó.'],
  ['masyu', 'Masyu', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Vẽ một vòng khép kín đi qua mọi viên ngọc.'],
  ['hitori', 'Hitori', ['5', '6', '8'], ['5×5', '6×6', '8×8'], 'Tô đen các số bị lặp trong hàng và cột.'],
  ['akari', 'Akari', ['7', '10', '12'], ['7×7', '10×10', '12×12'], 'Đặt đèn chiếu sáng cả bảng, đèn không chiếu vào nhau.'],
  ['ripple', 'Ripple Effect', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Điền số vào các phòng, số càng lớn càng phải cách xa nhau.'],
  ['norinori', 'Norinori', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Mỗi vùng tô hai ô, các ô đen đi thành từng cặp.'],
  ['killer', 'Killer Sudoku', ['e', 'm', 'h'], ['9×9', '9×9', '9×9'], 'Sudoku có thêm tổng của từng khung.'],
  ['kurodoko', 'Kurodoko', ['5', '7', '9'], ['5×5', '7×7', '9×9'], 'Mỗi số cho biết từ đó nhìn thấy bao nhiêu ô trắng.'],
  ['heyawake', 'Heyawake', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Tô đen đủ số ô của mỗi phòng, ô đen không chạm nhau.'],
  ['fillomino', 'Fillomino', ['5', '6', '8'], ['5×5', '6×6', '8×8'], 'Chia bảng thành nhóm, số trong nhóm bằng số ô của nhóm.'],
  ['lits', 'LITS', ['6', '8', '10'], ['6×6', '8×8', '10×10'], 'Mỗi vùng tô một khối bốn ô hình L, I, T hoặc S.'],
  ['nurikabe', 'Nurikabe', ['5', '7', '9'], ['5×5', '7×7', '9×9'], 'Tô biển đen quanh các đảo trắng có số.']
];
KD.LEVELS = ['Dễ', 'Vừa', 'Khó'];
KD.WEEK = [2, 0, 0, 1, 1, 1, 2]; /* Sunday first: Mon-Tue easy, Wed-Fri medium, weekend hard */
KD.WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/* ---- Days: a day is a whole number, days since 1970-01-01. ---- */
KD.now = function () { return new Date().getTime(); };
KD.today = function () { return Math.floor((KD.now() + KD.TZ * 3600000) / 86400000); };
KD.two = function (n) { return (n < 10 ? '0' : '') + n; };
KD.parts = function (day) {
  var d = new Date(day * 86400000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay() };
};
KD.fromParts = function (y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
KD.iso = function (day) { var p = KD.parts(day); return p.y + '-' + KD.two(p.m) + '-' + KD.two(p.d); };
KD.parse = function (s) {
  var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), day;
  if (!m) return null;
  day = KD.fromParts(+m[1], +m[2], +m[3]);
  return KD.iso(day) === s ? day : null;
};
KD.first = function () { return KD.parse(KD.START); };
KD.short = function (day) { var p = KD.parts(day); return p.d + '/' + p.m; };

/* What is played on a day. */
KD.puzzle = function (day) {
  var n = KD.GAMES.length, g = KD.GAMES[(((day - KD.first()) % n) + n) % n], lv = KD.WEEK[KD.parts(day).w];
  return { file: g[0], name: g[1], level: g[2][lv], size: g[3][lv], hard: KD.LEVELS[lv], rule: g[4],
    href: g[0] + '.html#ngay-' + KD.iso(day) };
};

/* Repeatable random numbers (Park-Miller): whole numbers below 2^53, so every browser gets the same ones. */
KD.random = function (seedText) {
  var s = 7, i;
  for (i = 0; i < seedText.length; i++) s = (s * 131 + seedText.charCodeAt(i)) % 2147483647;
  if (!s) s = 1;
  function next() { s = s * 48271 % 2147483647; return (s - 1) / 2147483646; }
  for (i = 0; i < 10; i++) next();
  return next;
};

/* ---- Saved on the device: { done: { '2026-12-23': 1 } }; 1 = solved that day, 2 = solved later. ---- */
KD.read = function (key) {
  try { var v = window.localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
};
KD.write = function (key, v) {
  try { window.localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; }
};
KD.done = function () { var v = KD.read(KD.KEY); return v && v.done ? v.done : {}; };
KD.record = function (day) {
  var done = KD.done(), k = KD.iso(day);
  if (done[k]) return;
  done[k] = day === KD.today() ? 1 : 2;
  KD.write(KD.KEY, { done: done });
};
/* Streak: days in a row solved on the day itself, up to today, or up to yesterday while today is still open. */
KD.stats = function (done, today) {
  var out = { now: 0, best: 0, total: 0 }, days = [], k, d, run = 0, prev = null, i;
  for (k in done) if (done.hasOwnProperty(k)) {
    out.total++;
    if (done[k] === 1 && KD.parse(k) !== null) days.push(KD.parse(k));
  }
  days.sort(function (a, b) { return a - b; });
  for (i = 0; i < days.length; i++) {
    run = prev !== null && days[i] === prev + 1 ? run + 1 : 1;
    prev = days[i];
    if (run > out.best) out.best = run;
  }
  d = done[KD.iso(today)] === 1 ? today : today - 1;
  while (done[KD.iso(d)] === 1) { out.now++; d--; }
  return out;
};
KD.prune = function (today) {
  try {
    var ls = window.localStorage, old = [], i, k, d;
    for (i = 0; i < ls.length; i++) {
      k = ls.key(i);
      if (k.indexOf(KD.KEY + '-') !== 0) continue;
      d = KD.parse(k.slice(KD.KEY.length + 1));
      if (d !== null && d < today - KD.KEEP) old.push(k);
    }
    for (i = 0; i < old.length; i++) ls.removeItem(old[i]);
  } catch (e) {}
};

KD.set = function (el, txt) { el.innerHTML = ''; el.appendChild(document.createTextNode(txt)); };

/* ---- A puzzle page opened for a day ---- */
KD.play = function (day) {
  var pz = KD.puzzle(day), key = KD.KEY + '-' + KD.iso(day), shown = false;
  /* The page makes a puzzle only when nothing is saved for the day; its own free-play save is left alone. */
  Math.random = KD.random(KD.iso(day) + ' ' + pz.file);
  KG.load = function () { return KD.read(key) || { level: pz.level, size: pz.level }; };
  KG.save = function (k, v) { KD.write(key, v); };

  function hide(id) { var el = document.getElementById(id); if (el) el.style.display = 'none'; }
  hide('levels'); hide('sizes'); hide('newBtn');
  var links = document.getElementsByTagName('a'), spans = document.getElementsByTagName('span'), i;
  for (i = 0; i < links.length; i++) if (links[i].getAttribute('href') === 'index.html') {
    links[i].setAttribute('href', 'caudongay.html');
    KD.set(links[i], '← Câu đố');
  }
  for (i = 0; i < spans.length; i++) if (spans[i].className === 'title') KD.set(spans[i], pz.name + ' · ' + KD.short(day));

  function panel() {
    var st = document.getElementById('status'), box, a, done = KD.done(), s = KD.stats(done, KD.today());
    if (shown || !st || !st.parentNode) return;
    shown = true;
    box = document.createElement('div');
    box.className = 'controls';
    box.id = 'ngay-xong';
    box.style.cssText = 'border:3px solid #000;padding:8px;font-size:18px;max-width:520px;margin:6px auto';
    a = document.createElement('div');
    a.style.fontWeight = 'bold';
    KD.set(a, done[KD.iso(day)] === 1 ? 'Xong câu ngày ' + KD.short(day) + '! Chuỗi: ' + s.now + ' ngày.'
      : 'Đã giải bù câu ngày ' + KD.short(day) + '. Giải bù không tính vào chuỗi.');
    box.appendChild(a);
    a = document.createElement('a');
    a.href = 'caudongay.html';
    a.style.cssText = 'display:inline-block;padding:10px 14px;margin-top:6px;border:2px solid #000;text-decoration:none';
    KD.set(a, 'Về trang câu đố');
    box.appendChild(a);
    st.parentNode.insertBefore(box, st.nextSibling);
  }
  KG.solved = function () { KD.record(day); panel(); };
};

/* ---- caudongay.html ---- */
KD.home = function () {
  var $ = function (id) { return document.getElementById(id); }, today = KD.today(), view = KD.parts(today);
  KD.prune(today);

  function cell(day, p, done) {
    var v = done[KD.iso(day)], cls = 'd', mark = '';
    if (day === today) cls += ' now';
    if (v === 1) { cls += ' ok'; mark = '✓'; }
    else if (v === 2) { cls += ' late'; mark = '✓'; }
    var inner = '<span class="n">' + p + '</span><span class="m">' + (mark || '&nbsp;') + '</span>';
    if (day > today || day < KD.first()) return '<td class="off">' + '<span class="n">' + p + '</span></td>';
    return '<td class="' + cls + '"><a href="' + KD.puzzle(day).href + '">' + inner + '</a></td>';
  }
  function calendar(done) {
    var first = KD.fromParts(view.y, view.m, 1), next = view.m === 12 ? KD.fromParts(view.y + 1, 1, 1) : KD.fromParts(view.y, view.m + 1, 1);
    var lead = (KD.parts(first).w + 6) % 7, h = ['<table class="cal"><tr>'], i, names = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], tp = KD.parts(today), sp = KD.parts(KD.first());
    for (i = 0; i < 7; i++) h.push('<th>' + names[i] + '</th>');
    h.push('</tr><tr>');
    for (i = 0; i < lead; i++) h.push('<td class="off"></td>');
    for (i = first; i < next; i++) {
      if (i > first && (i - first + lead) % 7 === 0) h.push('</tr><tr>');
      h.push(cell(i, i - first + 1, done));
    }
    for (i = (next - first + lead) % 7; i > 0 && i < 7; i++) h.push('<td class="off"></td>');
    h.push('</tr></table>');
    $('lich').innerHTML = h.join('');
    KD.set($('thang'), 'Tháng ' + view.m + '/' + view.y);
    $('truoc').disabled = view.y * 12 + view.m <= sp.y * 12 + sp.m;
    $('sau').disabled = view.y * 12 + view.m >= tp.y * 12 + tp.m;
  }
  function render() {
    var done = KD.done(), pz = KD.puzzle(today), p = KD.parts(today), s = KD.stats(done, today), v = done[KD.iso(today)], next = KD.puzzle(today + 1);
    KD.set($('ngay'), KD.WEEKDAYS[p.w] + ', ' + p.d + '/' + p.m + '/' + p.y);
    KD.set($('ten'), pz.name);
    KD.set($('co'), pz.size + ' · ' + pz.hard);
    KD.set($('luat'), pz.rule);
    $('choi').setAttribute('href', pz.href);
    KD.set($('choi'), v ? 'Đã giải xong ✓ Xem lại' : (KD.read(KD.KEY + '-' + KD.iso(today)) ? 'Giải tiếp' : 'Bắt đầu'));
    KD.set($('mai'), 'Ngày mai: ' + next.name + ', ' + next.size + ' · ' + next.hard);
    KD.set($('chuoi'), String(s.now)); KD.set($('dai'), String(s.best)); KD.set($('tong'), String(s.total));
    KD.set($('nhac'), v ? '' : (s.now ? 'Giải trước nửa đêm để giữ chuỗi ' + s.now + ' ngày.' : 'Giải câu hôm nay để bắt đầu một chuỗi mới.'));
    calendar(done);
  }
  function move(k) {
    var m = view.y * 12 + view.m - 1 + k;
    view = { y: Math.floor(m / 12), m: m % 12 + 1 };
    render();
  }
  $('truoc').onclick = function () { move(-1); };
  $('sau').onclick = function () { move(1); };
  function newDay() {
    if (KD.today() === today) return;
    today = KD.today(); view = KD.parts(today); render();
  }
  /* A Kindle left on this page overnight shows the new puzzle by itself, with one redraw. */
  setInterval(newDay, 60000);
  window.onpageshow = function (e) { if (e && e.persisted) { today = KD.today(); render(); } };
  if (!KD.write(KD.KEY + 'thu', 1)) $('luu').style.display = 'block';
  else try { window.localStorage.removeItem(KD.KEY + 'thu'); } catch (e) {}
  render();
};

(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  var m = /^#ngay-(\d{4}-\d\d-\d\d)$/.exec(window.location.hash || ''), day = m ? KD.parse(m[1]) : null, el, s, v;
  if (typeof KG !== 'undefined') {
    /* The puzzle of a day still to come, or another game's day, is not played: the page opens as usual. */
    if (day !== null && day <= KD.today() && day >= KD.first() &&
      (window.location.pathname || '').indexOf('/' + KD.puzzle(day).file + '.html') >= 0) KD.play(day);
    window.onhashchange = function () { window.location.reload(); };
    return;
  }
  el = document.getElementById('ngay-desc');
  if (el) {
    v = KD.done()[KD.iso(KD.today())];
    s = KD.stats(KD.done(), KD.today());
    KD.set(el, 'Hôm nay: ' + KD.puzzle(KD.today()).name + (v ? ' ✓' : '') + (s.now ? ' · chuỗi ' + s.now + ' ngày' : ''));
  }
})();
