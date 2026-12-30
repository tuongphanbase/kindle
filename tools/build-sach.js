/* Builds the book data scripts (sach-*.js) from the plain texts in sach/.
   Usage: node tools/build-sach.js          (writes the files)
          node tools/build-sach.js --check  (changes nothing; exits 1 if a file is out of date)
   A verse book is one line of verse per line of its .txt file; a prose book (kieu 'vanxuoi') is one
   paragraph per line with a voice mark in front (see prose() below and tools/lay-dai-viet.js). The output escapes every non-ASCII
   character as \uXXXX, so the older Kindle browser reads it whatever charset the server sends.
   After running it, run node tools/build-offline.js so the new data is saved for offline reading. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

/* The books, in the order the library page lists them. */
const BOOKS = [
  {
    id: 'lvt', file: 'luc-van-tien.txt', out: 'sach-lvt.js', page: 'sach-lvt.html',
    ten: 'L\u1ee5c V\u00e2n Ti\u00ean', tacgia: 'Nguy\u1ec5n \u0110\u00ecnh Chi\u1ec3u',
    the: 'Truy\u1ec7n th\u01a1 l\u1ee5c b\u00e1t', cau: 2082,
    nguon: 'Wikisource ti\u1ebfng Vi\u1ec7t, "L\u1ee5c V\u00e2n Ti\u00ean (b\u1ea3n Qu\u1ed1c ng\u1eef 2082 c\u00e2u)", ph\u1ea7n I\u2013IV. ' +
      'T\u00e1c ph\u1ea9m th\u1ebf k\u1ef7 19, thu\u1ed9c ph\u1ea1m vi c\u00f4ng c\u1ed9ng.'
  },
  {
    id: 'cpn', file: 'chinh-phu-ngam.txt', out: 'sach-cpn.js', page: 'sach-cpn.html',
    ten: 'Chinh ph\u1ee5 ng\u00e2m', tacgia: '\u0110\u1eb7ng Tr\u1ea7n C\u00f4n (H\u00e1n v\u0103n); b\u1ea3n di\u1ec5n N\u00f4m t\u01b0\u01a1ng truy\u1ec1n c\u1ee7a \u0110o\u00e0n Th\u1ecb \u0110i\u1ec3m (c\u00f3 \u00fd ki\u1ebfn cho l\u00e0 c\u1ee7a Phan Huy \u00cdch)',
    the: 'Ng\u00e2m kh\u00fac song th\u1ea5t l\u1ee5c b\u00e1t', cau: 412,
    nguon: 'Wikisource ti\u1ebfng Vi\u1ec7t, "Chinh ph\u1ee5 ng\u00e2m (\u0110o\u00e0n Th\u1ecb \u0110i\u1ec3m d\u1ecbch)". ' +
      'T\u00e1c ph\u1ea9m th\u1ebf k\u1ef7 18, thu\u1ed9c ph\u1ea1m vi c\u00f4ng c\u1ed9ng.'
  },
  {
    id: 'coan', file: 'cung-oan-ngam-khuc.txt', out: 'sach-coan.js', page: 'sach-coan.html',
    ten: 'Cung o\u00e1n ng\u00e2m kh\u00fac', tacgia: 'Nguy\u1ec5n Gia Thi\u1ec1u',
    the: 'Ng\u00e2m kh\u00fac song th\u1ea5t l\u1ee5c b\u00e1t', cau: 356,
    nguon: 'Wikisource ti\u1ebfng Vi\u1ec7t, "Cung o\u00e1n ng\u00e2m kh\u00fac (b\u1ea3n ph\u1ed5 bi\u1ebfn)". ' +
      'T\u00e1c ph\u1ea9m th\u1ebf k\u1ef7 18, thu\u1ed9c ph\u1ea1m vi c\u00f4ng c\u1ed9ng.'
  },
  {
    id: 'dvsk', file: 'dai-viet-su-ky.txt', out: 'sach-dvsk.js', page: 'sach-dvsk.html', kieu: 'vanxuoi',
    ten: '\u0110\u1ea1i Vi\u1ec7t s\u1eed k\u00fd to\u00e0n th\u01b0', tacgia: 'Ng\u00f4 S\u0129 Li\u00ean v\u00e0 c\u00e1c s\u1eed th\u1ea7n',
    the: 'Qu\u1ed1c s\u1eed ch\u00e9p theo n\u0103m, B\u1ea3n k\u1ef7 quy\u1ec3n 1\u20133 (968\u20131138)', nam: [968, 1138],
    nguon: 'L\u1eddi Vi\u1ec7t c\u1ee7a repo tuongphanbase/dai-viet-su-ky-toan-thu: Claude Duet d\u1ecbch t\u1eeb ch\u1eef H\u00e1n ' +
      '(b\u1ea3n Wikisource ti\u1ebfng Trung, CC BY-SA 4.0, s\u1eeda theo b\u1ea3n in 1885), ch\u01b0a c\u00f3 ng\u01b0\u1eddi chuy\u00ean m\u00f4n so\u00e1t. ' +
      'Nguy\u00ean t\u00e1c n\u0103m 1479\u20131697, thu\u1ed9c ph\u1ea1m vi c\u00f4ng c\u1ed9ng.'
  }
];

/* Prose books are cut into pieces of at most this many characters, at sentence ends where possible,
   so one piece always fits on a Kindle screen at the largest text size. */
const PIECE = 300;

function readLines(book) {
  const text = fs.readFileSync(path.join(ROOT, 'sach', book.file), 'utf8').normalize('NFC');
  return text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(l => l !== '');
}

function ascii(s) {
  return s.replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

/* Splits a long paragraph: first at sentence ends, then, for a very long sentence, after commas and semicolons. */
function pieces(text) {
  if (text.length <= PIECE) return [text];
  function cut(s, re) {
    const parts = s.split(re).filter(x => x !== '');
    const out = [];
    for (const p of parts) {
      if (out.length && out[out.length - 1].length + 1 + p.length <= PIECE) out[out.length - 1] += ' ' + p;
      else out.push(p);
    }
    return out;
  }
  const out = [];
  for (const s of cut(text, /(?<=[.!?:]["\u201d)]?)\s+/)) {
    if (s.length <= PIECE) out.push(s);
    else out.push.apply(out, cut(s, /(?<=[,;])\s+/));
  }
  return out;
}

/* A prose book as a list of units: [voice, text, 1 when it goes on from the unit before], and for a year
   heading ['N', heading, 0, year]. Voices: G introduction, Q volume, D reign, N year, T reign summary,
   C chronicle, H Le Van Huu, L Ngo Si Lien, J translator's note. */
function prose(lines) {
  const units = [];
  for (const l of lines) {
    const m = /^([GQDNTCHLJ])\|(.*)$/.exec(l);
    if (!m) throw new Error('bad line: ' + l.slice(0, 60));
    if (m[1] === 'N') {
      const y = /^(\d+)\|(.*)$/.exec(m[2]);
      if (!y) throw new Error('bad year: ' + l.slice(0, 60));
      units.push(['N', y[2], 0, Number(y[1])]);
    } else {
      pieces(m[2]).forEach((p, i) => units.push([m[1], p, i ? 1 : 0]));
    }
  }
  return units;
}

function render(book) {
  const lines = readLines(book);
  const data = { id: book.id, ten: book.ten, tacgia: book.tacgia, the: book.the, nguon: book.nguon };
  if (book.kieu === 'vanxuoi') { data.kieu = book.kieu; data.nam = book.nam; data.doan = prose(lines); } else data.lines = lines;
  return '/* ' + book.id + ': written by tools/build-sach.js from sach/' + book.file + '; do not edit by hand. */\n' +
    'var SACH = ' + ascii(JSON.stringify(data)) + ';\n';
}

function expected() {
  const outputs = {};
  for (const b of BOOKS) {
    const want = render(b);
    const p = path.join(ROOT, b.out);
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== want) outputs[b.out] = want;
  }
  return outputs;
}

if (require.main === module) {
  const out = expected();
  const changed = Object.keys(out);
  if (process.argv.indexOf('--check') >= 0) {
    if (changed.length) { console.error('Out of date: ' + changed.join(', ') + '. Run: node tools/build-sach.js'); process.exit(1); }
    console.log('Book data up to date.');
  } else {
    for (const f of changed) fs.writeFileSync(path.join(ROOT, f), out[f]);
    console.log('Updated: ' + (changed.join(', ') || 'nothing'));
  }
}

module.exports = { BOOKS, PIECE, readLines, pieces, prose, render, expected };
