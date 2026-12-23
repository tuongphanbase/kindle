/* News board test: run with `node --test "test/*.test.js"` from the repo root (no packages needed).
   Feeds bangtin.js small copies of the bots' files and checks the figures, the times, the "old data",
   "missing" and "no connection" notices, and that nothing saved is ever shown as fresh. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const src = read('bangtin.js');
const page = read('bangtin.html');

/* Shapes copied from the real files of 23/12/2026. */
function summary(over) {
  return Object.assign({
    generated_at: '2026-12-23T06:32:09+00:00',
    sections: [
      { id: 'gold', ok: true, as_of: '2026-12-23', blocks: [{ type: 'chart', series: [] },
        { type: 'table', rows: [['SJC', 134500000, 0.0], ['PNJ', 134000000, -0.37], ['DOJI', null, null]] }] },
      { id: 'currency', ok: true, as_of: '2026-12-23 09:59', blocks: [{ type: 'tiles', items: [
        { label: 'USD', value: 26071.88, change_pct: 0.06 }, { label: 'EUR', value: 27903.22, change_pct: 0.24 },
        { label: 'JPY', value: 161.29, change_pct: 0.06 }, { label: 'CNY', value: 3884.13, change_pct: -0.0 },
        { label: 'KRW', value: 19.49, change_pct: 0.41 }] }] },
      { id: 'stocks', ok: true, as_of: '2026-12-23 09:59', blocks: [{ type: 'tiles', items: [
        { label: 'VIC', value: 241900.0, change_pct: -0.66 }, { label: 'A<b>', value: 53000.0, change_pct: null }] }] },
      { id: 'air', ok: true, as_of: '2026-12-23', blocks: [{ type: 'tiles', items: [
        { label: 'Hà Nội', value: 153, note: 'Xấu' }, { label: 'TP.HCM', value: 122, note: 'Kém' }] }] },
    ],
  }, over);
}
const INDEX = 'date,index,close\n2026-12-22,VN-Index,1619.59\n2026-12-23,VN-Index,1616.56\n' +
  '2026-12-22,HNX-Index,244.24\n2026-12-23,HNX-Index,249.64\n2026-12-21,UPCOM-Index,119.39\n';
const AIR = { updated_at: '2026-12-23T03:19:24+00:00', cities: [
  { name: 'Hà Nội', aqi: 138, time: '2026-12-23T10:00', peak: 153, peak_time: '2026-12-23T18:00' },
  { name: 'TP.HCM', aqi: 98, time: '2026-12-23T10:00', peak: 122, peak_time: '2026-12-23T14:00' }] };
const NOW = Date.parse('2026-12-23T08:00:00Z'); // 15:00 in Vietnam

/* A stand-in page. net: url -> body text (missing = no answer); store: what localStorage holds. */
function open(net, opts) {
  opts = opts || {};
  const els = {}, asked = [], store = opts.store || {};
  const el = (id) => els[id] || (els[id] = { id, html: '', kids: [], disabled: false,
    set innerHTML(v) { this.html = v; this.kids = []; }, get innerHTML() { return this.html; },
    appendChild(n) { this.kids.push(n.t); } });
  const doc = { hidden: false, on: {}, getElementById: el, createTextNode: (t) => ({ t }),
    addEventListener(t, f) { this.on[t] = f; } };
  function XHR() {}
  XHR.prototype.open = function (m, url) { this.url = url; };
  XHR.prototype.abort = function () {};
  XHR.prototype.send = function () {
    asked.push(this.url);
    const body = net[this.url.split('?')[0]];
    this.readyState = 4; this.status = body === undefined ? 0 : (body === null ? 404 : 200); this.responseText = body || '';
    this.onreadystatechange();
  };
  const win = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } } };
  const ctx = { document: doc, window: win, XMLHttpRequest: XHR, setTimeout: () => 0, clearTimeout: () => {} };
  vm.runInNewContext(read('common.js') + '\n' + src, ctx);
  ctx.BT.now = () => (opts.now || NOW);
  ctx.BT.start();
  const text = (id) => (el(id).html.replace(/<[^>]*>/g, ' ') + ' ' + el(id).kids.join(' ')).replace(/\s+/g, ' ').trim();
  return { BT: ctx.BT, el, text, asked, store, net, doc };
}
const RAW = 'https://raw.githubusercontent.com/tuongphanbase/';
const U = { sum: RAW + 'emailer-dashboard/main/data/summary.json', local: '../emailer-dashboard/data/summary.json',
  index: RAW + 'vn-stock-price-emailer/main/index_history.csv', air: RAW + 'air-quality-emailer/main/docs/latest.json' };
const all = (s) => ({ [U.sum]: JSON.stringify(s || summary()), [U.index]: INDEX, [U.air]: JSON.stringify(AIR) });

test('the four sections show the bots\' figures with their times', () => {
  const p = open(all());
  const b = p.text('board');
  assert.match(p.text('day'), /Thứ Tư, 23\/12\/2026/);
  assert.match(p.text('when'), /13:32 ngày 23\/12/);
  assert.strictEqual(p.text('warn'), '');
  assert.match(b, /Giá bán một lượng, ngày 23\/12.*SJC 134,5 triệu 0% PNJ 134 triệu −0,37%/);
  assert.doesNotMatch(b, /DOJI/, 'a row without a price is left out');
  assert.match(b, /lúc 09:59 ngày 23\/12.*USD 26\.071,88 \+0,06%.*JPY 161,29.*CNY 3\.884,13 0%/);
  assert.match(b, /VN-Index 1\.616,56 −0,19% HNX-Index 249,64 \+2,21%/);
  assert.doesNotMatch(b, /UPCOM/, 'an index with no row for the newest day is left out');
  assert.match(b, /VIC 241\.900 −0,66%/);
  assert.match(b, /AQI lúc 10:00 ngày 23\/12.*Hà Nội Dự báo cao nhất 153 \(Xấu\) lúc 18:00 138 Kém/);
  assert.doesNotMatch(b, /SỐ CŨ|Chưa/);
  assert.match(p.el('board').html, /A&lt;b&gt;/, 'names are escaped');
  assert.match(p.el('board').html, /class="bad">Kém/);
  assert.match(p.el('board').html, /<span>Trung bình/, 'AQI 98 is not marked bad');
});

test('short list first, the rest behind the button, and the choice is remembered', () => {
  const p = open(all());
  assert.doesNotMatch(p.text('board'), /KRW/);
  p.el('more').onclick();
  assert.match(p.text('board'), /KRW 19,49/);
  assert.match(p.text('more'), /Xem gọn/);
  assert.match(open(all(), { store: p.store }).text('board'), /KRW/);
});

test('every load asks the network with a new query, never a saved address', () => {
  const p = open(all());
  assert.strictEqual(p.asked.length, 3);
  for (const u of p.asked) assert.match(u, /\?t=\d+$/);
  p.el('reload').onclick();
  assert.strictEqual(p.asked.length, 6);
});

test('the site copy is used when raw.githubusercontent.com does not answer', () => {
  const p = open({ [U.local]: JSON.stringify(summary()) });
  assert.strictEqual(p.text('warn'), '');
  assert.match(p.text('board'), /USD/);
  assert.match(p.text('board'), /Chưa đọc được VN-Index/);
  assert.match(p.text('board'), /AQI cao nhất ngày 23\/12.*Hà Nội 153 Xấu/, 'air falls back to summary.json');
});

test('no connection: the saved copy is shown and said to be saved', () => {
  const first = open(all());
  const p = open({}, { store: first.store, now: NOW + 3600000 });
  assert.match(p.text('warn'), /Không tải được số liệu mới.*13:32 ngày 23\/12/);
  assert.match(p.text('board'), /SJC 134,5/);
  p.net[U.sum] = JSON.stringify(summary());
  p.el('reload').onclick();
  assert.strictEqual(p.text('warn'), '', 'the notice goes once a load works');
});

test('no connection and nothing saved: a plain message and no figures', () => {
  const p = open({});
  assert.match(p.text('warn'), /Hãy bật Wi-Fi/);
  assert.strictEqual(p.text('board'), '');
  assert.strictEqual(p.el('reload').disabled, false);
});

test('a broken file counts as no answer', () => {
  for (const bad of ['<html>404</html>', '{"sections":', '{}', null]) {
    assert.match(open({ [U.sum]: bad }).text('warn'), /Không tải được/);
  }
  const p = open(Object.assign(all(), { [U.air]: 'oops', [U.index]: '<html>' }));
  assert.strictEqual(p.text('warn'), '');
  assert.match(p.text('board'), /Chưa đọc được VN-Index/);
});

test('an older file never replaces the newer one already shown', () => {
  const first = open(all());
  const old = summary({ generated_at: '2026-12-22T19:26:11+00:00' });
  old.sections[0].blocks[1].rows[0][1] = 99000000;
  const p = open({ [U.local]: JSON.stringify(old) }, { store: first.store });
  assert.match(p.text('board'), /SJC 134,5/);
});

test('old data is marked, section by section', () => {
  const at = (iso) => open(all(), { now: Date.parse(iso) });
  assert.strictEqual(at('2026-12-23T18:00:00Z').text('warn'), '', '11.5 hours is a normal gap');
  const next = at('2026-12-24T00:00:00Z'); // 07:00 the next morning
  assert.match(next.text('warn'), /Số liệu đã cũ/);
  assert.match(next.text('board'), /SỐ CŨ AQI lúc 10:00 ngày 23\/12\. Bot chưa có số của ngày 24\/12/);
  assert.strictEqual((next.text('board').match(/SỐ CŨ/g) || []).length, 1, 'gold, rates and stocks of last evening are not old yet');
  const week = at('2026-12-31T03:00:00Z').text('board');
  assert.strictEqual((week.match(/SỐ CŨ/g) || []).length, 5);
});

test('waking the page checks the ages again without a download', () => {
  const p = open(all());
  const n = p.asked.length;
  p.BT.now = () => NOW + 2 * 86400000;
  p.doc.on.visibilitychange();
  assert.match(p.text('warn'), /Số liệu đã cũ/);
  assert.strictEqual(p.asked.length, n);
});

test('missing sections say so and do not hide the others', () => {
  const s = summary();
  s.sections = [s.sections[1], { id: 'gold', ok: false, blocks: [] }];
  const b = open({ [U.sum]: JSON.stringify(s) }).text('board');
  assert.match(b, /Chưa đọc được giá vàng/);
  assert.match(b, /USD 26\.071,88/);
  assert.match(b, /Chưa đọc được chứng khoán/);
  assert.match(b, /Chưa đọc được chất lượng không khí/);
});

test('times are Vietnam time whatever the device zone, and a slow clock is ignored', () => {
  const BT = open(all()).BT;
  assert.strictEqual(BT.time('2026-12-23T06:32:09+00:00'), BT.time('2026-12-23 13:32:09'));
  assert.strictEqual(BT.time('2026-12-23T13:32:09+07:00'), BT.time('2026-12-23T06:32:09Z'));
  assert.strictEqual(BT.time('hôm nay'), null);
  assert.match(BT.clock(Date.parse('2026-12-31T18:05:00Z')), /01:05 ngày 01\/01/);
  assert.match(open(all(), { now: Date.parse('2020-01-01T00:00:00Z') }).text('day'), /23\/12\/2026/);
});

test('numbers and levels', () => {
  const BT = open(all()).BT;
  assert.strictEqual(BT.num(1234567.891, 2), '1.234.567,89');
  assert.strictEqual(BT.num(-0.001, 2), '0,00');
  assert.strictEqual(BT.pct(null), '');
  assert.deepStrictEqual([50, 51, 101, 151, 201, 301].map(BT.level), ['Tốt', 'Trung bình', 'Kém', 'Xấu', 'Rất xấu', 'Nguy hại']);
});

test('the page stays e-ink friendly and plain ES5', () => {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/'(?:\\.|[^'\\])*'/g, "''");
  assert.doesNotMatch(code, /=>|\blet\s|\bconst\s|`|classList|\bfetch\s*\(|\bclass\s/);
  assert.doesNotMatch(page, /animation\s*:|transition\s*:|@keyframes|gradient/i);
  const css = /<style>([\s\S]*?)<\/style>/.exec(page)[1];
  const colours = new Set((css.match(/#[0-9a-f]{3,6}\b/gi) || []).map((c) => c.toLowerCase()));
  for (const c of colours) assert.ok(['#000', '#fff', '#bbb'].includes(c), c);
  assert.doesNotMatch(page, /(?:src|href)="https?:/, 'no scripts or styles from other sites');
});

test('a peak at a later hour is marked as a forecast, an earlier one is not', () => {
  const air = { updated_at: '2026-12-23T08:19:24+00:00', cities: [
    { name: 'Hà Nội', aqi: 138, time: '2026-12-23T15:00', peak: 153, peak_time: '2026-12-23T18:00' },
    { name: 'TP.HCM', aqi: 98, time: '2026-12-23T15:00', peak: 122, peak_time: '2026-12-23T14:00' }] };
  const b = open(Object.assign(all(), { [U.air]: JSON.stringify(air) })).text('board');
  assert.match(b, /Hà Nội Dự báo cao nhất 153 \(Xấu\) lúc 18:00/);
  assert.match(b, /TP\.HCM Cao nhất 122 \(Kém\) lúc 14:00/);
  assert.doesNotMatch(b, /TP\.HCM Dự báo/);
});
