'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'media', 'katex');
const dist = path.join(root, 'node_modules', 'katex', 'dist');
const vendor = path.join(root, '..', 'renderer', 'vendor', 'katex');

fs.mkdirSync(out, { recursive: true });

function copyDir(from, to) {
  if (!fs.existsSync(from)) return false;
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
  return true;
}

const css = fs.existsSync(path.join(dist, 'katex.min.css'))
  ? path.join(dist, 'katex.min.css')
  : path.join(vendor, 'katex.min.css');
if (fs.existsSync(css)) fs.copyFileSync(css, path.join(out, 'katex.min.css'));

const fonts = fs.existsSync(path.join(dist, 'fonts'))
  ? path.join(dist, 'fonts')
  : path.join(vendor, 'fonts');
if (!copyDir(fonts, path.join(out, 'fonts'))) {
  throw new Error('KaTeX fonts not found; run npm install in extension/');
}