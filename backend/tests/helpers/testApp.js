/**
 * Boots the real Express app against the dedicated repairpro_test database
 * and exposes a small HTTP helper for tests to call it over real requests
 * (no supertest dependency -- the project avoids adding new deps where the
 * existing stack, or here plain fetch, already covers it).
 */
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.join(__dirname, '../../.env') });
process.env.DB_NAME = 'repairpro_test';
process.env.NODE_ENV = 'test';
// PORT is deliberately NOT set here: `node --test` runs each test file in
// its own child process, so every file needs its own port. boot() below asks
// the OS for a free one (still overridable via TEST_PORT for a single manual
// run). The earlier `3900 + pid % 100` scheme collided on nearly every full
// run -- Windows pids are multiples of 4, so only 25 ports were in play --
// and a collision is silent: the second file's server fails to bind and its
// requests land on the first file's server, sharing that server's
// login/signup rate limiter until the two files together exceed it.

// Imported after the env overrides above (but before server.js is ever
// imported by boot()) so services/db.js's pool picks up DB_NAME=repairpro_test.
const { query } = await import('../../services/db.js');
const { JWT_SECRET } = await import('../../middleware/auth.js');
const jwt = (await import('jsonwebtoken')).default;

export { JWT_SECRET, jwt };

let baseUrlPromise;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function boot() {
  process.env.PORT = process.env.TEST_PORT || String(await findFreePort());
  await import('../../server.js');
  const baseUrl = `http://localhost:${process.env.PORT}`;

  // server.js's start() isn't awaited at module scope, so poll until it's
  // actually accepting connections instead of assuming it's ready.
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      await fetch(`${baseUrl}/api/verticals/config`);
      return baseUrl;
    } catch {
      await new Promise(r => setTimeout(r, 100));
    }
  }
  throw new Error('Test server did not become ready in time');
}

export function getBaseUrl() {
  if (!baseUrlPromise) baseUrlPromise = boot();
  return baseUrlPromise;
}

export async function api(method, urlPath, { token, body } = {}) {
  const baseUrl = await getBaseUrl();
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : undefined; } catch { data = text; }
  return { status: res.status, data };
}

let signupCounter = 0;

/**
 * Signs up a fresh company + admin user and returns
 * { companyId, token, refreshToken, email, password, userId }.
 */
export async function signupCompany(businessType = 'appliance_repair') {
  signupCounter += 1;
  // The pid matters: every test file runs in its own process with its own
  // counter, and two files signing up in the same millisecond collided (409).
  const email = `tenant-test-${Date.now()}-${process.pid}-${signupCounter}@example.com`;
  const password = 'TestPass123!';
  const { status, data } = await api('POST', '/api/auth/signup', {
    body: {
      company_name: `Tenant Test Co ${signupCounter}`,
      first_name: 'Test',
      last_name: 'Admin',
      email,
      password,
      business_type: businessType
    }
  });
  if (status !== 201) {
    throw new Error(`Signup failed (${status}): ${JSON.stringify(data)}`);
  }
  return {
    companyId: data.user.companyId,
    userId: data.user.id,
    token: data.accessToken,
    refreshToken: data.refreshToken,
    email,
    password
  };
}

/**
 * Inserts a user directly into the test DB under `company` with a seeded
 * role (there is no user-invite API in this app yet), then logs in for real
 * so the returned token is a genuine, freshly-issued JWT exercising the
 * actual login code path -- only user *creation* bypasses the (nonexistent)
 * API.
 */
export async function createUserWithRole(company, roleName, password = 'TestPass123!') {
  const [roleRows] = await query('SELECT id FROM roles WHERE name = ?', [roleName]);
  if (!roleRows.length) throw new Error(`Role not seeded: ${roleName}`);

  const email = `role-test-${roleName}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const passwordHash = await bcrypt.hash(password, 10);

  const [result] = await query(
    `INSERT INTO users (company_id, role_id, first_name, last_name, email, password_hash, is_active)
     VALUES (?, ?, 'Role', 'Tester', ?, ?, 1)`,
    [company.companyId, roleRows[0].id, email, passwordHash]
  );

  const login = await api('POST', '/api/auth/login', { body: { email, password } });
  if (login.status !== 200) {
    throw new Error(`Login failed for seeded ${roleName} user: ${JSON.stringify(login.data)}`);
  }

  return {
    userId: result.insertId,
    companyId: company.companyId,
    role: roleName,
    email,
    password,
    token: login.data.accessToken,
    refreshToken: login.data.refreshToken
  };
}

export async function setUserActive(userId, isActive) {
  await query('UPDATE users SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, userId]);
}
