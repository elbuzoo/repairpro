/**
 * Suite #5: i18n key-parity check.
 *
 * Pure static analysis -- no HTTP, no DB, doesn't need testApp.js. The
 * lightweight i18n system (see CLAUDE.md's "Localization rules") fails
 * *open*: t() falls back to English silently when a key is missing from a
 * locale's dictionary (frontend/app.js's resolveKey/t()), so a translator
 * (or a copy/paste error while adding a 21st language) dropping a key never
 * shows up as a visible bug -- it just quietly renders English in one
 * corner of one locale. This suite makes that failure loud instead: every
 * frontend/i18n/*.json file must have exactly the same set of dot-path
 * keys as en.json (no missing keys, no orphaned/stale ones either).
 *
 * Also checks that the several independently-maintained "list of supported
 * languages" (frontend/app.js's SUPPORTED_LOCALES, both backend routes'
 * ALLOWED_LANGUAGES, index.html's signup dropdown, and
 * frontend/components/settings.js's Display Language dropdown) all agree
 * with each other and with the actual set of frontend/i18n/*.json files --
 * every one of these was hand-edited once per language across ~20 sessions,
 * so drift between them is a real, plausible failure mode this guards
 * against going forward.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, '../..');
const i18nDir = path.join(repoRoot, 'frontend/i18n');

function flatten(obj, prefix = '') {
  const keys = new Set();
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      for (const nested of flatten(v, full)) keys.add(nested);
    } else {
      keys.add(full);
    }
  }
  return keys;
}

function diffSets(a, b) {
  const onlyInA = [...a].filter(k => !b.has(k)).sort();
  const onlyInB = [...b].filter(k => !a.has(k)).sort();
  return { onlyInA, onlyInB };
}

const localeFiles = fs.readdirSync(i18nDir).filter(f => f.endsWith('.json')).sort();
const localeCodes = localeFiles.map(f => f.replace(/\.json$/, ''));

const enJson = JSON.parse(fs.readFileSync(path.join(i18nDir, 'en.json'), 'utf8'));
const enKeys = flatten(enJson);

function extractQuotedList(fileContent, arrayVarPattern) {
  const match = fileContent.match(arrayVarPattern);
  if (!match) return null;
  return [...match[1].matchAll(/'([a-z-]+)'|"([a-z-]+)"/g)].map(m => m[1] || m[2]);
}

describe('i18n dictionary key parity (every locale vs. en.json)', () => {
  it('en.json exists as the reference dictionary', () => {
    assert.ok(localeFiles.includes('en.json'));
  });

  for (const file of localeFiles) {
    if (file === 'en.json') continue;
    it(`${file} has exactly the same keys as en.json`, () => {
      const raw = fs.readFileSync(path.join(i18nDir, file), 'utf8');
      let json;
      try {
        json = JSON.parse(raw);
      } catch (err) {
        assert.fail(`${file} is not valid JSON: ${err.message}`);
      }
      const keys = flatten(json);
      const { onlyInA: missing, onlyInB: extra } = diffSets(enKeys, keys);
      assert.deepEqual(
        { missing, extra },
        { missing: [], extra: [] },
        `${file}: missing keys ${JSON.stringify(missing)}, orphaned keys ${JSON.stringify(extra)}`
      );
    });
  }
});

describe('supported-language lists stay in sync', () => {
  it('frontend/app.js SUPPORTED_LOCALES matches the actual frontend/i18n/*.json files', () => {
    const appJs = fs.readFileSync(path.join(repoRoot, 'frontend/app.js'), 'utf8');
    const list = extractQuotedList(appJs, /SUPPORTED_LOCALES\s*=\s*\[([^\]]+)\]/);
    assert.ok(list, 'could not find SUPPORTED_LOCALES array in frontend/app.js');
    assert.deepEqual([...list].sort(), [...localeCodes].sort());
  });

  it("backend/routes/auth.js ALLOWED_LANGUAGES matches the dictionary files", () => {
    const authJs = fs.readFileSync(path.join(repoRoot, 'backend/routes/auth.js'), 'utf8');
    const list = extractQuotedList(authJs, /ALLOWED_LANGUAGES\s*=\s*\[([^\]]+)\]/);
    assert.ok(list, 'could not find ALLOWED_LANGUAGES array in backend/routes/auth.js');
    assert.deepEqual([...list].sort(), [...localeCodes].sort());
  });

  it("backend/routes/settings.js ALLOWED_LANGUAGES matches the dictionary files", () => {
    const settingsJs = fs.readFileSync(path.join(repoRoot, 'backend/routes/settings.js'), 'utf8');
    const list = extractQuotedList(settingsJs, /ALLOWED_LANGUAGES\s*=\s*\[([^\]]+)\]/);
    assert.ok(list, 'could not find ALLOWED_LANGUAGES array in backend/routes/settings.js');
    assert.deepEqual([...list].sort(), [...localeCodes].sort());
  });

  it("index.html's signup language dropdown matches the dictionary files", () => {
    const html = fs.readFileSync(path.join(repoRoot, 'frontend/index.html'), 'utf8');
    const select = html.match(/<select id="signup-language"[^>]*>([\s\S]*?)<\/select>/);
    assert.ok(select, 'could not find #signup-language <select> in index.html');
    const values = [...select[1].matchAll(/<option value="([a-z-]+)"/g)].map(m => m[1]);
    assert.deepEqual([...values].sort(), [...localeCodes].sort());
  });

  it("components/settings.js's Display Language dropdown matches the dictionary files", () => {
    const settingsComponent = fs.readFileSync(path.join(repoRoot, 'frontend/components/settings.js'), 'utf8');
    const values = [...settingsComponent.matchAll(/<option value="([a-z-]+)" \$\{\(?co\.language/g)].map(m => m[1]);
    assert.ok(values.length > 0, 'could not find language <option> tags in components/settings.js');
    assert.deepEqual([...values].sort(), [...localeCodes].sort());
  });

  it('every dictionary defines auth.languages for every supported locale code', () => {
    for (const file of localeFiles) {
      const json = JSON.parse(fs.readFileSync(path.join(i18nDir, file), 'utf8'));
      const definedCodes = Object.keys(json.auth?.languages || {});
      assert.deepEqual(
        [...definedCodes].sort(),
        [...localeCodes].sort(),
        `${file}'s auth.languages doesn't list exactly the supported locale codes`
      );
    }
  });
});
