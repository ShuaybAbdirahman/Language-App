const VALID_SOMALI_MOBILE_PREFIXES = new Set(['61', '62', '63', '65', '66', '68', '77', '90']);

export function normalizeSomaliPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return null;

  let normalized = digits;
  if (digits.startsWith('00252')) {
    normalized = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 10) {
    normalized = `252${digits.slice(1)}`;
  } else if (!digits.startsWith('252') && digits.length === 9) {
    normalized = `252${digits}`;
  }

  // Exact Somali mobile length: 252 + 2-digit operator prefix + 7 subscriber digits = 12 digits
  if (normalized.length !== 12 || !normalized.startsWith('252')) {
    return null;
  }

  const operatorPrefix = normalized.slice(3, 5);
  if (!VALID_SOMALI_MOBILE_PREFIXES.has(operatorPrefix)) {
    return null;
  }

  const subscriberDigits = normalized.slice(5);
  // Reject obvious dummy/repeated patterns such as 0000000 or 1111111
  if (/^(\d)\1{6}$/.test(subscriberDigits)) {
    return null;
  }

  return normalized;
}

export function maskMerchantPhone(merchantPhone: string): string {
  const digits = String(merchantPhone || '').replace(/[^0-9]/g, '');
  if (digits.length < 6) {
    return '+252 •• ••• ••••';
  }
  const country = digits.slice(0, 3);
  const prefix = digits.slice(3, 5);
  const lastThree = digits.slice(-3);
  return `+${country} ${prefix} ••• •${lastThree}`;
}

export function normalizeTransactionRef(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

const BLOCKED_TX_REFS = new Set([
  'TEST',
  'TEST12',
  'TEST123',
  'TESTING',
  'FAKE',
  'FAKE123',
  'DEMO',
  'DEMO123',
  'NONE',
  'NULL',
  'VOID',
  'ADMIN',
  'SAMPLE',
  'REF123',
  'REF1234',
  'EVC123',
  'EVC1234',
  'TX1234',
  'TX12345',
  '012345',
  '123456',
  '1234567',
  '12345678',
  '654321',
  '987654',
]);

export function isValidTransactionRef(raw: string): boolean {
  const cleaned = normalizeTransactionRef(raw);
  const compact = cleaned.replace(/[-_]/g, '');
  if (compact.length < 6 || cleaned.length > 32) return false;
  if (BLOCKED_TX_REFS.has(cleaned) || BLOCKED_TX_REFS.has(compact)) return false;

  // Reject 4+ identical consecutive characters (e.g. 111111, AAAA12)
  if (/(.)\1{3,}/.test(compact)) return false;

  // Reject simple sequential digit runs of 6+ digits
  if (/012345|123456|234567|345678|456789|987654|876543|765432|654321|543210/.test(compact)) {
    return false;
  }

  // Real EVC Plus SMS confirmation IDs always contain at least 4 numeric digits
  const digitCount = (compact.match(/[0-9]/g) ?? []).length;
  if (digitCount < 4) return false;

  return /^[A-Z0-9]+$/.test(compact);
}

export function buildEvcUssdCode(merchantPhone: string, amountUsd: number): string {
  const digits = String(merchantPhone || '').replace(/[^0-9]/g, '');
  const cleanAmount = Number.isInteger(amountUsd) ? String(amountUsd) : amountUsd.toFixed(2);
  return `*712*${digits}*${cleanAmount}#`;
}

export function getRemainingCheckoutSeconds(expiresAtMs: number, nowMs = Date.now()): number {
  return Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
}

export function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
