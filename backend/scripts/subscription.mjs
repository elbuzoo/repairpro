/**
 * Operator tool for subscriptions (payment is collected outside the app).
 *
 *   npm run subscription -- list
 *   npm run subscription -- paid  <company id> <YYYY-MM-DD>   record payment through a date
 *   npm run subscription -- trial <company id> <YYYY-MM-DD>   extend (or end) the free trial
 *
 * Runs against the database in .env -- point DB_* at production to use it there.
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { subscriptionStatus } from '../services/subscription.js';
import { dbSslConfig } from '../config/env.js';

const [command, companyId, date] = process.argv.slice(2);
const usage = () => {
  console.error('Usage: subscription list | paid <company id> <YYYY-MM-DD> | trial <company id> <YYYY-MM-DD>');
  process.exit(1);
};
if (!['list', 'paid', 'trial'].includes(command)) usage();

const conn = await mysql.createConnection({
  host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME, ssl: dbSslConfig()
});

try {
  if (command !== 'list') {
    if (!/^\d+$/.test(companyId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(Date.parse(date))) usage();
    const column = command === 'paid' ? 'paid_through' : 'trial_ends_at';
    const [result] = await conn.query(`UPDATE companies SET ${column} = ? WHERE id = ?`, [date, companyId]);
    if (!result.affectedRows) {
      console.error(`No company with id ${companyId}.`);
      process.exitCode = 1;
    } else {
      console.log(`Company ${companyId}: ${column} set to ${date}.`);
    }
  }

  const [rows] = await conn.query(
    `SELECT c.id, c.name, c.trial_ends_at, c.paid_through,
            (SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id
             WHERE u.company_id = c.id AND r.name = 'admin' ORDER BY u.id LIMIT 1) AS admin_email
     FROM companies c ${command === 'list' ? '' : 'WHERE c.id = ?'} ORDER BY c.id`,
    command === 'list' ? [] : [companyId]
  );
  console.table(rows.map(c => {
    const s = subscriptionStatus(c);
    return { id: c.id, company: c.name, admin: c.admin_email, status: s.status, trial_ends: s.trialEndsAt, paid_through: s.paidThrough };
  }));
} finally {
  await conn.end();
}
