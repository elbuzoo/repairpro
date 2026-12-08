/**
 * The PWA app shell: which frontend files the service worker precaches, and
 * a version derived from their content.
 *
 * /sw.js is served with these two values prepended (see server.js), so
 * editing any shell file changes the worker's bytes and browsers install the
 * new version -- no hand-bumped version number to forget. Files are read from
 * disk, so a new component or dictionary is picked up without editing a list.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const FIXED_FILES = ['index.html', 'app.js', 'styles.css', 'manifest.json'];
const SHELL_DIRS  = [
  { dir: 'components', ext: '.js' },
  { dir: 'i18n',       ext: '.json' },
  { dir: 'icons',      ext: '.png' }
];

function listShellFiles(frontendDir) {
  const files = [...FIXED_FILES];
  for (const { dir, ext } of SHELL_DIRS) {
    const entries = fs.readdirSync(path.join(frontendDir, dir)).filter(f => f.endsWith(ext)).sort();
    files.push(...entries.map(f => `${dir}/${f}`));
  }
  return files;
}

// Re-hashing ~1 MB on every update check would be cheap, but stat() is cheaper:
// the hash is recomputed only when a file's size or modification time changes.
const memo = new Map();

export function shellManifest(frontendDir) {
  const files = listShellFiles(frontendDir);
  const stats = files.map(f => fs.statSync(path.join(frontendDir, f)));
  const signature = files.map((f, i) => `${f}:${stats[i].size}:${stats[i].mtimeMs}`).join('|');

  const cached = memo.get(frontendDir);
  if (cached && cached.signature === signature) return cached.manifest;

  const hash = crypto.createHash('sha256');
  for (const f of files) {
    hash.update(f).update('\0').update(fs.readFileSync(path.join(frontendDir, f))).update('\0');
  }
  const manifest = {
    version: hash.digest('hex').slice(0, 16),
    files: files.map(f => (f === 'index.html' ? '/index.html' : `/${f}`))
  };
  memo.set(frontendDir, { signature, manifest });
  return manifest;
}

export function serviceWorkerSource(frontendDir) {
  const { version, files } = shellManifest(frontendDir);
  const body = fs.readFileSync(path.join(frontendDir, 'sw.js'), 'utf8');
  return `self.SHELL_VERSION = ${JSON.stringify(version)};\n`
       + `self.SHELL_FILES = ${JSON.stringify(files)};\n`
       + body;
}
