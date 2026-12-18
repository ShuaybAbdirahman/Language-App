import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvcUssdCode,
  buildWhatsAppSupportUrl,
  extractCoreReceiptDigits,
  formatCountdownClock,
  formatWhatsAppDisplay,
  getRemainingCheckoutSeconds,
  isAllowedAudioMimeType,
  isAllowedOrigin,
  isReservedPlatformPhone,
  isSafeCertificateId,
  isSameAsMerchantPhone,
  isValidTransactionRef,
  maskMerchantPhone,
  normalizeSomaliPhone,
  normalizeTransactionRef,
  OFFICIAL_EVC_MERCHANT_E164,
  OFFICIAL_WHATSAPP_SUPPORT_E164,
} from './checkoutSecurity';

test('normalizeSomaliPhone accepts valid 12-digit Somali prefixes and rejects dummy/reserved numbers', () => {
  assert.equal(normalizeSomaliPhone('0615551234'), '252615551234');
  assert.equal(normalizeSomaliPhone('+252 61 555 1234'), '252615551234');
  assert.equal(normalizeSomaliPhone('615551234'), '252615551234');
  assert.equal(normalizeSomaliPhone('00252775551234'), '252775551234');
  assert.equal(normalizeSomaliPhone('123'), null);
  assert.equal(normalizeSomaliPhone('252610000000'), null);
  assert.equal(normalizeSomaliPhone('252611234567'), null);
  assert.equal(normalizeSomaliPhone('252115551234'), null);
  assert.equal(isSameAsMerchantPhone('252611560480', OFFICIAL_EVC_MERCHANT_E164), true);
  assert.equal(isReservedPlatformPhone('0610999089', OFFICIAL_EVC_MERCHANT_E164, OFFICIAL_WHATSAPP_SUPPORT_E164), true);
  assert.equal(isReservedPlatformPhone('611560480', OFFICIAL_EVC_MERCHANT_E164, OFFICIAL_WHATSAPP_SUPPORT_E164), true);
  assert.equal(isSameAsMerchantPhone('252615551234', OFFICIAL_EVC_MERCHANT_E164), false);
});

test('WhatsApp support display & URL helpers format official customer desk number safely', () => {
  assert.equal(formatWhatsAppDisplay('252610999089'), '+252 610 999 089');
  const url = buildWhatsAppSupportUrl('Need Pro help', '252610999089');
  assert.ok(url.startsWith('https://wa.me/252610999089?text='));
});

test('maskMerchantPhone hides middle digits safely', () => {
  const masked = maskMerchantPhone('252611560480');
  assert.equal(masked, '+252 61 ••• •480');
  assert.equal(masked.includes('252611560480'), false);
  assert.equal(masked.includes('611560480'), false);
});

test('normalizeTransactionRef and isValidTransactionRef block spam, URLs, repeating and low-entropy codes', () => {
  assert.equal(normalizeTransactionRef(' evc-9843 21 '), 'EVC-984321');
  assert.equal(extractCoreReceiptDigits('EVC-9843 21'), '984321');
  assert.equal(isValidTransactionRef('TEST'), false);
  assert.equal(isValidTransactionRef('SPAM1234'), false);
  assert.equal(isValidTransactionRef('121212'), false);
  assert.equal(isValidTransactionRef('https://spam.co/1234'), false);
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

test('buildEvcUssdCode formats Hormuud 9-digit USSD for $3 monthly Pro', () => {
  assert.equal(buildEvcUssdCode('252611560480', 3), '*712*611560480*3#');
  assert.equal(buildEvcUssdCode('252611560480', 3.5), '*712*611560480*3.50#');
});

test('checkout countdown clock formats remaining seconds cleanly', () => {
  assert.equal(getRemainingCheckoutSeconds(10_000, 3_200), 6);
  assert.equal(getRemainingCheckoutSeconds(5_000, 8_000), 0);
  assert.equal(formatCountdownClock(125), '02:05');
  assert.equal(formatCountdownClock(0), '00:00');
});

test('isAllowedOrigin strictly blocks foreign cross-site origins and allows same-origin or configured APP_URL', () => {
  assert.equal(isAllowedOrigin(undefined, 'linguamaster.app'), true);
  assert.equal(isAllowedOrigin('https://linguamaster.app', 'linguamaster.app'), true);
  assert.equal(isAllowedOrigin('http://localhost:3000', 'localhost:3000'), true);
  assert.equal(
    isAllowedOrigin(
      'https://ais-pre-2mxymef7cudhhn7nwmobmd-93098090196.europe-west2.run.app',
      '127.0.0.1:3000',
      'https://ais-pre-2mxymef7cudhhn7nwmobmd-93098090196.europe-west2.run.app'
    ),
    true
  );
  assert.equal(isAllowedOrigin('https://evil-phishing.example', 'linguamaster.app'), false);
  assert.equal(isAllowedOrigin('javascript:alert(1)', 'linguamaster.app'), false);
});

test('isAllowedAudioMimeType and isSafeCertificateId reject dangerous inputs', () => {
  assert.equal(isAllowedAudioMimeType('audio/webm;codecs=opus'), true);
  assert.equal(isAllowedAudioMimeType('audio/mpeg'), true);
  assert.equal(isAllowedAudioMimeType('text/html'), false);
  assert.equal(isAllowedAudioMimeType('application/javascript'), false);
  assert.equal(isSafeCertificateId('CERT_LM_2026_001'), true);
  assert.equal(isSafeCertificateId('../etc/passwd'), false);
  assert.equal(isSafeCertificateId('short'), false);
});
