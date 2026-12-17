import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvcUssdCode,
  isValidTransactionRef,
  maskMerchantPhone,
  normalizeSomaliPhone,
  normalizeTransactionRef,
} from './checkoutSecurity';

test('normalizeSomaliPhone accepts local 061 and +252 formats', () => {
  assert.equal(normalizeSomaliPhone('0615551234'), '252615551234');
  assert.equal(normalizeSomaliPhone('+252 61 555 1234'), '252615551234');
  assert.equal(normalizeSomaliPhone('615551234'), '252615551234');
  assert.equal(normalizeSomaliPhone('123'), null);
});

test('maskMerchantPhone hides middle digits safely', () => {
  const masked = maskMerchantPhone('252611560480');
  assert.equal(masked, '+252 61 ••• •480');
  assert.equal(masked.includes('252611560480'), false);
  assert.equal(masked.includes('—'), false);
});

test('normalizeTransactionRef and isValidTransactionRef reject placeholders and keep real codes', () => {
  assert.equal(normalizeTransactionRef(' evc-9843 21 '), 'EVC-984321');
  assert.equal(isValidTransactionRef('TEST'), false);
  assert.equal(isValidTransactionRef('1234'), false);
  assert.equal(isValidTransactionRef('99'), false);
  assert.equal(isValidTransactionRef('TX8849201'), true);
});

test('buildEvcUssdCode formats monthly and annual amounts accurately', () => {
  assert.equal(buildEvcUssdCode('252611560480', 5), '*712*252611560480*5#');
  assert.equal(buildEvcUssdCode('252611560480', 50), '*712*252611560480*50#');
});
