/**
 * RepairPro - One-time migration: make appliance_categories and repair_statuses
 * per-company instead of global, so onboarding can seed real per-company
 * defaults (see backend/config/verticals) and companies can customize their own.
 *
 * Safe to re-run: every step checks current state before acting.
 *
 * Usage:
 *   node backend/scripts/migrate-vertical-tables.js
 */
import { pool, transaction } from '../services/db.js';

async function columnExists(table, column) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].c > 0;
}

async function constraintExists(table, name) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    [table, name]
  );
  return rows[0].c > 0;
}

async function findUniqueIndexOnColumn(table, column) {
  const [rows] = await pool.query(
    `SELECT INDEX_NAME FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
       AND NON_UNIQUE = 0 AND INDEX_NAME <> 'PRIMARY'`,
    [table, column]
  );
  return rows.map(r => r.INDEX_NAME);
}

async function step1_addNullableColumns() {
  for (const table of ['appliance_categories', 'repair_statuses']) {
    if (await columnExists(table, 'company_id')) {
      console.log(`  [skip] ${table}.company_id already exists`);
      continue;
    }
    await pool.query(`ALTER TABLE ${table} ADD COLUMN company_id INT UNSIGNED NULL AFTER id`);
    console.log(`  [done] added ${table}.company_id (nullable)`);
  }
}

async function step2_backfillAndClone() {
  const [companyRows] = await pool.query('SELECT id FROM companies ORDER BY id');
  if (!companyRows.length) {
    console.log('  [skip] no companies in database');
    return;
  }
  const originCompanyId = companyRows[0].id;
  const otherCompanyIds = companyRows.slice(1).map(c => c.id);

  await transaction(async (conn) => {
    // Assign every existing (pre-migration, global) row to the origin company.
    const [catBackfill] = await conn.execute(
      'UPDATE appliance_categories SET company_id = ? WHERE company_id IS NULL',
      [originCompanyId]
    );
    const [statBackfill] = await conn.execute(
      'UPDATE repair_statuses SET company_id = ? WHERE company_id IS NULL',
      [originCompanyId]
    );
    console.log(`  [done] backfilled ${catBackfill.affectedRows} categories, ${statBackfill.affectedRows} statuses to company ${originCompanyId}`);

    if (!otherCompanyIds.length) return;

    const [categories] = await conn.execute(
      'SELECT name, icon FROM appliance_categories WHERE company_id = ?',
      [originCompanyId]
    );
    const [statuses] = await conn.execute(
      'SELECT name, display_name, color, sort_order FROM repair_statuses WHERE company_id = ?',
      [originCompanyId]
    );

    for (const companyId of otherCompanyIds) {
      const [existingCats] = await conn.execute(
        'SELECT COUNT(*) AS c FROM appliance_categories WHERE company_id = ?',
        [companyId]
      );
      if (existingCats[0].c === 0) {
        for (const c of categories) {
          await conn.execute(
            'INSERT INTO appliance_categories (company_id, name, icon) VALUES (?, ?, ?)',
            [companyId, c.name, c.icon]
          );
        }
        console.log(`  [done] cloned ${categories.length} categories for company ${companyId}`);
      }

      const [existingStatuses] = await conn.execute(
        'SELECT COUNT(*) AS c FROM repair_statuses WHERE company_id = ?',
        [companyId]
      );
      if (existingStatuses[0].c === 0) {
        for (const s of statuses) {
          await conn.execute(
            'INSERT INTO repair_statuses (company_id, name, display_name, color, sort_order) VALUES (?, ?, ?, ?, ?)',
            [companyId, s.name, s.display_name, s.color, s.sort_order]
          );
        }
        console.log(`  [done] cloned ${statuses.length} statuses for company ${companyId}`);
      }

      // Any appliance/work order belonging to this company but still pointing
      // at the origin company's category/status row (pre-migration data):
      // remap it to this company's own cloned row (matched by name).
      const [remappedAppliances] = await conn.execute(
        `UPDATE appliances a
         JOIN customers c ON c.id = a.customer_id
         JOIN appliance_categories old_cat ON old_cat.id = a.category_id
         JOIN appliance_categories new_cat ON new_cat.company_id = c.company_id AND new_cat.name = old_cat.name
         SET a.category_id = new_cat.id
         WHERE c.company_id = ? AND old_cat.company_id <> c.company_id`,
        [companyId]
      );
      if (remappedAppliances.affectedRows) {
        console.log(`  [done] remapped ${remappedAppliances.affectedRows} appliances to company ${companyId}'s own categories`);
      }

      const [remappedWorkOrders] = await conn.execute(
        `UPDATE work_orders wo
         JOIN repair_statuses old_stat ON old_stat.id = wo.status_id
         JOIN repair_statuses new_stat ON new_stat.company_id = wo.company_id AND new_stat.name = old_stat.name
         SET wo.status_id = new_stat.id
         WHERE wo.company_id = ? AND old_stat.company_id <> wo.company_id`,
        [companyId]
      );
      if (remappedWorkOrders.affectedRows) {
        console.log(`  [done] remapped ${remappedWorkOrders.affectedRows} work orders to company ${companyId}'s own statuses`);
      }
    }
  });
}

async function step3_enforceConstraints() {
  for (const table of ['appliance_categories', 'repair_statuses']) {
    const [[{ c: nullCount }]] = await pool.query(
      `SELECT COUNT(*) AS c FROM ${table} WHERE company_id IS NULL`
    );
    if (nullCount > 0) {
      throw new Error(`${table} still has ${nullCount} row(s) with NULL company_id — aborting before adding NOT NULL constraint.`);
    }
    const [[colInfo]] = await pool.query(
      `SELECT IS_NULLABLE FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'company_id'`,
      [table]
    );
    if (colInfo.IS_NULLABLE === 'YES') {
      await pool.query(`ALTER TABLE ${table} MODIFY COLUMN company_id INT UNSIGNED NOT NULL`);
      console.log(`  [done] ${table}.company_id is now NOT NULL`);
    } else {
      console.log(`  [skip] ${table}.company_id already NOT NULL`);
    }

    const fkName = `fk_${table}_company`;
    if (!(await constraintExists(table, fkName))) {
      await pool.query(
        `ALTER TABLE ${table} ADD CONSTRAINT ${fkName} FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE`
      );
      console.log(`  [done] added ${fkName}`);
    } else {
      console.log(`  [skip] ${fkName} already exists`);
    }
  }

  // repair_statuses.name was globally UNIQUE — replace with a per-company unique key.
  const oldUniqueIndexes = await findUniqueIndexOnColumn('repair_statuses', 'name');
  for (const idx of oldUniqueIndexes) {
    if (idx === 'uq_repair_statuses_company_name') continue;
    await pool.query(`ALTER TABLE repair_statuses DROP INDEX ${idx}`);
    console.log(`  [done] dropped old global unique index ${idx} on repair_statuses.name`);
  }

  const uniqueSpecs = [
    { table: 'appliance_categories', name: 'uq_appliance_categories_company_name', cols: '(company_id, name)' },
    { table: 'repair_statuses',      name: 'uq_repair_statuses_company_name',      cols: '(company_id, name)' }
  ];
  for (const { table, name, cols } of uniqueSpecs) {
    const [rows] = await pool.query(
      `SELECT COUNT(*) AS c FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [table, name]
    );
    if (rows[0].c === 0) {
      await pool.query(`ALTER TABLE ${table} ADD UNIQUE KEY ${name} ${cols}`);
      console.log(`  [done] added unique key ${name} on ${table}`);
    } else {
      console.log(`  [skip] unique key ${name} already exists on ${table}`);
    }
  }
}

async function main() {
  console.log('Step 1/3: add nullable company_id columns');
  await step1_addNullableColumns();

  console.log('Step 2/3: backfill origin company, clone defaults for other companies, remap stray references');
  await step2_backfillAndClone();

  console.log('Step 3/3: enforce NOT NULL + foreign keys + per-company unique constraints');
  await step3_enforceConstraints();

  console.log('Migration complete.');
  await pool.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
