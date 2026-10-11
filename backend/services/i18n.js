/**
 * RepairPro - Server-side translations (emails and the invoice PDF)
 *
 * Reads the same dictionaries the frontend uses (frontend/i18n/<lang>.json),
 * so there is one set of translations and the key-parity suite covers both.
 * A missing language or key falls back to English, then to the key itself.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/i18n');
const cache = new Map();

function load(lang) {
  if (!/^[a-z]{2}$/.test(lang || '')) return null;
  if (!cache.has(lang)) {
    try {
      cache.set(lang, JSON.parse(fs.readFileSync(path.join(DIR, `${lang}.json`), 'utf8')));
    } catch {
      cache.set(lang, null);
    }
  }
  return cache.get(lang);
}

const lookup = (dict, key) => key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), dict);

/** @returns {(key: string, vars?: Record<string, string|number>) => string} */
export function translator(lang) {
  const local = load(lang);
  const en = load('en') || {};
  return (key, vars = {}) => {
    let text = lookup(local, key) ?? lookup(en, key) ?? key;
    for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{{${k}}}`, String(v));
    return text;
  };
}

// The invoice PDF uses the standard PDF fonts, which can only draw the
// Windows-1252 character set (Western European languages).
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export const isWinAnsi = (text) => [...String(text)].every(ch => ch.codePointAt(0) <= 0xFF || WINANSI_EXTRA.includes(ch));

/**
 * Translator for the PDF: the company's language when every label in `keys`
 * can be drawn, otherwise English for the whole document (never a mix).
 * @returns {{t: ReturnType<typeof translator>, locale: string}}
 */
export function pdfTranslator(lang, keys) {
  const t = translator(lang);
  if (load(lang) && keys.every(key => isWinAnsi(t(key)))) return { t, locale: lang };
  return { t: translator('en'), locale: 'en-US' };
}
