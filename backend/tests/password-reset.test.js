/**
 * Suite #19: password reset tests.
 *
 * Covers POST /api/auth/forgot-password and POST /api/auth/reset-password
 * (added 2026-10 -- before them a forgotten password was unrecoverable).
 * The reset token is a JWT signed with JWT_SECRET + the user's current
 * password hash, so it needs no column on `users` and stops working as
 * soon as the password changes. Tests read the reset link out of
 * services/mailer.js's `outbox`, which collects messages instead of sending
 * them under NODE_ENV=test.
 *
 * Note: login, signup, forgot-password and reset-password share one rate
 * limiter (20 requests / 15 min per process). This file makes 19 such
 * calls -- adding more needs a second file, not a higher count here.
 *
 * Same dedicated `repairpro_test` database as suites #1-18. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, setUserActive, getBaseUrl, JWT_SECRET, jwt } from './helpers/testApp.js';
import { query } from '../services/db.js';
import { outbox } from '../services/mailer.js';

const NEW_PASSWORD = 'BrandNewPass456!';
const GENERIC = /If an account exists/;

let owner;
let resetToken;

const forgot = (email) => api('POST', '/api/auth/forgot-password', { body: { email } });
const reset  = (token, password) => api('POST', '/api/auth/reset-password', { body: { token, password } });
const login  = (email, password) => api('POST', '/api/auth/login', { body: { email, password } });

function tokenFromLastEmail() {
  const match = outbox.at(-1).text.match(/#reset=(\S+)/);
  assert.ok(match, 'reset email contains no reset link');
  return match[1];
}

async function signResetToken(userId, claims, options) {
  const [rows] = await query('SELECT password_hash FROM users WHERE id = ?', [userId]);
  return jwt.sign({ userId, ...claims }, JWT_SECRET + rows[0].password_hash, options);
}

before(async () => {
  await getBaseUrl();
  owner = await signupCompany();                                         // limiter: 1
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Requesting a reset', () => {
  it('rejects a missing or non-string email', async () => {
    assert.equal((await forgot(undefined)).status, 400);                  // 2
    assert.equal((await forgot({ $ne: '' })).status, 400);                // 3
  });

  it('answers an unknown email exactly like a known one, without sending anything', async () => {
    const sentBefore = outbox.length;
    const res = await forgot('nobody-here@example.com');                  // 4
    assert.equal(res.status, 200);
    assert.match(res.data.message, GENERIC);
    assert.equal(outbox.length, sentBefore);
  });

  it('emails a reset link to a known address, matched case-insensitively', async () => {
    const sentBefore = outbox.length;
    const res = await forgot(`  ${owner.email.toUpperCase()} `);          // 5
    assert.equal(res.status, 200);
    assert.match(res.data.message, GENERIC);
    assert.equal(outbox.length, sentBefore + 1);
    assert.equal(outbox.at(-1).to, owner.email);

    resetToken = tokenFromLastEmail();
    const claims = jwt.decode(resetToken);
    assert.equal(claims.type, 'reset');
    assert.equal(claims.userId, owner.userId);
    assert.equal(claims.exp - claims.iat, 3600);
  });

  it('sends nothing for a deactivated account', async () => {
    await setUserActive(owner.userId, false);
    const sentBefore = outbox.length;
    const res = await forgot(owner.email);                                // 6
    assert.equal(res.status, 200);
    assert.equal(outbox.length, sentBefore);
    await setUserActive(owner.userId, true);
  });
});

describe('Rejected reset attempts', () => {
  it('rejects a missing token, a missing password and a short password', async () => {
    assert.equal((await reset(undefined, NEW_PASSWORD)).status, 400);     // 7
    assert.equal((await reset(resetToken, undefined)).status, 400);       // 8
    assert.equal((await reset(resetToken, 'short')).status, 400);         // 9
  });

  it('rejects a garbage token and a token signed with the plain JWT secret', async () => {
    assert.equal((await reset('not-a-jwt', NEW_PASSWORD)).status, 400);   // 10

    const forged = jwt.sign({ userId: owner.userId, type: 'reset' }, JWT_SECRET, { expiresIn: '1h' });
    assert.equal((await reset(forged, NEW_PASSWORD)).status, 400);        // 11

    // A real access token is signed with the plain secret too.
    assert.equal((await reset(owner.token, NEW_PASSWORD)).status, 400);   // 12
  });

  it('rejects an expired token and a correctly signed token of the wrong type', async () => {
    const expired = await signResetToken(owner.userId, { type: 'reset' }, { expiresIn: -10 });
    assert.equal((await reset(expired, NEW_PASSWORD)).status, 400);       // 13

    const wrongType = await signResetToken(owner.userId, { type: 'access' }, { expiresIn: '1h' });
    assert.equal((await reset(wrongType, NEW_PASSWORD)).status, 400);     // 14
  });

  it('left the original password working after all of the above', async () => {
    const res = await login(owner.email, owner.password);                 // 15
    assert.equal(res.status, 200);
    owner.refreshToken = res.data.refreshToken;
  });
});

describe('Completing a reset', () => {
  it('sets the new password, signs out existing sessions, and is single use', async () => {
    const done = await reset(resetToken, NEW_PASSWORD);                   // 16
    assert.equal(done.status, 200);

    const [rows] = await query('SELECT refresh_token_hash FROM users WHERE id = ?', [owner.userId]);
    assert.equal(rows[0].refresh_token_hash, null);
    const refresh = await api('POST', '/api/auth/refresh', { body: { refreshToken: owner.refreshToken } });
    assert.equal(refresh.status, 401);

    const reused = await reset(resetToken, 'AnotherPass789!');            // 17
    assert.equal(reused.status, 400);
  });

  it('accepts the new password and rejects the old one', async () => {
    const oldPassword = await login(owner.email, owner.password);         // 18
    assert.equal(oldPassword.status, 401);

    const newPassword = await login(owner.email, NEW_PASSWORD);           // 19
    assert.equal(newPassword.status, 200);
  });
});
