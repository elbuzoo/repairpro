/**
 * RepairPro - MySQL Database Service
 * Connection pooling via mysql2/promise
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { dbSslConfig } from '../config/env.js';

dotenv.config();

export const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               Number(process.env.DB_PORT) || 3306,
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASSWORD || '',
  database:           process.env.DB_NAME     || 'repairpro',
  ssl:                dbSslConfig(),
  waitForConnections: true,
  connectionLimit:    20,
  queueLimit:         0,
  timezone:           '+00:00',
  decimalNumbers:     true,
  dateStrings:        false
});

// `timezone` above only tells mysql2 how to read values; MySQL itself
// converts TIMESTAMP columns (created_at, last_login_at, ...) to the session
// time zone, which defaults to the server's. On a server outside UTC every
// timestamp then reached the app shifted by that offset, and NOW()/CURDATE()
// ran in local time. Set the session to UTC on every new connection; a
// connection runs its commands in order, so this runs before anything else
// on it. TIMESTAMP is stored in UTC, so no stored value changes.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

/**
 * Test the DB connection on startup.
 */
export async function connectDB() {
  const conn = await pool.getConnection();
  console.log(`✅ MySQL connected: ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 3306}`);
  conn.release();
}

/**
 * Execute a query with automatic error wrapping.
 * @param {string} sql
 * @param {Array}  params
 * @returns {Promise<[rows, fields]>}
 */
export async function query(sql, params = []) {
  try {
    return await pool.execute(sql, params);
  } catch (err) {
    console.error('DB query error:', err.message, '\nSQL:', sql);
    throw err;
  }
}

/**
 * Run multiple queries inside a single transaction.
 * @param {function(conn): Promise} callback
 */
export async function transaction(callback) {
  const conn = await pool.getConnection();
  await conn.beginTransaction();
  try {
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
