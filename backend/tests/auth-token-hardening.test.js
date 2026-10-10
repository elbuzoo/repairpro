/**
 * Suite #17: auth token hardening tests.
 *
 * Regression coverage for four auth-layer bugs scoped and fixed 2026-10,
 * each confirmed empirically against `repairpro_test` before fixing:
 *
 *  1. A refresh token was accepted as an access token. Both are signed with
 *     the same secret and `authenticate()` only needed a valid signature
 *     plus a `userId` claim, so the 30-day refresh token worked as a Bearer
 *     token on any protected route -- including after logout. Fixed with a
 *     `type` claim ('access' | 'refresh') checked on both sides.
 *  2. A new login did not invalidate the previous refresh token. The stored
 *     hash was bcrypt, which only reads the first 72 bytes, and a JWT's
 *     first 72 bytes are identical for every token issued to the same user.
 *     Fixed by storing a SHA-256 hash and adding a `jti` to each token.
 *  3. A non-string `email`/`password` in login/signup returned a raw 500
 *     (`email.toLowerCase is not a function`) instead of a 400.
 *  4. `JWT_SECRET` silently fell back to a hardcoded string when unset, in
 *     any environment. It now refuses to load when NODE_ENV=production.
 *
 * Note: login and signup share one rate limiter (20 requests / 15 min per
 * process) -- keep the number of login/signup calls in this file well
 * under that.
 *
 * Same dedicated `repairpro_test` database as suites #1-16. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { api, signupCompany, getBaseUrl, JWT_SECRET, jwt } from './helpers/testApp.js';
import { query } from '../services/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let company;

before(async () => {
  await getBaseUrl();
  company = await signupCompany();
});

after(() => {
  setImmediate(() => process.exit(0));
});

function login(owner) {
  return api('POST', '/api/auth/login', { body: { email: owner.email, password: owner.password } });
}

describe('Token type separation', () => {
  it('rejects a refresh token used as a Bearer access token', async () => {
    const me = await api('GET', '/api/auth/me', { token: company.refreshToken });
    assert.equal(me.status, 401);

    const customers = await api('GET', '/api/customers', { token: company.refreshToken });
    assert.equal(customers.status, 401);
  });

  it('rejects an access token used as a refresh token', async () => {
    const res = await api('POST', '/api/auth/refresh', { body: { refreshToken: company.token } });
    assert.equal(res.status, 401);
  });

  it('rejects a correctly signed token with no type claim (pre-fix token shape)', async () => {
    const legacyAccess = jwt.sign(
      { userId: company.userId, companyId: company.companyId, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '8h' }
    );
    const asAccess = await api('GET', '/api/auth/me', { token: legacyAccess });
    assert.equal(asAccess.status, 401);

    const legacyRefresh = jwt.sign({ userId: company.userId }, JWT_SECRET, { expiresIn: '30d' });
    const asRefresh = await api('POST', '/api/auth/refresh', { body: { refreshToken: legacyRefresh } });
    assert.equal(asRefresh.status, 401);
  });

  it('issues an access token from /refresh that works on a protected route', async () => {
    const res = await api('POST', '/api/auth/refresh', { body: { refreshToken: company.refreshToken } });
    assert.equal(res.status, 200);
    assert.equal(jwt.decode(res.data.accessToken).type, 'access');

    const me = await api('GET', '/api/auth/me', { token: res.data.accessToken });
    assert.equal(me.status, 200);
  });
});

describe('Refresh token rotation on login', () => {
  it('invalidates the previous refresh token when the same user logs in again', async () => {
    const owner = await signupCompany();

    // Back-to-back, no delay: the original bug only reproduced for tokens
    // issued close together.
    const first = await login(owner);
    const second = await login(owner);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.notEqual(first.data.refreshToken, second.data.refreshToken);

    const signupToken = await api('POST', '/api/auth/refresh', { body: { refreshToken: owner.refreshToken } });
    assert.equal(signupToken.status, 401);

    const oldToken = await api('POST', '/api/auth/refresh', { body: { refreshToken: first.data.refreshToken } });
    assert.equal(oldToken.status, 401);

    const currentToken = await api('POST', '/api/auth/refresh', { body: { refreshToken: second.data.refreshToken } });
    assert.equal(currentToken.status, 200);
  });

  it('stores a SHA-256 hash of the refresh token, never the token itself', async () => {
    const owner = await signupCompany();
    const [rows] = await query('SELECT refresh_token_hash FROM users WHERE id = ?', [owner.userId]);
    assert.match(rows[0].refresh_token_hash, /^[0-9a-f]{64}$/);
    assert.notEqual(rows[0].refresh_token_hash, owner.refreshToken);
  });

  it('rejects a refresh token after logout, as an access token too', async () => {
    const owner = await signupCompany();
    const logout = await api('POST', '/api/auth/logout', { token: owner.token });
    assert.equal(logout.status, 200);

    const refresh = await api('POST', '/api/auth/refresh', { body: { refreshToken: owner.refreshToken } });
    assert.equal(refresh.status, 401);

    const asBearer = await api('GET', '/api/auth/me', { token: owner.refreshToken });
    assert.equal(asBearer.status, 401);
  });
});

describe('Non-string credential input', () => {
  for (const [label, body] of [
    ['a numeric email', { email: 12345, password: 'TestPass123!' }],
    ['an object password', { email: 'someone@example.com', password: { $ne: '' } }],
    ['an array email', { email: ['someone@example.com'], password: 'TestPass123!' }]
  ]) {
    it(`login rejects ${label} with 400, not 500`, async () => {
      const res = await api('POST', '/api/auth/login', { body });
      assert.equal(res.status, 400);
    });
  }

  for (const [label, overrides] of [
    ['a numeric email', { email: 12345 }],
    ['a numeric password', { password: 1234567890 }],
    ['an object company_name', { company_name: { name: 'x' } }]
  ]) {
    it(`signup rejects ${label} with 400, not 500`, async () => {
      const res = await api('POST', '/api/auth/signup', {
        body: {
          company_name: 'Type Check Co',
          first_name: 'Ty',
          last_name: 'Pe',
          email: `type-check-${Date.now()}@example.com`,
          password: 'TestPass123!',
          ...overrides
        }
      });
      assert.equal(res.status, 400);
    });
  }

  it('refresh rejects a non-string refresh token with 401, not 500', async () => {
    const res = await api('POST', '/api/auth/refresh', { body: { refreshToken: { a: 1 } } });
    assert.equal(res.status, 401);
  });
});

describe('JWT_SECRET in production', () => {
  // Loads middleware/auth.js in a child process from a directory with no
  // .env file, so dotenv can't supply a JWT_SECRET behind the test's back.
  function loadAuthMiddleware(extraEnv) {
    const env = { ...process.env, ...extraEnv };
    if (!('JWT_SECRET' in extraEnv)) delete env.JWT_SECRET;
    const url = pathToFileURL(path.join(__dirname, '../middleware/auth.js')).href;
    return new Promise((resolve) => {
      execFile(
        process.execPath,
        ['--input-type=module', '-e', `await import(${JSON.stringify(url)}); process.exit(0);`],
        { env, cwd: os.tmpdir() },
        (err, _stdout, stderr) => resolve({ code: err ? err.code : 0, stderr })
      );
    });
  }

  it('refuses to load without JWT_SECRET when NODE_ENV=production', async () => {
    const res = await loadAuthMiddleware({ NODE_ENV: 'production' });
    assert.notEqual(res.code, 0);
    assert.match(res.stderr, /JWT_SECRET must be set/);
  });

  it('loads normally in production when JWT_SECRET is set', async () => {
    const res = await loadAuthMiddleware({ NODE_ENV: 'production', JWT_SECRET: 'a-real-secret' });
    assert.equal(res.code, 0, res.stderr);
  });

  it('still falls back to the dev secret outside production', async () => {
    const res = await loadAuthMiddleware({ NODE_ENV: 'development' });
    assert.equal(res.code, 0, res.stderr);
  });
});
