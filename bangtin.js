/* Bang tin (news board) for the Kindle: gold, exchange rates, stocks and air quality from the emailer bots.
   Plain ES5, XMLHttpRequest only. Nothing here is made up or guessed: a figure that cannot be read is
   reported as missing, and every section shows the time its bot read the figures.

   Where the data comes from (all public files written by the bots):
   - emailer-dashboard/data/summary.json: gold, exchange rates, stocks, air quality;
   - vn-stock-price-emailer/index_history.csv: VN-Index, HNX-Index, UPCOM-Index;
   - air-quality-emailer/docs/latest.json: the AQI at the time the bot ran, and the day's peak.
   The last two are extras: without them the page falls back to what summary.json has.

   The page itself is saved for offline use, the data never is: each load asks the network, and the last
   good answer is kept in localStorage only to be shown with a "no connection" notice. */
var BT = {};
(function () {
  var RAW = 'https://raw.githubusercontent.com/tuongphanbase/';
  BT.KEY = 'kg-bangtin';
  BT.URLS = {
    // raw.githubusercontent.com is always the newest commit; the site copy may lag, so it is the spare.
    summary: [RAW + 'emailer-dashboard/main/data/summary.json', '../emailer-dashboard/data/summary.json'],
    index: [RAW + 'vn-stock-price-emailer/main/index_history.csv'],
    air: [RAW + 'air-quality-emailer/main/docs/latest.json']
  };
  var HOUR = 3600000, DAY = 24 * HOUR;
  BT.OLD_BOARD = 12 * HOUR;   // summary.json is rebuilt every 3 hours, in practice up to 9 hours apart
  BT.OLD_RATES = DAY;
  BT.OLD_STOCKS = 4 * DAY;    // Friday's session is still the latest one on Monday morning
  var LEVELS = [[50, 'Tốt'], [100, 'Trung bình'], [150, 'Kém'], [200, 'Xấu'], [300, 'Rất xấu'], [1e9, 'Nguy hại']];
  var DAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  /* ---- Time. Vietnam is UTC+7 all year; a Kindle is often set to another zone, so its zone is never used. ---- */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  /* "2026-12-23T06:32:09+00:00" (a zone is given) or "2026-12-23 09:59" / "2026-12-23" (Vietnam time) -> ms */
  BT.time = function (s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?\s*(Z|[+-]\d\d:?\d\d)?$/.exec(String(s || ''));
    if (!m) return null;
    var t = Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if (m[7] === 'Z') return t;
    if (!m[7]) return t - 7 * HOUR;
    var z = m[7].replace(':', ''), off = (+z.substr(1, 2)) * 60 + (+z.substr(3, 2));
    return t - (z.charAt(0) === '-' ? -1 : 1) * off * 60000;
  };
  BT.vnDate = function (ms) {
    var d = new Date(ms + 7 * HOUR);
    return d.getUTCFullYear() + '-' + two(d.getUTCMonth() + 1) + '-' + two(d.getUTCDate());
  };
  function dm(ms) { var p = BT.vnDate(ms).split('-'); return p[2] + '/' + p[1]; }
  BT.clock = function (ms) {
    var d = new Date(ms + 7 * HOUR);
    return two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + ' ngày ' + dm(ms);
  };
  BT.longDay = function (ms) {
    var d = new Date(ms + 7 * HOUR);
    return DAYS[d.getUTCDay()] + ', ' + d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
  };

  /* ---- Âm lịch: today's lunar date and the days left to Tết, worked out on the device (amlich.js) ---- */
  function lunarDay(n) { return n <= 10 ? 'mùng ' + n : String(n); }
  function lunarMonth(n) { return n === 1 ? 'Giêng' : (n === 12 ? 'Chạp' : String(n)); }
  /* ms -> ['Âm lịch: 16 tháng 11 năm Bính Ngọ', 'Còn 44 ngày đến Tết Đinh Mùi (Thứ Bảy, 6/2/2027)'] */
  BT.lunar = function (ms) {
    var p = BT.vnDate(ms).split('-'), y = +p[0], m = +p[1], d = +p[2], L = AL.fromSolar(d, m, y), next, tet, left, wd;
    var first = 'Âm lịch: ' + lunarDay(L.day) + ' tháng ' + lunarMonth(L.month) + (L.leap ? ' nhuận' : '') + ' năm ' + AL.yearName(L.year);
    if (L.month === 1 && !L.leap && L.day <= 3) return [first, 'Hôm nay là mùng ' + L.day + ' Tết ' + AL.yearName(L.year) + '.'];
    next = L.year + 1;
    tet = AL.tet(next);
    left = AL.days({ d: d, m: m, y: y }, tet);
    wd = DAYS[new Date(Date.UTC(tet.y, tet.m - 1, tet.d)).getUTCDay()];
    return [first, (left === 1 ? 'Mai là Tết ' + AL.yearName(next) : 'Còn ' + left + ' ngày đến Tết ' + AL.yearName(next)) +
      ' (' + wd + ', ' + tet.d + '/' + tet.m + '/' + tet.y + ').'];
  };

  /* ---- Numbers, the way the emails write them: 26.071,88 ---- */
  BT.num = function (v, dec) {
    var s = Math.abs(v).toFixed(dec || 0).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+$)/g, '.');
    var out = s.join(',');
    return (v < 0 && /[1-9]/.test(out) ? '\u2212' : '') + out;
  };
  BT.pct = function (v) {
    if (typeof v !== 'number' || !isFinite(v)) return '';
    var t = BT.num(v, 2);
    if (!/[1-9]/.test(t)) return '0%';
    return (v > 0 ? '+' : '') + t + '%';
  };
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  BT.level = function (aqi) {
    for (var i = 0; i < LEVELS.length; i++) if (aqi <= LEVELS[i][0]) return LEVELS[i][1];
  };

  /* ---- Turn the bots' files into the few rows the page shows ---- */
  function section(sum, id) {
    var all = (sum && sum.sections) || [];
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].id === id) return all[i].ok === false ? null : all[i];
    return null;
  }
  function block(sec, type) {
    var b = (sec && sec.blocks) || [];
    for (var i = 0; i < b.length; i++) if (b[i] && b[i].type === type) return b[i];
    return null;
  }
  function tiles(sec, unit) {
    var items = (block(sec, 'tiles') || {}).items || [], out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !isNum(it.value)) continue;
      out.push({ n: String(it.label), v: BT.num(it.value, unit === 'rate' && it.value < 100000 ? 2 : 0),
        d: BT.pct(it.change_pct) });
    }
    return out;
  }

  BT.indices = function (csv) {
    var by = {}, names = [], lines = String(csv || '').split(/\r?\n/), i;
    for (i = 1; i < lines.length; i++) {
      var p = lines[i].split(',');
      if (p.length < 3 || !/^\d{4}-\d\d-\d\d$/.test(p[0]) || !(parseFloat(p[2]) > 0)) continue;
      if (!by[p[1]]) { by[p[1]] = {}; names.push(p[1]); }
      by[p[1]][p[0]] = parseFloat(p[2]);
    }
    var out = [];
    for (i = 0; i < names.length; i++) {
      var days = [], k;
      for (k in by[names[i]]) if (by[names[i]].hasOwnProperty(k)) days.push(k);
      days.sort();
      var last = days[days.length - 1], v = by[names[i]][last], b = days.length > 1 ? by[names[i]][days[days.length - 2]] : null;
      out.push({ n: names[i], v: BT.num(v, 2), d: b ? BT.pct((v - b) / b * 100) : '', day: last });
    }
    // An index the bot stopped reading keeps its last row in the file: leave it out.
    var newest = '';
    for (i = 0; i < out.length; i++) if (out[i].day > newest) newest = out[i].day;
    var cur = [];
    for (i = 0; i < out.length; i++) if (out[i].day === newest) cur.push(out[i]);
    return cur;
  };

  function goldPart(sum) {
    var sec = section(sum, 'gold'), t = block(sec, 'table'), rows = [], i;
    var src = (t && t.rows) || [];
    for (i = 0; i < src.length; i++) {
      if (!src[i] || !isNum(src[i][1])) continue;
      var tr = src[i][1] / 1000000;
      rows.push({ n: String(src[i][0]), v: BT.num(tr, 2).replace(/,?0+$/, ''), u: 'triệu', d: BT.pct(src[i][2]) });
    }
    return rows.length ? { rows: rows, asOf: sec.as_of } : null;
  }
  function airPart(sum, air) {
    var sec = section(sum, 'air'), items = (block(sec, 'tiles') || {}).items || [], rows = [], i;
    var fromBot = air && BT.time(air.updated_at) !== null && air.cities instanceof Array ? air.cities : [];
    var botDay = '';
    for (i = 0; i < fromBot.length; i++) {
      var c = fromBot[i], t = BT.time(c && c.time);
      if (!c || !isNum(c.aqi) || t === null) continue;
      botDay = BT.vnDate(t);
      rows.push({ n: String(c.name), aqi: Math.round(c.aqi), at: c.time,
        peak: isNum(c.peak) ? Math.round(c.peak) : null, peakAt: c.peak_time });
    }
    // Use the bot's own file unless summary.json already has a later day.
    if (rows.length && !(sec && String(sec.as_of).substr(0, 10) > botDay)) return { rows: rows, asOf: rows[0].at, now: true };
    rows = [];
    for (i = 0; i < items.length; i++) {
      if (items[i] && isNum(items[i].value)) rows.push({ n: String(items[i].label), aqi: Math.round(items[i].value) });
    }
    return rows.length ? { rows: rows, asOf: sec.as_of, now: false } : null;
  }

  /* d = { summary: object, index: csv text or null, air: object or null } -> the small model that is drawn and saved */
  BT.model = function (d) {
    var s = d.summary, m = { made: s.generated_at };
    m.gold = goldPart(s);
    var cur = section(s, 'currency'), rates = tiles(cur, 'rate');
    m.rates = rates.length ? { rows: rates, asOf: cur.as_of } : null;
    var st = section(s, 'stocks'), stocks = tiles(st, 'price'), ix = BT.indices(d.index);
    m.stocks = stocks.length || ix.length ? { rows: stocks, asOf: stocks.length ? st.as_of : null, ix: ix } : null;
    m.air = airPart(s, d.air);
    return m;
  };
  BT.valid = function (s) { return !!s && s.sections instanceof Array && BT.time(s.generated_at) !== null; };

  /* ---- Drawing ---- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function row(r) {
    return '<tr><td class="n">' + esc(r.n) + '</td><td class="v">' + esc(r.v) + (r.u ? ' <small>' + esc(r.u) + '</small>' : '') +
      '</td><td class="d">' + esc(r.d) + '</td></tr>';
  }
  function table(rows, max) {
    var h = '<table class="t">';
    for (var i = 0; i < rows.length && i < max; i++) h += row(rows[i]);
    return h + '</table>';
  }
  function none(what) { return '<div class="none">Chưa đọc được ' + what + '. Bấm Làm mới để thử lại.</div>'; }
  function asOf(text, old) {
    return '<div class="asof">' + (old ? '<span class="old">SỐ CŨ</span>' : '') + esc(text) + '</div>';
  }
  function daysApart(a, b) { return Math.round((BT.time(a) - BT.time(b)) / DAY); }

  BT.board = function (m, now, full) {
    var h = '', today = BT.vnDate(now), t, i, few = full ? 99 : 4;

    h += '<h2>Giá vàng</h2>';
    if (m.gold) {
      t = BT.time(m.gold.asOf);
      h += asOf('Giá bán một lượng, ngày ' + (t === null ? '?' : dm(t)) + '. Thay đổi so với hôm trước.',
        t !== null && daysApart(today, BT.vnDate(t)) >= 2);
      h += table(m.gold.rows, few);
    } else h += none('giá vàng');

    h += '<h2>Tỷ giá</h2>';
    if (m.rates) {
      t = BT.time(m.rates.asOf);
      h += asOf('Đồng Việt Nam, lúc ' + (t === null ? '?' : BT.clock(t)) + '. Thay đổi trong 24 giờ.', t !== null && now - t > BT.OLD_RATES);
      h += table(m.rates.rows, few);
    } else h += none('tỷ giá');

    h += '<h2>Chứng khoán</h2>';
    if (m.stocks) {
      if (m.stocks.ix.length) {
        t = BT.time(m.stocks.ix[0].day);
        h += asOf('Chỉ số ngày ' + dm(t) + '. Thay đổi so với phiên trước.', now - t > BT.OLD_STOCKS + DAY);
        h += table(m.stocks.ix, 9);
      } else h += '<div class="none">Chưa đọc được VN-Index.</div>';
      if (m.stocks.rows.length) {
        t = BT.time(m.stocks.asOf);
        h += '<div class="sub">Cổ phiếu</div>' + asOf('Đồng, lúc ' + (t === null ? '?' : BT.clock(t)) + '. Thay đổi trong 24 giờ.',
          t !== null && now - t > BT.OLD_STOCKS);
        h += table(m.stocks.rows, few);
      } else h += '<div class="none">Chưa đọc được giá cổ phiếu.</div>';
    } else h += none('chứng khoán');

    h += '<h2>Không khí</h2>';
    if (m.air) {
      t = BT.time(m.air.asOf);
      var day = BT.vnDate(t), old = day < today;
      h += asOf(m.air.now ? 'AQI lúc ' + BT.clock(t) + '.' : 'AQI cao nhất ngày ' + dm(t) + '.', old);
      if (old) h += '<div class="none">Bot chưa có số của ngày ' + dm(now) + '.</div>';
      h += '<table class="t">';
      for (i = 0; i < m.air.rows.length; i++) {
        var a = m.air.rows[i], pt = BT.time(a.peakAt), sub = '';
        if (a.peak !== null && a.peak !== undefined && pt !== null) {
          // A peak at a later hour than the reading comes from the bot's forecast, so it says so.
          var at = BT.time(a.at), ahead = at !== null && at !== undefined && pt > at;
          sub = '<small>' + (ahead ? 'Dự báo cao nhất ' : 'Cao nhất ') + a.peak + ' (' + BT.level(a.peak) + ') lúc ' + BT.clock(pt).substr(0, 5) + '</small>';
        }
        h += '<tr><td class="n">' + esc(a.n) + sub + '</td><td class="v">' + a.aqi + '</td><td class="lv"><span' +
          (a.aqi > 100 ? ' class="bad"' : '') + '>' + BT.level(a.aqi) + '</span></td></tr>';
      }
      h += '</table>';
    } else h += none('chất lượng không khí');
    return h;
  };

  /* state: 'ok', 'saved' (no answer, showing the saved copy) */
  BT.warning = function (m, now, state) {
    var made = BT.time(m.made);
    if (state === 'saved') return 'Không tải được số liệu mới. Đây là bản đã lưu trên máy, tổng hợp lúc ' + BT.clock(made) + '.';
    if (now - made > BT.OLD_BOARD) return 'Số liệu đã cũ: lần tổng hợp gần nhất là lúc ' + BT.clock(made) + '. Có thể bot tổng hợp đang bị trễ.';
    return '';
  };

  /* ---- Loading ---- */
  BT.now = function () { return new Date().getTime(); };
  BT.get = function (url, done) {
    var x, over = false, timer;
    function end(text) {
      if (over) return;
      over = true;
      clearTimeout(timer);
      done(text);
    }
    try {
      x = new XMLHttpRequest();
      // The changing query keeps browsers and the offline cache from answering with an old copy.
      x.open('GET', url + '?t=' + BT.now(), true);
      x.onreadystatechange = function () {
        if (x.readyState === 4) end(x.status === 200 && x.responseText ? x.responseText : null);
      };
      timer = setTimeout(function () { end(null); try { x.abort(); } catch (e) {} }, 25000);
      x.send(null);
    } catch (e) { end(null); }
  };
  function parse(text) { try { return JSON.parse(text); } catch (e) { return null; } }
  /* Tries each address in turn until one gives a file that check() accepts. */
  function first(urls, check, done, i) {
    i = i || 0;
    if (i >= urls.length) { done(null); return; }
    BT.get(urls[i], function (text) {
      var v = text === null ? null : check(text);
      if (v) done(v); else first(urls, check, done, i + 1);
    });
  }
  BT.fetchAll = function (done) {
    var d = {}, left = 3;
    function got(k) { return function (v) { d[k] = v; if (--left === 0) done(d.summary ? d : null); }; }
    first(BT.URLS.summary, function (t) { var s = parse(t); return BT.valid(s) ? s : null; }, got('summary'));
    first(BT.URLS.index, function (t) { return /^date,index,close/.test(t) ? t : null; }, got('index'));
    first(BT.URLS.air, parse, got('air'));
  };

  BT.start = function () {
    var saved = KG.load(BT.KEY) || {}, model = saved.model && BT.time(saved.model.made) !== null ? saved.model : null;
    var full = !!saved.full, state = 'saved', busy = false;

    function save() { KG.save(BT.KEY, { model: model, full: full }); }
    function draw() {
      // A device clock that runs behind the data is wrong; the data's own time is the better "now".
      var now = model ? Math.max(BT.now(), BT.time(model.made)) : BT.now();
      KG.text(KG.$('day'), BT.longDay(now));
      if (typeof AL !== 'undefined' && KG.$('amlich')) {
        var al = BT.lunar(now);
        KG.$('amlich').innerHTML = esc(al[0]) + '<b>' + esc(al[1]) + '</b>';
      }
      KG.text(KG.$('more'), full ? 'Xem gọn' : 'Xem đủ');
      var w = '';
      if (model) {
        KG.text(KG.$('when'), 'Tổng hợp lúc ' + BT.clock(BT.time(model.made)));
        w = BT.warning(model, now, state);
        KG.$('board').innerHTML = BT.board(model, now, full);
      } else {
        KG.text(KG.$('when'), 'Chưa có số liệu');
        w = 'Không tải được số liệu và máy chưa lưu bản nào. Hãy bật Wi-Fi rồi bấm Làm mới.';
        KG.$('board').innerHTML = '';
      }
      KG.$('warn').innerHTML = w ? '<div class="warn">' + esc(w) + '</div>' : '';
    }
    function load() {
      if (busy) return;
      busy = true;
      KG.$('reload').disabled = true;
      KG.text(KG.$('reload'), 'Đang tải…');
      BT.fetchAll(function (d) {
        busy = false;
        KG.$('reload').disabled = false;
        KG.text(KG.$('reload'), 'Làm mới');
        var m = d ? BT.model(d) : null;
        // An older file than the one already shown (a lagging copy) never replaces it.
        if (m && model && BT.time(m.made) < BT.time(model.made)) m = null;
        if (m) { model = m; state = 'ok'; save(); } else state = 'saved';
        draw();
      });
    }
    KG.$('reload').onclick = load;
    KG.$('more').onclick = function () { full = !full; save(); if (model) draw(); };
    BT.redraw = function () { if (!busy) draw(); };
    // Waking the Kindle with the page still open: check the ages again, without a new download.
    if (document.addEventListener) {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) BT.redraw(); }, false);
    }
    load();
  };
})();
if (typeof module !== 'undefined') module.exports = BT;
