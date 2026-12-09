/**
 * Suite #28: the database session runs in UTC.
 *
 * The pool tells mysql2 that values come back in UTC (`timezone: '+00:00'`),
 * but MySQL converts TIMESTAMP columns (created_at, last_login_at, ...) to the
 * *session* time zone, which defaults to the server's own. On a server outside
 * UTC every timestamp reached the app shifted by the offset (4 hours early in
 * the Dominican Republic: a stock out made a minute ago showed "4 hours ago"),
 * and NOW()/CURDATE() ran in local time instead of the UTC day the rest of the
 * code assumes. services/db.js now sets the session time_zone on every pool
 * connection.
 *
 * On a server already in UTC these pass with or without the fix; they fail
 * only where the server's zone differs.
 */
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
// First, so services/db.js connects to repairpro_test.
import './helpers/testApp.js';
import { pool, query } from '../services/db.js';

after(async () => { await pool.end(); });

describe('Database session time zone', () => {
  it('every pool connection uses +00:00, including several held at once', async () => {
    const conns = await Promise.all(Array.from({ length: 5 }, () => pool.getConnection()));
    try {
      for (const conn of conns) {
        const [[row]] = await conn.query('SELECT @@session.time_zone AS tz');
        assert.equal(row.tz, '+00:00');
      }
    } finally {
      conns.forEach(c => c.release());
    }
  });

  it('NOW() is the UTC time', async () => {
    const [[row]] = await query('SELECT TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS diff');
    assert.equal(Number(row.diff), 0);
  });

  it('a TIMESTAMP written now reads back as now', async () => {
    const [[row]] = await query('SELECT CURRENT_TIMESTAMP AS raw');
    const skew = Math.abs(new Date(row.raw).getTime() - Date.now());
    assert.ok(skew < 60_000, `timestamp is ${Math.round(skew / 60000)} minutes off`);
  });
});
