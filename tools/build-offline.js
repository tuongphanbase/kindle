/* Offline build step: keeps offline.appcache, sw.js and the pages in step with the files on disk.
   Usage: node tools/build-offline.js          (writes the changes)
          node tools/build-offline.js --check  (changes nothing; exits 1 if a file is out of date)
   Run it after adding or changing any page, script or style sheet; test/offline.test.js fails until you do.
   What it does:
   - gives every page <html manifest="offline.appcache"> and loads offline.js just before </body>;
   - lists every page, script and style sheet (and "./", the home page's folder address) as the files to save;
   - makes a version from the contents of those files and writes it, with the list, into
     offline.appcache and the OFFLINE block of sw.js, so any change makes browsers fetch the new copy. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const MANIFEST = 'offline.appcache';
const SCRIPT_TAG = '<script src="offline.js"></script>';

function pages(root) {
  return fs.readdirSync(root).filter(f => /\.html$/.test(f)).sort();
}

function patchPage(html) {
  let out = html;
  if (!/<html[^>]*\smanifest=/i.test(out)) {
    out = out.replace(/<html(\s[^>]*)?>/i, m => m.slice(0, -1) + ' manifest="' + MANIFEST + '">');
  }
  if (out.indexOf(SCRIPT_TAG) < 0) {
    const i = out.toLowerCase().lastIndexOf('</body>');
    if (i < 0) throw new Error('page has no </body>');
    out = out.slice(0, i) + SCRIPT_TAG + '\n' + out.slice(i);
  }
  return out;
}

/* Returns { files, version, outputs } where outputs maps a file name to the contents it should have. */
function expected(root) {
  root = root || ROOT;
  const outputs = {};
  const contents = {};
  for (const p of pages(root)) {
    const now = fs.readFileSync(path.join(root, p), 'utf8');
    const want = patchPage(now);
    if (want !== now) outputs[p] = want;
    contents[p] = want;
  }
  const assets = fs.readdirSync(root)
    .filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js')
    .sort();
  for (const a of assets) contents[a] = fs.readFileSync(path.join(root, a), 'utf8');

  const files = Object.keys(contents).sort();
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(f + '\0' + contents[f] + '\0');
  const version = h.digest('hex').slice(0, 12);

  outputs[MANIFEST] =
    'CACHE MANIFEST\n' +
    '# Written by tools/build-offline.js; do not edit by hand.\n' +
    '# Version ' + version + '\n\n' +
    'CACHE:\n./\n' + files.join('\n') + '\n\n' +
    'NETWORK:\n*\n';

  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const START = '/*OFFLINE-START*/', END = '/*OFFLINE-END*/';
  const a = sw.indexOf(START), b = sw.indexOf(END);
  if (a < 0 || b < a) throw new Error('sw.js has no OFFLINE markers');
  const block = START + '\n' +
    "var VERSION = '" + version + "';\n" +
    'var FILES = ' + JSON.stringify(['./'].concat(files), null, 1).replace(/\n\s*/g, ' ') + ';\n';
  outputs['sw.js'] = sw.slice(0, a) + block + sw.slice(b);

  // Keep only real changes.
  for (const f of Object.keys(outputs)) {
    const p = path.join(root, f);
    if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === outputs[f]) delete outputs[f];
  }
  return { files: ['./'].concat(files), version, outputs };
}

if (require.main === module) {
  const check = process.argv.indexOf('--check') >= 0;
  const r = expected(ROOT);
  const changed = Object.keys(r.outputs);
  if (check) {
    if (changed.length) {
      console.error('Out of date: ' + changed.join(', ') + '. Run: node tools/build-offline.js');
      process.exit(1);
    }
    console.log('Offline files up to date, version ' + r.version + ', ' + r.files.length + ' files.');
  } else {
    for (const f of changed) fs.writeFileSync(path.join(ROOT, f), r.outputs[f]);
    console.log('Version ' + r.version + ', ' + r.files.length + ' files. Updated: ' + (changed.join(', ') || 'nothing'));
  }
}

module.exports = { expected, patchPage, MANIFEST, SCRIPT_TAG };
