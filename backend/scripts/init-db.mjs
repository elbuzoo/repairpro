/**
 * RepairPro - First-run database setup for a deployed environment.
 *
 * Creates any table from database/schema.sql that does not exist yet and
 * inserts the default roles that are missing. Safe to run on every deploy:
 * it never drops, alters or overwrites anything that is already there.
 * (database/schema.sql itself is NOT safe to pipe into a live database --
 * it starts every table with DROP TABLE IF EXISTS.)
 *
 * It does not migrate existing tables. After a schema change, apply the
 * change to the deployed database separately.
 *
 * No demo data: prisma/seed.js creates a demo company with a published
 * password and must never be run against a production database.
 *
 * Run with `npm run db:init` from backend/.
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbSslConfig } from '../config/env.js';
import { DEFAULT_ROLES } from '../config/roles.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ddl = fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8');
const tables = [...ddl.matchAll(/^CREATE TABLE (`\w+`) \([\s\S]*?^\) ENGINE[^;]*;/gm)];
if (!tables.length) throw new Error('No CREATE TABLE statements found in database/schema.sql');

const conn = await mysql.createConnection({
  host:     process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'repairpro',
  ssl:      dbSslConfig()
});

try {
  const [existingRows] = await conn.query('SHOW TABLES');
  const existing = new Set(existingRows.map(r => Object.values(r)[0]));

  // The file lists tables alphabetically, not in dependency order.
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  let created = 0;
  for (const [statement, name] of tables) {
    if (existing.has(name.replaceAll('`', ''))) continue;
    await conn.query(statement.replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS'));
    created += 1;
  }
  await conn.query('SET FOREIGN_KEY_CHECKS = 1');

  let rolesAdded = 0;
  for (const role of DEFAULT_ROLES) {
    const [result] = await conn.execute(
      `INSERT INTO roles (id, name, display_name, permissions)
       SELECT ?, ?, ?, ? FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = ?)`,
      [role.id, role.name, role.displayName, JSON.stringify(role.permissions), role.name]
    );
    rolesAdded += result.affectedRows;
  }

  console.log(`✅ Database ready: ${created} of ${tables.length} tables created, ${rolesAdded} of ${DEFAULT_ROLES.length} roles added.`);
} finally {
  await conn.end();
}
