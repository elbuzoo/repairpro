/**
 * Boots the real Express app against the dedicated repairpro_test database
 * and exposes a small HTTP helper for tests to call it over real requests
 * (no supertest dependency -- the project avoids adding new deps where the
 * existing stack, or here plain fetch, already covers it).
 */
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.join(__dirname, '../../.env') });
process.env.DB_NAME = 'repairpro_test';
process.env.PORT = process.env.TEST_PORT || '3910';
process.env.NODE_ENV = 'test';

let baseUrlPromise;

async function boot() {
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
 * Signs up a fresh company + admin user and returns { companyId, token }.
 */
export async function signupCompany(businessType = 'appliance_repair') {
  signupCounter += 1;
  const email = `tenant-test-${Date.now()}-${signupCounter}@example.com`;
  const { status, data } = await api('POST', '/api/auth/signup', {
    body: {
      company_name: `Tenant Test Co ${signupCounter}`,
      first_name: 'Test',
      last_name: 'Admin',
      email,
      password: 'TestPass123!',
      business_type: businessType
    }
  });
  if (status !== 201) {
    throw new Error(`Signup failed (${status}): ${JSON.stringify(data)}`);
  }
  return { companyId: data.user.companyId, token: data.accessToken };
}
