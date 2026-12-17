import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvcUssdCode,
  formatCountdownClock,
  getRemainingCheckoutSeconds,
  isValidTransactionRef,
  maskMerchantPhone,
  normalizeSomaliPhone,
  normalizeTransactionRef,
} from './checkoutSecurity';

test('normalizeSomaliPhone accepts valid 12-digit Somali prefixes and rejects dummy numbers', () => {
  assert.equal(normalizeSomaliPhone('0615551234'), '252615551234');
  assert.equal(normalizeSomaliPhone('+252 61 555 1234'), '252615551234');
  assert.equal(normalizeSomaliPhone('615551234'), '252615551234');
  assert.equal(normalizeSomaliPhone('00252775551234'), '252775551234');
  assert.equal(normalizeSomaliPhone('123'), null);
  assert.equal(normalizeSomaliPhone('252610000000'), null);
  assert.equal(normalizeSomaliPhone('252115551234'), null);
});

test('maskMerchantPhone hides middle digits safely', () => {
  const masked = maskMerchantPhone('252611560480');
  assert.equal(masked, '+252 61 ••• •480');
  assert.equal(masked.includes('252611560480'), false);
  assert.equal(masked.includes('—'), false);
});

test('normalizeTransactionRef and isValidTransactionRef enforce strong EVC SMS receipt codes', () => {
  assert.equal(normalizeTransactionRef(' evc-9843 21 '), 'EVC-984321');
  assert.equal(isValidTransactionRef('TEST'), false);
  assert.equal(isValidTransactionRef('1234'), false);
  assert.equal(isValidTransactionRef('123456'), false);
  assert.equal(isValidTransactionRef('654321'), false);
  assert.equal(isValidTransactionRef('111111'), false);
  assert.equal(isValidTransactionRef('ABCDEF'), false);
  assert.equal(isValidTransactionRef('99'), false);
  assert.equal(isValidTransactionRef('TX8849201'), true);
  assert.equal(isValidTransactionRef('EVC-984321'), true);
  assert.equal(isValidTransactionRef('89402175'), true);
});

test('buildEvcUssdCode formats monthly and annual amounts accurately', () => {
  assert.equal(buildEvcUssdCode('252611560480', 5), '*712*252611560480*5#');
  assert.equal(buildEvcUssdCode('252611560480', 50), '*712*252611560480*50#');
});

test('checkout countdown clock formats remaining seconds cleanly', () => {
  assert.equal(getRemainingCheckoutSeconds(10_000, 3_200), 6);
  assert.equal(getRemainingCheckoutSeconds(5_000, 8_000), 0);
  assert.equal(formatCountdownClock(125), '02:05');
  assert.equal(formatCountdownClock(0), '00:00');
});
