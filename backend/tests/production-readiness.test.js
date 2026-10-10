/**
 * Suite #20: production-readiness tests.
 *
 * Covers the pre-deployment prep added 2026-10:
 *  - POST /api/auth/change-password (a logged-in user changing their own
 *    password -- staff are created with a temporary one by their admin).
 *  - config/env.js: the production settings check server.js runs before
 *    starting, and the TRUST_PROXY parsing.
 *  - `trust proxy` actually reaching the rate limiter: behind a reverse
 *    proxy every request arrives from the proxy's address, so without it
 *    all users share one rate-limit bucket.
 *
 *  - Deployment plumbing: database TLS options, the health endpoint, and
 *    the CLIENT_IP_HEADER alternative for hosts whose edge reports the
 *    client address in a header of its own.
 *
 * This file boots the server with TRUST_PROXY=1 and a CLIENT_IP_HEADER,
 * which is why testApp.js is imported dynamically below, after they are set.
 *
 * Note: login, signup and change-password share one rate limiter (20
 * requests / 15 min per process) -- this file makes 12 such calls.
 *
 * Same dedicated `repairpro_test` database as suites #1-19. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { missingProductionConfig, trustProxySetting, dbSslConfig, clientIpHeader } from '../config/env.js';

process.env.TRUST_PROXY = '1';
process.env.CLIENT_IP_HEADER = 'X-Test-Client-IP';
const { api, signupCompany, getBaseUrl } = await import('./helpers/testApp.js');

const NEW_PASSWORD = 'ChangedPass789!';
let owner;

const changePassword = (token, body) => api('POST', '/api/auth/change-password', { token, body });
const login = (email, password) => api('POST', '/api/auth/login', { body: { email, password } });

before(async () => {
  await getBaseUrl();
  owner = await signupCompany();                                                    // limiter: 1
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Changing your own password', () => {
  it('requires a logged-in user', async () => {
    const res = await changePassword(undefined, { current_password: owner.password, new_password: NEW_PASSWORD }); // 2
    assert.equal(res.status, 401);
  });

  it('rejects missing or non-string fields and a short new password', async () => {
    for (const body of [
      { new_password: NEW_PASSWORD },                                               // 3
      { current_password: owner.password },                                         // 4
      { current_password: { $ne: '' }, new_password: NEW_PASSWORD },                // 5
      { current_password: owner.password, new_password: 'short' }                   // 6
    ]) {
      const res = await changePassword(owner.token, body);
      assert.equal(res.status, 400, JSON.stringify(Object.keys(body)));
    }
  });

  it('rejects a wrong current password and leaves the password unchanged', async () => {
    const res = await changePassword(owner.token, { current_password: 'NotMyPassword1!', new_password: NEW_PASSWORD }); // 7
    assert.equal(res.status, 400);
    assert.match(res.data.error, /incorrect/i);

    const stillWorks = await login(owner.email, owner.password);                    // 8
    assert.equal(stillWorks.status, 200);
    owner.otherSessionRefresh = stillWorks.data.refreshToken;
  });

  it('changes the password, keeps this session working and signs out the others', async () => {
    const res = await changePassword(owner.token, { current_password: owner.password, new_password: NEW_PASSWORD }); // 9
    assert.equal(res.status, 200);
    assert.ok(res.data.accessToken);
    assert.ok(res.data.refreshToken);
    assert.ok(!('password_hash' in res.data));

    const me = await api('GET', '/api/auth/me', { token: res.data.accessToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.id, owner.userId);

    const thisSession = await api('POST', '/api/auth/refresh', { body: { refreshToken: res.data.refreshToken } });
    assert.equal(thisSession.status, 200);
    const otherSession = await api('POST', '/api/auth/refresh', { body: { refreshToken: owner.otherSessionRefresh } });
    assert.equal(otherSession.status, 401);
  });

  it('accepts the new password at login and rejects the old one', async () => {
    assert.equal((await login(owner.email, owner.password)).status, 401);           // 10
    assert.equal((await login(owner.email, NEW_PASSWORD)).status, 200);             // 11
  });
});

describe('Production settings check', () => {
  const complete = {
    NODE_ENV: 'production', JWT_SECRET: 's', APP_URL: 'https://app.example.com',
    SMTP_HOST: 'smtp.example.com', EMAIL_FROM: 'RepairPro <noreply@example.com>'
  };

  it('reports nothing outside production, however little is set', () => {
    assert.deepEqual(missingProductionConfig({ NODE_ENV: 'development' }), []);
    assert.deepEqual(missingProductionConfig({}), []);
  });

  it('reports nothing in production when everything is set', () => {
    assert.deepEqual(missingProductionConfig(complete), []);
  });

  it('names each setting that is missing or empty in production', () => {
    assert.deepEqual(
      missingProductionConfig({ NODE_ENV: 'production' }),
      ['JWT_SECRET', 'APP_URL', 'SMTP_HOST', 'EMAIL_FROM']
    );
    assert.deepEqual(missingProductionConfig({ ...complete, APP_URL: '' }), ['APP_URL']);
    assert.deepEqual(missingProductionConfig({ ...complete, SMTP_HOST: undefined }), ['SMTP_HOST']);
  });
});

describe('TRUST_PROXY parsing', () => {
  it('trusts nothing when unset, empty or "false"', () => {
    for (const TRUST_PROXY of [undefined, '', '  ', 'false']) {
      assert.equal(trustProxySetting({ TRUST_PROXY }), false);
    }
  });

  it('refuses a bare "true", which would trust any client-supplied address', () => {
    assert.equal(trustProxySetting({ TRUST_PROXY: 'true' }), false);
  });

  it('reads a hop count as a number and passes an address list through', () => {
    assert.equal(trustProxySetting({ TRUST_PROXY: '1' }), 1);
    assert.equal(trustProxySetting({ TRUST_PROXY: ' 2 ' }), 2);
    assert.equal(trustProxySetting({ TRUST_PROXY: 'loopback, 10.0.0.0/8' }), 'loopback, 10.0.0.0/8');
  });
});

describe('Rate limiting behind a proxy (TRUST_PROXY=1)', () => {
  async function remainingFor(forwardedFor) {
    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/api/verticals/config`, { headers: { 'X-Forwarded-For': forwardedFor } });
    return Number(res.headers.get('x-ratelimit-remaining'));
  }

  it('counts each forwarded client address separately', async () => {
    const first  = await remainingFor('203.0.113.7');
    const second = await remainingFor('203.0.113.7');
    assert.equal(second, first - 1);

    const otherClient = await remainingFor('203.0.113.8');
    assert.equal(otherClient, first, 'a different client must start with a fresh allowance');
  });

  it('uses the address added by the proxy, not one the client prepended', async () => {
    const before = await remainingFor('203.0.113.9');
    const spoofed = await remainingFor('198.51.100.1, 203.0.113.9');
    assert.equal(spoofed, before - 1);
  });
});

describe('Rate limiting by a host-supplied client address header', () => {
  async function remainingFor(headers) {
    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/api/verticals/config`, { headers });
    return Number(res.headers.get('x-ratelimit-remaining'));
  }

  it('reads the configured header name case-insensitively, or null when unset', () => {
    assert.equal(clientIpHeader({ CLIENT_IP_HEADER: ' DO-Connecting-IP ' }), 'do-connecting-ip');
    assert.equal(clientIpHeader({}), null);
    assert.equal(clientIpHeader({ CLIENT_IP_HEADER: '  ' }), null);
  });

  it('keys the limiter on that header, ahead of X-Forwarded-For', async () => {
    const first  = await remainingFor({ 'X-Test-Client-IP': '192.0.2.10', 'X-Forwarded-For': '203.0.113.50' });
    const second = await remainingFor({ 'X-Test-Client-IP': '192.0.2.10', 'X-Forwarded-For': '203.0.113.51' });
    assert.equal(second, first - 1, 'same header value must share one allowance whatever X-Forwarded-For says');

    const other = await remainingFor({ 'X-Test-Client-IP': '192.0.2.11', 'X-Forwarded-For': '203.0.113.50' });
    assert.equal(other, first);
  });
});

describe('Database TLS options', () => {
  it('uses a plain connection unless DB_SSL is exactly "true"', () => {
    assert.equal(dbSslConfig({}), undefined);
    assert.equal(dbSslConfig({ DB_SSL: 'false' }), undefined);
    assert.equal(dbSslConfig({ DB_CA_CERT: 'pem' }), undefined);
  });

  it('always verifies the server certificate, with the provider CA when given', () => {
    assert.deepEqual(dbSslConfig({ DB_SSL: 'true' }), { rejectUnauthorized: true });
    assert.deepEqual(dbSslConfig({ DB_SSL: 'true', DB_CA_CERT: 'pem' }), { ca: 'pem', rejectUnauthorized: true });
  });
});

describe('GET /api/health', () => {
  it('answers without authentication and does not draw on the rate limit', async () => {
    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
    assert.equal(res.headers.get('x-ratelimit-remaining'), null);
  });
});
