/**
 * Suite #18: staff user management tests.
 *
 * Covers routes/users.js (added 2026-10 -- before it, signup's single admin
 * was the only user a company could ever have through the API): listing a
 * company's users and the global role list, creating a user with a role,
 * editing name/role, deactivating and reactivating, the admin-only gate,
 * the self-protection rule (you cannot demote or deactivate yourself, which
 * is what keeps every company with at least one active admin), and tenant
 * isolation on every route.
 *
 * Note: login and signup share one rate limiter (20 requests / 15 min per
 * process) -- keep the number of login/signup calls in this file well
 * under that.
 *
 * Same dedicated `repairpro_test` database as suites #1-17. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';

let companyA;
let companyB;
let roles;      // name -> id
let staff;      // a technician-role user created through the API
let staffToken;

const PASSWORD = 'StaffPass123!';
let emailCounter = 0;
const freshEmail = () => `staff-${Date.now()}-${++emailCounter}@example.com`;

function createUser(owner, overrides = {}) {
  return api('POST', '/api/users', {
    token: owner.token,
    body: {
      first_name: 'Staff', last_name: 'Member', email: freshEmail(),
      password: PASSWORD, role_id: roles.technician, ...overrides
    }
  });
}

function login(email, password = PASSWORD) {
  return api('POST', '/api/auth/login', { body: { email, password } });
}

before(async () => {
  await getBaseUrl();
  companyA = await signupCompany();
  companyB = await signupCompany();

  const res = await api('GET', '/api/users/roles', { token: companyA.token });
  assert.equal(res.status, 200);
  roles = Object.fromEntries(res.data.data.map(r => [r.name, r.id]));
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Listing', () => {
  it('returns the five seeded roles', () => {
    for (const name of ['admin', 'manager', 'technician', 'receptionist', 'accounting']) {
      assert.ok(Number.isInteger(roles[name]), `missing role ${name}`);
    }
  });

  it("lists only the caller's own company, with no credential fields", async () => {
    const res = await api('GET', '/api/users', { token: companyA.token });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.length, 1);

    const me = res.data.data[0];
    assert.equal(me.id, companyA.userId);
    assert.equal(me.role, 'admin');
    assert.equal(me.is_active, 1);
    assert.ok(!('password_hash' in me));
    assert.ok(!('refresh_token_hash' in me));
  });
});

describe('Creating a user', () => {
  it('rejects missing or non-string required fields', async () => {
    for (const overrides of [
      // A missing password is no longer an error: it means "send an invitation" (suite #21).
      { first_name: '' }, { last_name: undefined }, { email: 12345 }, { password: 12345678 }
    ]) {
      const res = await createUser(companyA, overrides);
      assert.equal(res.status, 400, JSON.stringify(overrides));
    }
  });

  it('rejects a password shorter than 8 characters', async () => {
    const res = await createUser(companyA, { password: 'short' });
    assert.equal(res.status, 400);
  });

  it('rejects a missing, malformed or unknown role', async () => {
    for (const role_id of [undefined, '2', 999999]) {
      const res = await createUser(companyA, { role_id });
      assert.equal(res.status, 400, `role_id=${role_id}`);
    }
  });

  it('creates a user who can log in with the assigned role', async () => {
    const email = freshEmail();
    const res = await createUser(companyA, { email: `  ${email.toUpperCase()}  `, first_name: ' Tess ' });
    assert.equal(res.status, 201);
    assert.equal(res.data.email, email);
    assert.equal(res.data.first_name, 'Tess');
    assert.equal(res.data.role, 'technician');
    assert.equal(res.data.is_active, 1);
    assert.ok(!('password_hash' in res.data));
    staff = res.data;

    const session = await login(email);
    assert.equal(session.status, 200);
    assert.equal(session.data.user.role, 'technician');
    assert.equal(session.data.user.companyId, companyA.companyId);
    staffToken = session.data.accessToken;
  });

  it('rejects an email that is already in use, in any casing or company', async () => {
    const sameCompany = await createUser(companyA, { email: staff.email.toUpperCase() });
    assert.equal(sameCompany.status, 409);

    const otherCompany = await createUser(companyB, { email: staff.email });
    assert.equal(otherCompany.status, 409);
  });
});

describe('Admin-only access', () => {
  it('blocks a non-admin from every users route', async () => {
    const list   = await api('GET', '/api/users', { token: staffToken });
    const roleList = await api('GET', '/api/users/roles', { token: staffToken });
    const create = await api('POST', '/api/users', {
      token: staffToken,
      body: { first_name: 'X', last_name: 'Y', email: freshEmail(), password: PASSWORD, role_id: roles.admin }
    });
    const update = await api('PUT', `/api/users/${staff.id}`, {
      token: staffToken, body: { role_id: roles.admin }
    });
    assert.deepEqual([list.status, roleList.status, create.status, update.status], [403, 403, 403, 403]);

    const unchanged = await api('GET', '/api/users', { token: companyA.token });
    assert.equal(unchanged.data.data.find(u => u.id === staff.id).role, 'technician');
  });
});

describe('Updating a user', () => {
  it('changes only the fields that were sent', async () => {
    const renamed = await api('PUT', `/api/users/${staff.id}`, {
      token: companyA.token, body: { last_name: 'Renamed' }
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.last_name, 'Renamed');
    assert.equal(renamed.data.first_name, 'Tess');
    assert.equal(renamed.data.role, 'technician');
    assert.equal(renamed.data.is_active, 1);

    const promoted = await api('PUT', `/api/users/${staff.id}`, {
      token: companyA.token, body: { role_id: roles.manager }
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.data.role, 'manager');
    assert.equal(promoted.data.last_name, 'Renamed');
  });

  it('rejects an empty name, an unknown role and a non-boolean is_active', async () => {
    for (const body of [{ first_name: '  ' }, { role_id: 999999 }, { is_active: 'no' }]) {
      const res = await api('PUT', `/api/users/${staff.id}`, { token: companyA.token, body });
      assert.equal(res.status, 400, JSON.stringify(body));
    }
  });

  it('returns 404 for a user id that does not exist', async () => {
    const res = await api('PUT', '/api/users/99999999', { token: companyA.token, body: { first_name: 'Nobody' } });
    assert.equal(res.status, 404);
  });

  it('deactivating a user ends their access, and reactivating restores it', async () => {
    const before = await login(staff.email);
    assert.equal(before.status, 200);

    const off = await api('PUT', `/api/users/${staff.id}`, { token: companyA.token, body: { is_active: false } });
    assert.equal(off.status, 200);
    assert.equal(off.data.is_active, 0);

    const withToken = await api('GET', '/api/auth/me', { token: before.data.accessToken });
    assert.equal(withToken.status, 401);
    const refresh = await api('POST', '/api/auth/refresh', { body: { refreshToken: before.data.refreshToken } });
    assert.equal(refresh.status, 401);
    const loginWhileOff = await login(staff.email);
    assert.equal(loginWhileOff.status, 401);

    const on = await api('PUT', `/api/users/${staff.id}`, { token: companyA.token, body: { is_active: true } });
    assert.equal(on.data.is_active, 1);
    const after = await login(staff.email);
    assert.equal(after.status, 200);
  });
});

describe('Self-protection', () => {
  it('lets an admin rename themselves but not demote or deactivate themselves', async () => {
    const rename = await api('PUT', `/api/users/${companyA.userId}`, {
      token: companyA.token, body: { first_name: 'Owner' }
    });
    assert.equal(rename.status, 200);
    assert.equal(rename.data.first_name, 'Owner');

    const demote = await api('PUT', `/api/users/${companyA.userId}`, {
      token: companyA.token, body: { role_id: roles.technician }
    });
    assert.equal(demote.status, 400);

    const deactivate = await api('PUT', `/api/users/${companyA.userId}`, {
      token: companyA.token, body: { is_active: false }
    });
    assert.equal(deactivate.status, 400);

    const me = await api('GET', '/api/auth/me', { token: companyA.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.role, 'admin');
  });
});

describe('Tenant isolation', () => {
  it("never shows or edits another company's users", async () => {
    const list = await api('GET', '/api/users', { token: companyB.token });
    assert.deepEqual(list.data.data.map(u => u.id), [companyB.userId]);

    const edit = await api('PUT', `/api/users/${staff.id}`, {
      token: companyB.token, body: { first_name: 'Hijacked', is_active: false }
    });
    assert.equal(edit.status, 404);

    const check = await api('GET', '/api/users', { token: companyA.token });
    const target = check.data.data.find(u => u.id === staff.id);
    assert.equal(target.first_name, 'Tess');
    assert.equal(target.is_active, 1);
  });
});
