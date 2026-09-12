/**
 * Suite #4: per-vertical signup-seeding tests.
 *
 * For every registered vertical in TARGET_BUSINESS_TYPES, signs up a real
 * company and asserts the whole PHASE 4 vertical-config mechanism actually
 * fired: GET /api/verticals/config returns that vertical's real terminology
 * and enabledModules (not the appliance_repair fallback), and the
 * defaultSeed categories/statuses were actually inserted into the DB for
 * that company (not just returned by a route) -- checked against the same
 * config file the app itself reads, so a future vertical or config edit is
 * covered automatically without touching this test.
 *
 * Same dedicated `repairpro_test` database as suites #1-3. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { TARGET_BUSINESS_TYPES, getVerticalConfig } from '../config/verticals/index.js';

before(async () => {
  await getBaseUrl();
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Vertical config + defaultSeed per business type', () => {
  for (const businessType of TARGET_BUSINESS_TYPES) {
    it(`${businessType}: config, categories, and statuses match its registered vertical`, async () => {
      const expected = getVerticalConfig(businessType);
      const company = await signupCompany(businessType);

      const config = await api('GET', '/api/verticals/config', { token: company.token });
      assert.equal(config.status, 200);
      assert.equal(config.data.businessType, expected.key);
      assert.deepEqual(config.data.terminology, expected.terminology);
      assert.deepEqual(config.data.enabledModules, expected.enabledModules);

      const categories = await api('GET', '/api/appliances/categories', { token: company.token });
      assert.equal(categories.status, 200);
      assert.deepEqual(
        new Set(categories.data.data.map(c => c.name)),
        new Set(expected.defaultSeed.categories.map(c => c.name)),
        `seeded category names for ${businessType} don't match defaultSeed.categories`
      );

      const wStatuses = await api('GET', '/api/work-orders/statuses', { token: company.token });
      assert.equal(wStatuses.status, 200);
      assert.deepEqual(
        wStatuses.data.data.map(s => ({ key: s.key, label: s.label, color: s.color })),
        expected.defaultSeed.statuses.map(s => ({ key: s.name, label: s.displayName, color: s.color })),
        `seeded statuses (in sort_order) for ${businessType} don't match defaultSeed.statuses`
      );
    });
  }

  it('an unrecognized business_type is rejected at signup, not silently mapped to a fallback', async () => {
    const res = await api('POST', '/api/auth/signup', {
      body: {
        company_name: 'Bogus Vertical Co',
        first_name: 'Test',
        last_name: 'Admin',
        email: `bogus-vertical-${Date.now()}@example.com`,
        password: 'TestPass123!',
        business_type: 'not_a_real_vertical'
      }
    });
    assert.equal(res.status, 400);
  });
});

describe('Two verticals never cross-contaminate seed data', () => {
  it('a contractor company never sees appliance_repair categories or vice versa', async () => {
    const contractor = await signupCompany('contractor');
    const applianceRepair = await signupCompany('appliance_repair');

    const contractorCats = await api('GET', '/api/appliances/categories', { token: contractor.token });
    const applianceCats = await api('GET', '/api/appliances/categories', { token: applianceRepair.token });

    const contractorNames = new Set(contractorCats.data.data.map(c => c.name));
    const applianceNames = new Set(applianceCats.data.data.map(c => c.name));

    // Each vertical's distinctive categories must appear only in its own
    // company, proving each company got only its own vertical's seed rows,
    // not the other's or a shared pool. ("Other" is deliberately excluded
    // from this check -- both verticals legitimately seed a generic "Other"
    // catch-all category, so it isn't a useful cross-contamination signal.)
    assert.ok(contractorNames.has('Kitchen Remodel'));
    assert.ok(!contractorNames.has('Refrigerator'), '"Refrigerator" leaked into contractor');
    assert.ok(applianceNames.has('Refrigerator'));
    assert.ok(!applianceNames.has('Kitchen Remodel'), '"Kitchen Remodel" leaked into appliance_repair');
  });
});
