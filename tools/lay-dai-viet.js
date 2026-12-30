/* Makes sach/dai-viet-su-ky.txt, the Vietnamese text of "Dai Viet su ky toan thu" for the reader,
   from su.js of the repo tuongphanbase/dai-viet-su-ky-toan-thu (Ban ky quyen 1-3, 968-1138).
   Usage: node tools/lay-dai-viet.js path/to/dai-viet-su-ky-toan-thu/su.js
   Only the Vietnamese text and the translator's notes are kept (no Chinese text, no page links, no topics),
   so the book stays small enough for the Kindle's offline store. Then run node tools/build-sach.js
   and node tools/build-offline.js.
   One paragraph per line, with a mark in front:
     G| introduction   Q| volume   D| reign   N|year|heading (year 0: before the reign)
     T| reign summary  C| what the chronicle records   H| comment of Le Van Huu   L| comment of Ngo Si Lien
     J| translator's note on the paragraph above */
'use strict';
const fs = require('fs');
const path = require('path');

const INTRO = [
  'B\u1ea3n k\u1ef7 quy\u1ec3n 1 \u0111\u1ebfn 3, t\u1eeb n\u0103m 968 \u0111\u1ebfn 1138, kh\u00f4ng l\u01b0\u1ee3c. \u0110\u00e2y l\u00e0 3 trong 24 quy\u1ec3n c\u1ee7a c\u1ea3 b\u1ed9.',
  'L\u1eddi Vi\u1ec7t do Claude Duet d\u1ecbch th\u1eb3ng t\u1eeb ch\u1eef H\u00e1n, ch\u01b0a c\u00f3 ng\u01b0\u1eddi chuy\u00ean m\u00f4n so\u00e1t l\u1ea1i, n\u00ean c\u00f3 th\u1ec3 c\u00f2n ch\u1ed7 sai.',
  'Ba gi\u1ecdng: ch\u1eef th\u01b0\u1eddng l\u00e0 l\u1eddi ch\u00e9p vi\u1ec7c; khung g\u1ea1ch \u0111\u1eadm b\u00ean tr\u00e1i l\u00e0 l\u1eddi b\u00e0n c\u1ee7a L\u00ea V\u0103n H\u01b0u (1272); khung n\u00e9t \u0111\u1ee9t l\u00e0 l\u1eddi b\u00e0n c\u1ee7a Ng\u00f4 S\u0129 Li\u00ean (1479). R\u1ed3ng v\u00e0ng, th\u1ea7n nh\u00e2n, l\u1eddi s\u1ea5m l\u00e0 chuy\u1ec7n s\u00e1ch ch\u00e9p.',
  'Mu\u1ed1n xem nguy\u00ean v\u0103n ch\u1eef H\u00e1n v\u00e0 \u1ea3nh trang s\u00e1ch in n\u0103m 1885, m\u1edf trang tuongphanbase.github.io/dai-viet-su-ky-toan-thu (c\u1ea7n Wi-Fi).'
];

/* Brackets of the Chinese kind are missing from older Kindle fonts. */
function clean(s) {
  return String(s).normalize('NFC').replace(/\s*\u3014/g, ' (').replace(/\u3015/g, ')').replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function convert(src) {
  const start = src.indexOf('window.SU=');
  if (start < 0) throw new Error('not a su.js file');
  const json = src.slice(start + 'window.SU='.length).replace(/;\s*$/, '');
  const su = JSON.parse(json);
  const out = INTRO.map(t => 'G|' + t);
  let q = 0;
  for (const doi of su) {
    if (doi.q !== q) { q = doi.q; out.push('Q|B\u1ea3n k\u1ef7, quy\u1ec3n ' + q); }
    out.push('D|' + clean(doi.ten));
    for (const nam of doi.nam) {
      const year = nam[0], head = clean(nam[2]) || (nam[1] === '\u521d' ? 'Tr\u01b0\u1edbc khi l\u00ean ng\u00f4i' : '');
      const tom = [], rest = [];
      for (const m of nam[3]) {
        if (!/^[TCHL]$/.test(m[0])) throw new Error('unknown voice ' + m[0]);
        const to = m[0] === 'T' ? tom : rest;  // the reign summary goes before the year heading
        to.push(m[0] + '|' + clean(m[2]));
        for (const c of (m[5] || [])) to.push('J|' + clean(c));
      }
      out.push.apply(out, tom);
      if (rest.length && (year > 0 || head)) out.push('N|' + year + '|' + head);
      out.push.apply(out, rest);
    }
  }
  return out.join('\n') + '\n';
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('Usage: node tools/lay-dai-viet.js path/to/su.js'); process.exit(1); }
  const text = convert(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(path.join(__dirname, '..', 'sach', 'dai-viet-su-ky.txt'), text);
  console.log(text.split('\n').length - 1 + ' lines');
}

module.exports = { convert };
