/**
 * Suite #25: a tripwire on writes to invoice_items.
 *
 * Invoice lines are immutable on purpose: stock leaves inventory once, when
 * an invoice leaves draft (services/invoiceStock.js), computed from its lines.
 * If lines could change afterwards without stock being adjusted, inventory
 * would drift silently -- and months later nobody could tell why.
 *
 * This is pure static analysis (no HTTP, no DB), like the i18n parity suite.
 * It scans every backend source file for SQL or Prisma writes to
 * invoice_items and fails on any that is not on the known list below. The
 * runtime half of the guard is tests/helpers/stockInvariant.js, checked after
 * every test of suite #24.
 *
 * Tripped this? You are adding a way to change invoice lines. That is fine,
 * but the same change must adjust inventory.quantity_on_hand by the
 * difference for any invoice that has left draft, record the matching
 * inventory_movements row with the invoice_id, and call
 * assertStockInvariant() from tests that exercise it. Then add the new write
 * to ALLOWED below. See CLAUDE.md, "Invoices take stock out of inventory".
 *
 * A tripwire, not a SQL parser: it matches the usual statement shapes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const WRITE_PATTERNS = [
  /\b(?:INSERT|REPLACE)\s+(?:IGNORE\s+)?INTO\s+`?invoice_items`?/gi,
  /\bUPDATE\s+(?:IGNORE\s+)?`?invoice_items`?/gi,
  /\bDELETE\s+(?:\w+\s+)?FROM\s+`?invoice_items`?/gi,
  /\bTRUNCATE\s+(?:TABLE\s+)?`?invoice_items`?/gi,
  /\binvoiceItem\s*\.\s*(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\b/g
];

// file (relative to backend/) -> how many writes it may contain, and why.
const ALLOWED = {
  // POST /invoices: lines are written once, with a new draft invoice.
  'routes/invoices.js': 1,
  // Demo data only; its lines have no inventory_id. Never run in production.
  'prisma/seed.js': 1
};

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'tests', '.git'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(c|m)?js$/.test(entry.name)) out.push(full);
  }
  return out;
}

function writesIn(file) {
  const text = readFileSync(file, 'utf8');
  return WRITE_PATTERNS.flatMap(re => [...text.matchAll(re)].map(m => {
    const lineNo = text.slice(0, m.index).split('\n').length;
    return `${m[0].replace(/\s+/g, ' ')} (line ${lineNo})`;
  }));
}

describe('invoice_items is written only where stock is accounted for', () => {
  const found = {};
  for (const file of sourceFiles(backendDir)) {
    const writes = writesIn(file);
    if (writes.length) found[path.relative(backendDir, file).split(path.sep).join('/')] = writes;
  }

  it('the scan actually sees the known writes (guards against a broken scan)', () => {
    for (const file of Object.keys(ALLOWED)) {
      assert.ok(found[file], `expected to find the known invoice_items write in ${file}`);
    }
  });

  it('no file writes invoice_items more often than its allowance', () => {
    const unexpected = Object.entries(found)
      .filter(([file, writes]) => writes.length > (ALLOWED[file] || 0))
      .map(([file, writes]) => ({ file, allowed: ALLOWED[file] || 0, writes }));
    assert.deepEqual(unexpected, [],
      'New write to invoice_items. Invoice lines are immutable because stock is taken from them once, ' +
      'when the invoice leaves draft. Any edit must adjust inventory.quantity_on_hand by the difference ' +
      'and record the inventory_movements row with the invoice_id -- read the header of this file and ' +
      'CLAUDE.md ("Invoices take stock out of inventory") before raising the allowance.');
  });

  it('the patterns catch the statement shapes an edit route would use', () => {
    const samples = [
      'UPDATE invoice_items SET quantity = ? WHERE id = ?',
      'DELETE FROM invoice_items WHERE invoice_id = ?',
      'DELETE ii FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id',
      'INSERT INTO `invoice_items` (invoice_id) VALUES (?)',
      'REPLACE INTO invoice_items VALUES (?)',
      'await prisma.invoiceItem.updateMany({})'
    ];
    for (const s of samples) {
      assert.ok(WRITE_PATTERNS.some(re => { re.lastIndex = 0; return re.test(s); }), s);
    }
    for (const s of ['SELECT * FROM invoice_items WHERE invoice_id = ?', 'JOIN invoice_items ii ON ii.invoice_id = inv.id']) {
      assert.ok(!WRITE_PATTERNS.some(re => { re.lastIndex = 0; return re.test(s); }), s);
    }
  });
});
