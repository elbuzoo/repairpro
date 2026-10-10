/**
 * Suite #2: auth & permissions tests.
 *
 * Covers: login, JWT issuance/verification via the `authenticate`
 * middleware (missing/malformed/invalid/expired tokens, deactivated
 * users), GET /api/auth/me, the refresh-token flow (including logout
 * invalidating the stored refresh token), the `requirePermission`
 * per-resource/per-access-level enforcement across the seeded roles
 * (manager/technician/receptionist/accounting), admin's role-based
 * bypass, and a direct unit test of `requireRole` (exported by
 * middleware/auth.js but not currently wired into any route -- cheap
 * to verify directly so it doesn't silently rot if something starts
 * using it).
 *
 * Same dedicated `repairpro_test` database as suite #1. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  api, signupCompany, createUserWithRole, setUserActive, getBaseUrl,
  JWT_SECRET, jwt
} from './helpers/testApp.js';

let company;
let _requireRole;

before(async () => {
  await getBaseUrl();
  company = await signupCompany();
  ({ requireRole: _requireRole } = await import('../middleware/auth.js'));
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Login', () => {
  it('accepts correct credentials and returns a usable token set', async () => {
    const res = await api('POST', '/api/auth/login', {
      body: { email: company.email, password: company.password }
    });
    assert.equal(res.status, 200);
    assert.ok(res.data.accessToken);
    assert.ok(res.data.refreshToken);
    assert.equal(res.data.user.role, 'admin');
    assert.deepEqual(res.data.user.permissions, { all: true });
  });

  it('rejects a wrong password', async () => {
    const res = await api('POST', '/api/auth/login', {
      body: { email: company.email, password: 'WrongPassword1!' }
    });
    assert.equal(res.status, 401);
  });

  it('rejects an unknown email', async () => {
    const res = await api('POST', '/api/auth/login', {
      body: { email: 'nobody-here@example.com', password: 'whatever123' }
    });
    assert.equal(res.status, 401);
  });

  it('rejects a missing email/password', async () => {
    const res = await api('POST', '/api/auth/login', { body: { email: company.email } });
    assert.equal(res.status, 400);
  });
});

describe('authenticate middleware', () => {
  it('rejects a request with no Authorization header', async () => {
    const res = await api('GET', '/api/customers');
    assert.equal(res.status, 401);
  });

  it('rejects a malformed Authorization header', async () => {
    const baseUrl = await getBaseUrl();
    const raw = await fetch(`${baseUrl}/api/customers`, { headers: { Authorization: 'Basic notabearer' } });
    assert.equal(raw.status, 401);
  });

  it('rejects an invalid/garbage token', async () => {
    const res = await api('GET', '/api/customers', { token: 'not-a-real-jwt' });
    assert.equal(res.status, 401);
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign(
      { userId: company.userId, companyId: company.companyId, role: 'admin' },
      JWT_SECRET,
      { expiresIn: -10 }
    );
    const res = await api('GET', '/api/customers', { token: expired });
    assert.equal(res.status, 401);
    assert.match(res.data.error, /expired/i);
  });

  it('rejects a token signed with the wrong secret', async () => {
    const forged = jwt.sign(
      { userId: company.userId, companyId: company.companyId, role: 'admin' },
      'not-the-real-secret'
    );
    const res = await api('GET', '/api/customers', { token: forged });
    assert.equal(res.status, 401);
  });

  it('rejects a structurally valid token for a deactivated user', async () => {
    const other = await createUserWithRole(company, 'technician');
    await setUserActive(other.userId, false);
    const res = await api('GET', '/api/customers', { token: other.token });
    assert.equal(res.status, 401);
    await setUserActive(other.userId, true); // don't leak state into later tests
  });
});

describe('GET /api/auth/me', () => {
  it("returns the authenticated user's own identity", async () => {
    const res = await api('GET', '/api/auth/me', { token: company.token });
    assert.equal(res.status, 200);
    assert.equal(res.data.id, company.userId);
    assert.equal(res.data.companyId, company.companyId);
    assert.equal(res.data.role, 'admin');
  });
});

describe('Refresh & logout', () => {
  it('issues a new access token from a valid refresh token', async () => {
    // Log in fresh: the Login tests above already logged this user in again,
    // which (correctly) invalidated the refresh token issued at signup.
    const login = await api('POST', '/api/auth/login', {
      body: { email: company.email, password: company.password }
    });
    assert.equal(login.status, 200);

    const res = await api('POST', '/api/auth/refresh', { body: { refreshToken: login.data.refreshToken } });
    assert.equal(res.status, 200);
    assert.ok(res.data.accessToken);

    // The new token must actually work against a protected route.
    const check = await api('GET', '/api/auth/me', { token: res.data.accessToken });
    assert.equal(check.status, 200);
    assert.equal(check.data.id, company.userId);
  });

  it('rejects a missing refresh token', async () => {
    const res = await api('POST', '/api/auth/refresh', { body: {} });
    assert.equal(res.status, 400);
  });

  it('rejects a garbage refresh token', async () => {
    const res = await api('POST', '/api/auth/refresh', { body: { refreshToken: 'garbage' } });
    assert.equal(res.status, 401);
  });

  it('invalidates the stored refresh token on logout', async () => {
    const fresh = await createUserWithRole(company, 'manager');

    const beforeLogout = await api('POST', '/api/auth/refresh', { body: { refreshToken: fresh.refreshToken } });
    assert.equal(beforeLogout.status, 200);

    const logout = await api('POST', '/api/auth/logout', { token: fresh.token });
    assert.equal(logout.status, 200);

    const afterLogout = await api('POST', '/api/auth/refresh', { body: { refreshToken: fresh.refreshToken } });
    assert.equal(afterLogout.status, 401);
  });
});

describe('requirePermission enforcement across seeded roles', () => {
  it('admin bypasses all resource/access checks regardless of its permissions object', async () => {
    // Admin's permissions object is {all:true} with no per-resource keys at
    // all -- requirePermission must special-case the *role*, not just read
    // the permissions object, or every admin route would 403.
    const customer = await api('POST', '/api/customers', {
      token: company.token,
      body: { first_name: 'Admin', last_name: 'Made' }
    });
    assert.equal(customer.status, 201);

    const invoices = await api('GET', '/api/invoices', { token: company.token });
    assert.equal(invoices.status, 200);
  });

  it("technician (customers:r, work_orders:rw, inventory:r) can read but not write customers, and has no invoices/technicians access", async () => {
    const tech = await createUserWithRole(company, 'technician');

    const readCustomers = await api('GET', '/api/customers', { token: tech.token });
    assert.equal(readCustomers.status, 200);

    const writeCustomers = await api('POST', '/api/customers', {
      token: tech.token,
      body: { first_name: 'Should', last_name: 'Fail' }
    });
    assert.equal(writeCustomers.status, 403);

    const invoices = await api('GET', '/api/invoices', { token: tech.token });
    assert.equal(invoices.status, 403);

    const technicians = await api('GET', '/api/technicians', { token: tech.token });
    assert.equal(technicians.status, 403);

    // work_orders is rw for this role -- creation should succeed given a
    // valid (admin-created) customer to attach to.
    const cust = await api('POST', '/api/customers', {
      token: company.token,
      body: { first_name: 'For', last_name: 'WorkOrder' }
    });
    const wo = await api('POST', '/api/work-orders', {
      token: tech.token,
      body: { customer_id: cust.data.id, problem_description: 'Something broke' }
    });
    assert.equal(wo.status, 201);
  });

  it("receptionist (customers:rw, work_orders:rw, invoices:r, payments:r) can read invoices but not create them, and has no inventory access", async () => {
    const receptionist = await createUserWithRole(company, 'receptionist');

    const readInvoices = await api('GET', '/api/invoices', { token: receptionist.token });
    assert.equal(readInvoices.status, 200);

    const cust = await api('POST', '/api/customers', { token: receptionist.token, body: { first_name: 'R', last_name: 'Cust' } });
    assert.equal(cust.status, 201);

    const createInvoice = await api('POST', '/api/invoices', {
      token: receptionist.token,
      body: { customer_id: cust.data.id, items: [{ description: 'Labor', quantity: 1, unit_price: 10 }] }
    });
    assert.equal(createInvoice.status, 403);

    const inventory = await api('GET', '/api/inventory', { token: receptionist.token });
    assert.equal(inventory.status, 403);
  });

  it("accounting (invoices:rw, payments:rw, reports:rw) has no customers access but can create payments on an existing invoice", async () => {
    const accounting = await createUserWithRole(company, 'accounting');

    const customers = await api('GET', '/api/customers', { token: accounting.token });
    assert.equal(customers.status, 403);

    const cust = await api('POST', '/api/customers', { token: company.token, body: { first_name: 'Pay', last_name: 'Target' } });
    const inv = await api('POST', '/api/invoices', {
      token: company.token,
      body: { customer_id: cust.data.id, items: [{ description: 'Labor', quantity: 1, unit_price: 100 }] }
    });

    const payment = await api('POST', '/api/payments', {
      token: accounting.token,
      body: { invoice_id: inv.data.id, payment_method: 'cash', amount: 10 }
    });
    assert.equal(payment.status, 201);
  });
});

describe('requireRole (unit, not currently wired into any route)', () => {
  it('lets a matching role through, and lets admin through any role list', () => {
    const middleware = requireRoleFromMiddleware();
    let called = false;
    middleware('manager')({ user: { role: 'manager' } }, fakeRes(), () => { called = true; });
    assert.equal(called, true);

    called = false;
    middleware('manager')({ user: { role: 'admin' } }, fakeRes(), () => { called = true; });
    assert.equal(called, true, 'admin must bypass any role requirement');
  });

  it('blocks a non-matching, non-admin role with 403', () => {
    const middleware = requireRoleFromMiddleware();
    const res = fakeRes();
    middleware('manager')({ user: { role: 'technician' } }, res, () => { throw new Error('must not call next()'); });
    assert.equal(res.statusCode, 403);
  });

  it('blocks an unauthenticated request with 401', () => {
    const middleware = requireRoleFromMiddleware();
    const res = fakeRes();
    middleware('manager')({ user: undefined }, res, () => { throw new Error('must not call next()'); });
    assert.equal(res.statusCode, 401);
  });
});

function requireRoleFromMiddleware() {
  return _requireRole;
}

function fakeRes() {
  const res = { statusCode: 200 };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}
