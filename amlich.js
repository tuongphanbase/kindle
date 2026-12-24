/* Âm lịch (Vietnamese lunar calendar), worked out on the device: no network, so it also works offline.
   Plain ES5. The method is Hồ Ngọc Đức's well-known one (new moons and solar terms from astronomical
   formulas), reckoned in Vietnam's time zone, UTC+7: that is what makes Vietnamese dates differ from Chinese
   ones in some years (Tết 1985 and 2007, for example).
   AL.fromSolar(d, m, y) -> { day, month, year, leap }   (year is the lunar year, leap true in a leap month)
   AL.toSolar(day, month, year, leap) -> { d, m, y } or null if that leap month does not exist
   AL.tet(y) -> { d, m, y }, the first day of lunar year y
   AL.yearName(y) -> 'Đinh Mùi' (the can-chi name of lunar year y) */
var AL = {};
(function () {
  var TZ = 7, PI = Math.PI, dr = PI / 180;
  function INT(x) { return Math.floor(x); }

  function jdFromDate(dd, mm, yy) {
    var a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    var jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    return jd;
  }
  function jdToDate(jd) {
    var a, b, c;
    if (jd > 2299160) { a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT(b * 146097 / 4); }
    else { b = 0; c = jd + 32082; }
    var d = INT((4 * c + 3) / 1461), e = c - INT(1461 * d / 4), m = INT((5 * e + 2) / 153);
    return { d: e - INT((153 * m + 2) / 5) + 1, m: m + 3 - 12 * INT(m / 10), y: b * 100 + d - 4800 + INT(m / 10) };
  }
  /* Julian day of the k-th new moon after 1 January 1900. */
  function newMoon(k) {
    var T = k / 1236.85, T2 = T * T, T3 = T2 * T;
    var Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    var C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
    C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
    C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
    C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    var deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return Jd1 + C1 - deltat;
  }
  function newMoonDay(k) { return INT(newMoon(k) + 0.5 + TZ / 24); }
  /* The sun's longitude at the start of a day, as one of 12 sectors of 30 degrees (0 is the spring equinox). */
  function sunSector(dayNumber) {
    var T = (dayNumber - 0.5 - TZ / 24 - 2451545.0) / 36525, T2 = T * T;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = (L0 + DL) * dr;
    L = L - PI * 2 * INT(L / (PI * 2));
    return INT(L / PI * 6);
  }
  /* Day the 11th lunar month (the one with the winter solstice) starts, in Gregorian year yy. */
  function month11(yy) {
    var k = INT((jdFromDate(31, 12, yy) - 2415021) / 29.530588853), nm = newMoonDay(k);
    return sunSector(nm) >= 9 ? newMoonDay(k - 1) : nm;
  }
  function leapOffset(a11) {
    var k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5), last, i = 1, arc = sunSector(newMoonDay(k + i));
    do { last = arc; i++; arc = sunSector(newMoonDay(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }

  AL.fromSolar = function (dd, mm, yy) {
    var dayNumber = jdFromDate(dd, mm, yy), k = INT((dayNumber - 2415021.076998695) / 29.530588853);
    var monthStart = newMoonDay(k + 1);
    if (monthStart > dayNumber) monthStart = newMoonDay(k);
    var a11 = month11(yy), b11 = a11, year;
    if (a11 >= monthStart) { year = yy; a11 = month11(yy - 1); } else { year = yy + 1; b11 = month11(yy + 1); }
    var day = dayNumber - monthStart + 1, diff = INT((monthStart - a11) / 29), leap = false, month = diff + 11;
    if (b11 - a11 > 365) {
      var lo = leapOffset(a11);
      if (diff >= lo) { month = diff + 10; if (diff === lo) leap = true; }
    }
    if (month > 12) month -= 12;
    if (month >= 11 && diff < 4) year -= 1;
    return { day: day, month: month, year: year, leap: leap };
  };
  AL.toSolar = function (day, month, year, leap) {
    var a11, b11;
    if (month < 11) { a11 = month11(year - 1); b11 = month11(year); } else { a11 = month11(year); b11 = month11(year + 1); }
    var k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853), off = month - 11;
    if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      var lo = leapOffset(a11), lm = lo - 2;
      if (lm < 0) lm += 12;
      if (leap && month !== lm) return null;
      if (leap || off >= lo) off += 1;
    } else if (leap) return null;
    return jdToDate(newMoonDay(k + off) + day - 1);
  };
  AL.tet = function (y) { return AL.toSolar(1, 1, y, false); };
  var CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
  var CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
  AL.yearName = function (y) { return CAN[(y + 6) % 10] + ' ' + CHI[(y + 8) % 12]; };
  AL.days = function (a, b) { return jdFromDate(b.d, b.m, b.y) - jdFromDate(a.d, a.m, a.y); };
})();
if (typeof module !== 'undefined') module.exports = AL;
