/**
 * Suite #11: error-handling & middleware tests.
 *
 * Covers backend/middleware/errorHandler.js and the 404 routing path in
 * server.js, neither of which had a dedicated suite before -- only
 * incidentally exercised (e.g. the ER_DUP_ENTRY -> 409 mapping shows up in
 * suites #3/#7's concurrency tests, but was never tested directly).
 *
 * Found and fixed a real, live bug while scoping: server.js registered the
 * SPA fallback (`app.get('*', ...)`, serving index.html for any unmatched
 * GET) *before* `app.use(notFound)`. Since the fallback is GET-only and
 * routes are matched in registration order, every unmatched GET under
 * /api/* -- a typo'd endpoint, a removed route -- silently got the SPA's
 * index.html back with a 200 instead of a clean JSON 404;
 * middleware/notFound.js was effectively dead code for GET requests.
 * Confirmed empirically with curl before fixing. Fixed by mounting
 * `app.use('/api', notFound)` right after the API route registrations,
 * before the static/SPA-fallback section.
 *
 * Also removed a second, unrelated bit of dead code found while reading
 * the file: errorHandler.js exported its own unused `notFound` function
 * (a near-duplicate of the real one in middleware/notFound.js) that
 * nothing ever imported -- server.js always imported the real one.
 *
 * The ER_DUP_ENTRY/status-mapping/stack-trace-visibility logic is tested
 * directly (fake req/res, no HTTP, no DB) -- same pattern suite #2 already
 * established for the also-not-HTTP-reachable `requireRole` unit test.
 * The 404-routing fix and malformed-JSON-body handling are tested via real
 * HTTP against the actual server, since those depend on Express's own
 * routing/body-parsing behavior, not just our function's logic.
 *
 * Same dedicated `repairpro_test` database as suites #1-10. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, getBaseUrl } from './helpers/testApp.js';

let errorHandler;

before(async () => {
  await getBaseUrl();
  ({ errorHandler } = await import('../middleware/errorHandler.js'));
});

after(() => {
  // A plain setImmediate() here (the pattern every other suite uses) raced
  // with the malformed-JSON fetch()'s socket teardown on Windows, hitting a
  // libuv assertion crash (UV_HANDLE_CLOSING) after the request itself had
  // already succeeded -- a short delay lets that handle fully close first.
  setTimeout(() => process.exit(0), 100);
});

function fakeRes() {
  const res = { statusCode: 200 };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}

describe('errorHandler (direct unit tests, no HTTP)', () => {
  it('maps a MySQL ER_DUP_ENTRY error to 409 with a friendly message', () => {
    const res = fakeRes();
    errorHandler({ code: 'ER_DUP_ENTRY', message: 'Duplicate entry raw SQL detail' }, {}, res, () => {});
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.error, 'A record with that value already exists.');
  });

  it('uses err.status (or err.statusCode) when present, e.g. a body-parser error', () => {
    const res = fakeRes();
    errorHandler({ status: 400, message: 'Unexpected token in JSON' }, {}, res, () => {});
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'Unexpected token in JSON');

    const res2 = fakeRes();
    errorHandler({ statusCode: 422, message: 'from statusCode' }, {}, res2, () => {});
    assert.equal(res2.statusCode, 422);
  });

  it('defaults to 500 with the error message when no status is set', () => {
    const res = fakeRes();
    errorHandler({ message: 'Something broke' }, {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error, 'Something broke');
  });

  it('falls back to a generic message when the error has none', () => {
    const res = fakeRes();
    errorHandler({}, {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error, 'An unexpected error occurred.');
  });

  it('includes the stack trace outside production, and omits it in production', () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'test';
      const resDev = fakeRes();
      errorHandler({ message: 'x', stack: 'fake stack trace' }, {}, resDev, () => {});
      assert.equal(resDev.body.stack, 'fake stack trace');

      process.env.NODE_ENV = 'production';
      const resProd = fakeRes();
      errorHandler({ message: 'x', stack: 'fake stack trace' }, {}, resProd, () => {});
      assert.equal('stack' in resProd.body, false);
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });
});

describe('404 routing (regression: SPA catch-all previously shadowed API 404s)', () => {
  it('GET to an unmatched /api/* path returns a JSON 404, not the SPA shell', async () => {
    const res = await api('GET', '/api/totally-not-a-real-endpoint');
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Route not found/);
  });

  it('a non-GET method to an unmatched /api/* path also returns a JSON 404', async () => {
    const res = await api('DELETE', '/api/totally-not-a-real-endpoint');
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Route not found/);
  });

  it('an unmatched non-API GET path still falls through to the SPA shell', async () => {
    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/some/deep-linked/frontend/route`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
  });
});

describe('malformed JSON request bodies', () => {
  it('a malformed JSON body returns a clean 400, not a raw 500', async () => {
    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ this is not valid json'
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.error, 'expected an error message in the response body');
  });
});
