/**
 * RepairPro — Servicio de Base de Datos MySQL
 * Crea un pool de conexiones con mysql2/promise y exporta
 * las funciones `query` y `transaction` que consumen las rutas.
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// ── Pool de conexiones ──────────────────────────────────────────────────────
export const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               Number(process.env.DB_PORT) || 3306,
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASSWORD || '',
  database:           process.env.DB_NAME     || 'repairpro',
  waitForConnections: true,
  connectionLimit:    20,
  queueLimit:         0,
  timezone:           '+00:00',
  decimalNumbers:     true,
  dateStrings:        false,
  multipleStatements: false,
});

/**
 * Verifica la conexión al arrancar el servidor.
 * Lanza un error si no puede conectarse, deteniendo el proceso.
 */
export async function connectDB() {
  const conn = await pool.getConnection();
  console.log(
    `✅ MySQL conectado: ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 3306} — DB: ${process.env.DB_NAME || 'repairpro'}`
  );
  conn.release();
}

/**
 * Ejecuta una consulta SQL parametrizada.
 *
 * @param {string} sql    - Sentencia SQL con placeholders `?`
 * @param {Array}  params - Valores para los placeholders
 * @returns {Promise<[rows, fields]>}
 *
 * @example
 * const [rows] = await query('SELECT * FROM customers WHERE id = ?', [1]);
 */
export async function query(sql, params = []) {
  try {
    return await pool.execute(sql, params);
  } catch (err) {
    console.error('[DB] Error en query:', err.message);
    console.error('[DB] SQL:', sql);
    throw err;
  }
}

/**
 * Ejecuta múltiples operaciones dentro de una transacción MySQL.
 * Hace commit automático si el callback termina sin error,
 * o rollback si lanza una excepción.
 *
 * @param {function(conn: Connection): Promise<any>} callback
 * @returns {Promise<any>} - El valor retornado por el callback
 *
 * @example
 * const result = await transaction(async (conn) => {
 *   await conn.execute('INSERT INTO invoices ...', [...]);
 *   await conn.execute('INSERT INTO invoice_items ...', [...]);
 *   return { success: true };
 * });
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
