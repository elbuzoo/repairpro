import 'dotenv/config';
import mysql from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

const [tables] = await conn.query('SHOW TABLES');
const names = tables.map(t => Object.values(t)[0]).sort();

const lines = [];
lines.push('-- ================================================================');
lines.push('-- RepairPro -- Full MySQL Schema (DDL only, no seed data)');
lines.push('--');
lines.push(`-- Regenerated ${new Date().toISOString().slice(0, 10)} via a live SHOW CREATE TABLE dump`);
lines.push('-- of the actual running dev database, to replace a schema.sql that had');
lines.push('-- drifted out of sync with reality (missing the PHASE 4 vertical-config');
lines.push('-- columns/tables, per-company appliance_categories/repair_statuses, the');
lines.push('-- i18n Company.language column, etc.). Schema changes are hand-written');
lines.push('-- ALTER TABLE files in database/migrations/ (`npx prisma db push` fails on');
lines.push('-- MySQL 8 because of the JSON column defaults), mirrored in schema.prisma;');
lines.push('-- this file is not edited by hand -- regenerate it after applying one.');
lines.push('--');
lines.push('-- Seed data is NOT included here -- it lives in backend/prisma/seed.js');
lines.push('-- (run `node prisma/seed.js` after creating the schema, or sign up a real');
lines.push('-- company through the app to get per-vertical seed data instead).');
lines.push('--');
lines.push('-- Usage:');
lines.push('--   mysql -u root -p < database/schema.sql');
lines.push('-- ================================================================');
lines.push('');
lines.push('CREATE DATABASE IF NOT EXISTS repairpro');
lines.push('  CHARACTER SET utf8mb4');
lines.push('  COLLATE utf8mb4_unicode_ci;');
lines.push('');
lines.push('USE repairpro;');
lines.push('');
lines.push('SET FOREIGN_KEY_CHECKS = 0;');
lines.push('');

for (const name of names) {
  const [[row]] = await conn.query(`SHOW CREATE TABLE \`${name}\``);
  // Strip the live dev DB's accumulated AUTO_INCREMENT counter -- a fresh
  // install shouldn't start IDs wherever this particular dev database
  // happens to have left off.
  const ddl = row['Create Table'].replace(/\s+AUTO_INCREMENT=\d+/, '');
  lines.push(`-- ── ${name.toUpperCase()} ${'─'.repeat(Math.max(0, 70 - name.length))}`);
  lines.push(`DROP TABLE IF EXISTS \`${name}\`;`);
  lines.push(ddl + ';');
  lines.push('');
}

lines.push('SET FOREIGN_KEY_CHECKS = 1;');
lines.push('');

const outPath = path.join(__dirname, '../../database/schema.sql');
fs.writeFileSync(outPath, lines.join('\n'));
console.log('wrote', outPath, '--', names.length, 'tables,', lines.join('\n').split('\n').length, 'lines');

await conn.end();
