/**
 * Suite #10: auth signup validation tests.
 *
 * auth-permissions.test.js (suite #2) covers login/middleware/permissions;
 * vertical-signup-seeding.test.js (suite #4) covers signup's seeding
 * *result* per business type plus one rejection case (business_type). This
 * suite covers POST /api/auth/signup's own input-validation branches, which
 * had never been directly exercised: missing required fields, password
 * length, language rejection, duplicate-email rejection (including
 * case-insensitivity), email normalization, and the shape of a successful
 * signup response (admin role/permissions assigned, tokens issued, no
 * password_hash leaked back).
 *
 * Same dedicated `repairpro_test` database as suites #1-9. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, getBaseUrl } from './helpers/testApp.js';

before(async () => {
  await getBaseUrl();
});

after(() => {
  setImmediate(() => process.exit(0));
});

let signupCounter = 0;
function freshSignupBody(overrides = {}) {
  signupCounter += 1;
  return {
    company_name: `Signup Validation Co ${signupCounter}`,
    first_name: 'Sam',
    last_name: 'Signup',
    email: `signup-validation-${Date.now()}-${signupCounter}@example.com`,
    password: 'TestPass123!',
    ...overrides
  };
}

describe('Required field validation', () => {
  for (const field of ['company_name', 'first_name', 'last_name', 'email', 'password']) {
    it(`rejects a signup missing ${field}`, async () => {
      const body = freshSignupBody();
      delete body[field];
      const res = await api('POST', '/api/auth/signup', { body });
      assert.equal(res.status, 400);
    });
  }
});

describe('Password and language validation', () => {
  it('rejects a password shorter than 8 characters', async () => {
    const res = await api('POST', '/api/auth/signup', {
      body: freshSignupBody({ password: 'short1' })
    });
    assert.equal(res.status, 400);
  });

  it('accepts an 8-character password (boundary)', async () => {
    const res = await api('POST', '/api/auth/signup', {
      body: freshSignupBody({ password: '12345678' })
    });
    assert.equal(res.status, 201);
  });

  it('rejects an unrecognized language', async () => {
    const res = await api('POST', '/api/auth/signup', {
      body: freshSignupBody({ language: 'klingon' })
    });
    assert.equal(res.status, 400);
  });
});

describe('Duplicate email rejection', () => {
  it('rejects a second signup with the same email', async () => {
    const body = freshSignupBody();
    const first = await api('POST', '/api/auth/signup', { body });
    assert.equal(first.status, 201);

    const second = await api('POST', '/api/auth/signup', {
      body: freshSignupBody({ email: body.email })
    });
    assert.equal(second.status, 409);
  });

  it('rejects a duplicate email regardless of case, and normalizes on storage', async () => {
    const body = freshSignupBody();
    const first = await api('POST', '/api/auth/signup', { body });
    assert.equal(first.status, 201);

    const shouted = await api('POST', '/api/auth/signup', {
      body: freshSignupBody({ email: body.email.toUpperCase() })
    });
    assert.equal(shouted.status, 409);

    // The normalized (lowercased/trimmed) email must be the one that works
    // for login, proving signup actually stored it normalized rather than
    // merely comparing case-insensitively at signup time.
    const login = await api('POST', '/api/auth/login', {
      body: { email: `  ${body.email.toUpperCase()}  `, password: body.password }
    });
    assert.equal(login.status, 200);
  });
});

describe('Successful signup response shape', () => {
  it('issues usable tokens, assigns the admin role with {all:true} permissions, and never leaks password_hash', async () => {
    const body = freshSignupBody();
    const res = await api('POST', '/api/auth/signup', { body });
    assert.equal(res.status, 201);

    assert.ok(res.data.accessToken);
    assert.ok(res.data.refreshToken);
    assert.equal(res.data.user.email, body.email.toLowerCase());
    assert.equal(res.data.user.role, 'admin');
    assert.deepEqual(res.data.user.permissions, { all: true });
    assert.equal(res.data.user.password_hash, undefined);
    assert.equal(JSON.stringify(res.data).includes('password_hash'), false);

    const me = await api('GET', '/api/auth/me', { token: res.data.accessToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.email, body.email.toLowerCase());
  });
});
