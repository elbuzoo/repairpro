/**
 * Suite #26: the PWA app shell (offline support, stage 1).
 *
 * The service worker's update mechanism depends on two server-side promises,
 * and a regression in either one leaves installed clients stuck on an old
 * version with no obvious way out:
 *   1. /sw.js changes whenever any shell file changes (its version is a hash
 *      of their content) and is never cached by the browser;
 *   2. every file it tells the worker to precache really is served -- one
 *      404 makes cache.addAll() fail, and the new version never installs.
 * It must also never list anything under /api: stage 1 caches no data.
 *
 * shellManifest() is tested directly against a temporary folder; the rest
 * over real HTTP against the actual server. No database rows are created.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { getBaseUrl } from './helpers/testApp.js';
import { shellManifest } from '../services/appShell.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.join(__dirname, '../../frontend');

let baseUrl;

before(async () => { baseUrl = await getBaseUrl(); });
after(() => { setTimeout(() => process.exit(0), 100); });

// Runs the served script's two generated lines to read the values it carries.
function readGeneratedHeader(source) {
  const self = {};
  const header = source.split('\n').slice(0, 2).join('\n');
  new Function('self', header)(self);
  return self;
}

describe('GET /sw.js', () => {
  it('is JavaScript that the browser must revalidate every time', async () => {
    const res = await fetch(`${baseUrl}/sw.js`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /javascript/);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
  });

  it('carries a version and the full shell, read from disk, and nothing from /api', async () => {
    const source = await (await fetch(`${baseUrl}/sw.js`)).text();
    const { SHELL_VERSION, SHELL_FILES } = readGeneratedHeader(source);

    assert.match(SHELL_VERSION, /^[0-9a-f]{16}$/);
    for (const f of ['/index.html', '/app.js', '/styles.css', '/manifest.json']) {
      assert.ok(SHELL_FILES.includes(f), `${f} missing from the shell`);
    }
    for (const f of fs.readdirSync(path.join(frontendDir, 'components'))) {
      assert.ok(SHELL_FILES.includes(`/components/${f}`), `component ${f} missing from the shell`);
    }
    for (const f of fs.readdirSync(path.join(frontendDir, 'i18n'))) {
      assert.ok(SHELL_FILES.includes(`/i18n/${f}`), `dictionary ${f} missing from the shell`);
    }
    assert.ok(SHELL_FILES.every(f => !f.startsWith('/api')), 'the shell must not include API data');
    // The worker's own logic follows the generated lines.
    assert.match(source, /addEventListener\('fetch'/);
  });

  it('is identical across requests while nothing changes', async () => {
    const a = await (await fetch(`${baseUrl}/sw.js`)).text();
    const b = await (await fetch(`${baseUrl}/sw.js`)).text();
    assert.equal(a, b);
  });

  it('lists only files the server really serves (one 404 would block every update)', async () => {
    const { SHELL_FILES } = readGeneratedHeader(await (await fetch(`${baseUrl}/sw.js`)).text());
    for (const f of SHELL_FILES) {
      const res = await fetch(`${baseUrl}${f}`);
      assert.equal(res.status, 200, `${f} answered ${res.status}`);
      await res.arrayBuffer();
    }
  });
});

describe('shellManifest() versioning', () => {
  function makeShell() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-shell-'));
    for (const sub of ['components', 'i18n', 'icons']) fs.mkdirSync(path.join(dir, sub));
    for (const f of ['index.html', 'app.js', 'styles.css', 'manifest.json']) fs.writeFileSync(path.join(dir, f), f);
    fs.writeFileSync(path.join(dir, 'components/a.js'), 'export const a = 1;');
    fs.writeFileSync(path.join(dir, 'i18n/en.json'), '{"a":"A"}');
    fs.writeFileSync(path.join(dir, 'icons/icon-192.png'), 'png');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'not part of the shell');
    return dir;
  }

  it('changes when the content of any shell file changes', () => {
    const dir = makeShell();
    try {
      const before = shellManifest(dir).version;
      fs.writeFileSync(path.join(dir, 'i18n/en.json'), '{"a":"Changed"}');
      assert.notEqual(shellManifest(dir).version, before);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('picks up a new component without editing any list', () => {
    const dir = makeShell();
    try {
      const before = shellManifest(dir);
      fs.writeFileSync(path.join(dir, 'components/b.js'), 'export const b = 2;');
      const after = shellManifest(dir);
      assert.ok(after.files.includes('/components/b.js'));
      assert.notEqual(after.version, before.version);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('ignores files outside the shell', () => {
    const dir = makeShell();
    try {
      const before = shellManifest(dir).version;
      fs.writeFileSync(path.join(dir, 'notes.txt'), 'edited, still not part of the shell');
      assert.equal(shellManifest(dir).version, before);
      assert.ok(!shellManifest(dir).files.includes('/notes.txt'));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('GET /manifest.json', () => {
  it('describes an installable, standalone app with real icons', async () => {
    const res = await fetch(`${baseUrl}/manifest.json`);
    assert.equal(res.status, 200);
    const manifest = await res.json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.ok(manifest.name && manifest.short_name);

    const sizes = manifest.icons.map(i => i.sizes);
    assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
    assert.ok(manifest.icons.some(i => i.purpose === 'maskable'));
    for (const icon of manifest.icons) {
      const img = await fetch(`${baseUrl}${icon.src}`);
      assert.equal(img.status, 200, `${icon.src} answered ${img.status}`);
      assert.equal(img.headers.get('content-type'), 'image/png');
      const bytes = Buffer.from(await img.arrayBuffer());
      assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    }
  });

  it('is linked from index.html', async () => {
    const html = await (await fetch(`${baseUrl}/`)).text();
    assert.match(html, /<link rel="manifest" href="\/manifest.json">/);
  });
});
