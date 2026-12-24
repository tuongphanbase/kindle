/* Âm lịch test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   Checks amlich.js against known Vietnamese lunar dates (Tết, leap months, the years where Vietnam's UTC+7 gives
   another Tết than China's UTC+8), that converting there and back gives the same day for every day of
   2000-2040, and the lines the news board shows (lunar date, days to Tết, the three days of Tết). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const AL = require('../amlich.js');

test('Tết falls on the known days, including the years Vietnam and China differ', () => {
  const tet = { 1985: '21/1', 2007: '17/2', 2020: '25/1', 2021: '12/2', 2022: '1/2', 2023: '22/1', 2024: '10/2',
    2025: '29/1', 2026: '17/2', 2027: '6/2', 2028: '26/1', 2030: '2/2' };
  for (const y in tet) {
    const t = AL.tet(+y);
    assert.strictEqual(t.d + '/' + t.m, tet[y], 'Tết ' + y);
    assert.strictEqual(t.y, +y);
  }
  assert.strictEqual(AL.yearName(2026), 'Bính Ngọ');
  assert.strictEqual(AL.yearName(2027), 'Đinh Mùi');
  assert.strictEqual(AL.yearName(1985), 'Ất Sửu');
});

test('lunar dates, leap months included', () => {
  assert.deepStrictEqual(AL.fromSolar(24, 12, 2026), { day: 16, month: 11, year: 2026, leap: false });
  assert.deepStrictEqual(AL.fromSolar(6, 2, 2027), { day: 1, month: 1, year: 2027, leap: false });
  assert.deepStrictEqual(AL.fromSolar(5, 2, 2027), { day: 29, month: 12, year: 2026, leap: false }, 'the last day of Bính Ngọ (a 29-day Chạp)');
  assert.deepStrictEqual(AL.fromSolar(22, 3, 2023), { day: 1, month: 2, year: 2023, leap: true }, 'leap 2nd month of 2023');
  assert.deepStrictEqual(AL.fromSolar(25, 7, 2025), { day: 1, month: 6, year: 2025, leap: true }, 'leap 6th month of 2025');
  assert.deepStrictEqual(AL.toSolar(1, 6, 2025, true), { d: 25, m: 7, y: 2025 });
  assert.strictEqual(AL.toSolar(1, 5, 2025, true), null, 'no leap 5th month in 2025');
  assert.strictEqual(AL.toSolar(1, 5, 2026, true), null, 'no leap month at all in 2026');
});

test('every day of 2000-2040 converts there and back to itself', () => {
  for (let t = Date.UTC(2000, 0, 1); t <= Date.UTC(2040, 11, 31); t += 86400000) {
    const x = new Date(t), d = x.getUTCDate(), m = x.getUTCMonth() + 1, y = x.getUTCFullYear();
    const L = AL.fromSolar(d, m, y);
    assert.ok(L.day >= 1 && L.day <= 30 && L.month >= 1 && L.month <= 12, d + '/' + m + '/' + y);
    assert.deepStrictEqual(AL.toSolar(L.day, L.month, L.year, L.leap), { d, m, y }, d + '/' + m + '/' + y);
  }
});

test('the news board lines', () => {
  const ctx = {};
  vm.runInNewContext(read('amlich.js') + '\n' + read('bangtin.js'), ctx);
  const lunar = ctx.BT.lunar;
  ctx.BT.lunar = (ms) => Array.from(lunar(ms));
  const at = (s) => Date.parse(s + 'T05:00:00Z'); // noon in Vietnam
  assert.deepStrictEqual(ctx.BT.lunar(at('2026-12-24')),
    ['Âm lịch: 16 tháng 11 năm Bính Ngọ', 'Còn 44 ngày đến Tết Đinh Mùi (Thứ Bảy, 6/2/2027).']);
  assert.deepStrictEqual(ctx.BT.lunar(at('2027-02-05')),
    ['Âm lịch: 29 tháng Chạp năm Bính Ngọ', 'Mai là Tết Đinh Mùi (Thứ Bảy, 6/2/2027).']);
  assert.deepStrictEqual(ctx.BT.lunar(at('2027-02-07')),
    ['Âm lịch: mùng 2 tháng Giêng năm Đinh Mùi', 'Hôm nay là mùng 2 Tết Đinh Mùi.']);
  assert.strictEqual(ctx.BT.lunar(at('2027-02-09'))[1], 'Còn 351 ngày đến Tết Mậu Thân (Thứ Tư, 26/1/2028).');
  assert.strictEqual(ctx.BT.lunar(at('2023-03-22'))[0], 'Âm lịch: mùng 1 tháng 2 nhuận năm Quý Mão');
  // The day turns at midnight in Vietnam, whatever the device's time zone.
  assert.match(ctx.BT.lunar(Date.parse('2027-02-05T16:59:00Z'))[0], /29 tháng Chạp/);
  assert.match(ctx.BT.lunar(Date.parse('2027-02-05T17:00:00Z'))[0], /mùng 1 tháng Giêng/);
});

test('amlich.js is ES5 and the news board loads it before bangtin.js', () => {
  const code = read('amlich.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'/g, "''");
  assert.doesNotMatch(code, /=>|\blet\b|\bconst\b|`|\bclass\b/);
  const page = read('bangtin.html');
  assert.match(page, /<div id="amlich"/);
  assert.ok(page.indexOf('src="amlich.js') > 0 && page.indexOf('src="amlich.js') < page.indexOf('src="bangtin.js'));
});
