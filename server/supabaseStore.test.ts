import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapEntitlementToSupabaseProfilePatch,
  mapEvcRequestToSupabaseRow,
  mapPricingToSupabaseRow,
  validateSupabaseBaseUrl,
} from './supabaseStore';

test('validateSupabaseBaseUrl allows valid HTTPS Supabase URLs and blocks insecure/private URLs', () => {
  assert.equal(validateSupabaseBaseUrl('https://xyzcompany.supabase.co/'), 'https://xyzcompany.supabase.co');
  assert.equal(validateSupabaseBaseUrl('http://xyzcompany.supabase.co'), null);
  assert.equal(validateSupabaseBaseUrl('https://127.0.0.1:54321'), null);
  assert.equal(validateSupabaseBaseUrl('https://169.254.169.254'), null);
  assert.equal(validateSupabaseBaseUrl('not-a-url'), null);
});

test('Supabase row mappers produce schema-compatible snake_case payloads', () => {
  const pricingRow = mapPricingToSupabaseRow({
    configId: 'pricing',
    monthlyPriceUsd: 3,
    annualPriceUsd: 50,
    lifetimePriceUsd: 120,
    freeDailyAiLimit: 10,
    proDailyAiLimit: 250,
    updatedBy: 'engshuaybabdirahman@gmail.com',
    updatedAtIso: '2026-12-18T12:00:00.000Z',
  });
  assert.equal(pricingRow.monthly_price_usd, 3);
  assert.equal(pricingRow.config_id, 'pricing');

  const evcRow = mapEvcRequestToSupabaseRow({
    id: 'evc_req_1',
    userId: 'user_abc',
    userEmail: 'learner@example.com',
    userName: 'Amina',
    plan: 'monthly',
    amountUsd: 3,
    senderPhone: '252615551234',
    transactionRef: 'EVC-984321',
    paymentTag: 'LM-4821',
    merchantNumber: '252611560480',
    status: 'pending',
    riskLevel: 'trusted',
    priorRejections: 0,
    createdAtIso: '2026-12-18T12:00:00.000Z',
    updatedAtIso: '2026-12-18T12:00:00.000Z',
  });
  assert.equal(evcRow.core_receipt_digits, '984321');
  assert.equal(evcRow.payment_tag, 'LM-4821');
  assert.equal(evcRow.amount_usd, 3);

  const profilePatch = mapEntitlementToSupabaseProfilePatch({
    userId: 'user_abc',
    email: 'learner@example.com',
    tier: 'pro',
    plan: 'monthly',
    status: 'active',
    provider: 'waafipay_somali',
    externalRef: 'EVC-984321',
    updatedAtIso: '2026-12-18T12:00:00.000Z',
  });
  assert.equal(profilePatch.subscription_tier, 'pro');
  assert.equal(profilePatch.subscription_plan, 'monthly');
});
