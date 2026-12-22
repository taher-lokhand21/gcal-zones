'use strict';
// Builds one minified script for pasting into a live calendar.google.com tab (manual testing
// without installing the extension). Usage: node test/make-inject-bundle.js <esbuild-binary> <out.js>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const [esbuild, out] = process.argv.slice(2);
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
globalThis.GCZ = {};
require('../src/styles.js');
const css = globalThis.GCZ.CSS.replace(/\s+/g, ' ').replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;}/g, '}').trim();
const joined = src('core.js') + '\n;globalThis.GCZ=globalThis.GCZ||{};globalThis.GCZ.CSS=' + JSON.stringify(css) + ';\n' + src('content.js');
const min = execFileSync(esbuild, ['--minify', '--loader=js', '--target=chrome120'], { input: joined }).toString();
fs.writeFileSync(out, min);
console.log(out, min.length, 'bytes');
