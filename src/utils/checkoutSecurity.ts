export function normalizeSomaliPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return null;

  let normalized = digits;
  if (digits.startsWith('00252')) {
    normalized = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
    normalized = `252${digits.slice(1)}`;
  } else if (!digits.startsWith('252') && digits.length >= 8 && digits.length <= 9) {
    normalized = `252${digits}`;
  }

  if (normalized.length < 11 || normalized.length > 15) {
    return null;
  }
  if (!normalized.startsWith('252')) {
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
    .slice(0, 64);
}

export function isValidTransactionRef(raw: string): boolean {
  const cleaned = normalizeTransactionRef(raw);
  if (cleaned.length < 4 || cleaned.length > 64) return false;
  const blocked = new Set(['TEST', '1234', '12345', '123456', '0000', '00000', 'NONE', 'FAKE', 'DEMO']);
  if (blocked.has(cleaned)) return false;
  return /[A-Z0-9]{4,}/.test(cleaned);
}

export function buildEvcUssdCode(merchantPhone: string, amountUsd: number): string {
  const digits = String(merchantPhone || '').replace(/[^0-9]/g, '');
  const cleanAmount = Number.isInteger(amountUsd) ? String(amountUsd) : amountUsd.toFixed(2);
  return `*712*${digits}*${cleanAmount}#`;
}
