const VALID_SOMALI_MOBILE_PREFIXES = new Set(['61', '62', '63', '65', '66', '68', '77', '90']);

export const OFFICIAL_EVC_MERCHANT_LOCAL = '611560480';
export const OFFICIAL_EVC_MERCHANT_E164 = '252611560480';
export const OFFICIAL_WHATSAPP_SUPPORT_E164 = '252610999089';

export function formatWhatsAppDisplay(phoneE164 = OFFICIAL_WHATSAPP_SUPPORT_E164): string {
  const digits = String(phoneE164 || '').replace(/[^0-9]/g, '');
  if (digits.length === 12 && digits.startsWith('252')) {
    return `+252 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 12)}`;
  }
  return `+${digits}`;
}

export function buildWhatsAppSupportUrl(
  message = 'Hello LinguaMaster Support, I need help with my account or Pro membership.',
  supportPhone = OFFICIAL_WHATSAPP_SUPPORT_E164
): string {
  const digits = String(supportPhone || OFFICIAL_WHATSAPP_SUPPORT_E164).replace(/[^0-9]/g, '');
  const text = String(message || '').trim().slice(0, 350);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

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
  // Reject repeated single digit or obvious dummy sequences
  if (/^(\d)\1{6}$/.test(subscriberDigits)) {
    return null;
  }
  if (/123456|234567|345678|456789|987654|876543|765432|654321/.test(subscriberDigits)) {
    return null;
  }

  return normalized;
}

export function isReservedPlatformPhone(
  senderNormalized: string,
  merchantPhone = OFFICIAL_EVC_MERCHANT_E164,
  supportPhone = OFFICIAL_WHATSAPP_SUPPORT_E164
): boolean {
  const normSender = normalizeSomaliPhone(senderNormalized) ?? String(senderNormalized || '').replace(/[^0-9]/g, '');
  const normMerchant = normalizeSomaliPhone(merchantPhone) ?? String(merchantPhone || '').replace(/[^0-9]/g, '');
  const normSupport = normalizeSomaliPhone(supportPhone) ?? String(supportPhone || '').replace(/[^0-9]/g, '');
  if (!normSender) return false;
  return normSender === normMerchant || normSender === normSupport;
}

export function isSameAsMerchantPhone(senderNormalized: string, merchantPhone: string): boolean {
  return isReservedPlatformPhone(senderNormalized, merchantPhone, OFFICIAL_WHATSAPP_SUPPORT_E164);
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

export function formatLocalEvcNumber(merchantPhone: string): string {
  const digits = String(merchantPhone || '').replace(/[^0-9]/g, '');
  if (digits.length === 12 && digits.startsWith('252')) {
    return digits.slice(3);
  }
  return digits;
}

export function normalizeTransactionRef(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function extractCoreReceiptDigits(raw: string): string {
  return normalizeTransactionRef(raw).replace(/[^0-9]/g, '');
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
  'SPAM',
  'SPAM123',
  'FREE',
  'FREE123',
  'NONE',
  'NULL',
  'VOID',
  'ADMIN',
  'SAMPLE',
  'QWERTY',
  'ASDFGH',
  'REF123',
  'REF1234',
  'EVC123',
  'EVC1234',
  'EVC0000',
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
  const trimmed = String(raw || '').trim();
  if (/https?:\/\/|www\.|<script/i.test(trimmed)) return false;

  const cleaned = normalizeTransactionRef(raw);
  const compact = cleaned.replace(/[-_]/g, '');
  if (compact.length < 6 || cleaned.length > 32) return false;
  if (BLOCKED_TX_REFS.has(cleaned) || BLOCKED_TX_REFS.has(compact)) return false;
  if (/TEST|FAKE|DEMO|SPAM|FREE|SAMPLE|QWERTY|ASDF|VOID|NULL|NONE/.test(compact)) {
    return false;
  }

  // Reject 4+ identical consecutive characters (e.g. 111111, AAAA12)
  if (/(.)\1{3,}/.test(compact)) return false;

  // Reject sequential runs of 5+ characters/digits
  if (/01234|12345|23456|34567|45678|56789|98765|87654|76543|65432|54321|43210/.test(compact)) {
    return false;
  }

  // Reject repeating 2-char patterns like 121212 or ABAB1212
  if (/^(.{1,2})\1{2,}$/.test(compact)) {
    return false;
  }

  // Require at least 4 digits AND at least 4 distinct characters (blocks low-entropy spam)
  const digitCount = (compact.match(/[0-9]/g) ?? []).length;
  if (digitCount < 4) return false;
  const distinctChars = new Set(compact.split('')).size;
  if (distinctChars < 4) return false;

  return /^[A-Z0-9]+$/.test(compact);
}

export function buildEvcUssdCode(merchantPhone: string, amountUsd: number): string {
  const localDigits = formatLocalEvcNumber(merchantPhone);
  const cleanAmount = Number.isInteger(amountUsd) ? String(amountUsd) : amountUsd.toFixed(2);
  return `*712*${localDigits}*${cleanAmount}#`;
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

export function isAllowedOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  configuredAppUrl?: string
): boolean {
  if (!originHeader) return true;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return false;
  }

  const originHost = parsedOrigin.host.toLowerCase();
  if (hostHeader && originHost === hostHeader.trim().toLowerCase()) {
    return true;
  }

  if (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1') {
    return true;
  }

  if (configuredAppUrl && configuredAppUrl !== 'MY_APP_URL') {
    try {
      const appParsed = new URL(configuredAppUrl);
      if (originHost === appParsed.host.toLowerCase()) {
        return true;
      }
    } catch {
      // ignore invalid configuredAppUrl
    }
  }

  return false;
}

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/aac',
]);

export function isAllowedAudioMimeType(mimeType: unknown): boolean {
  if (typeof mimeType !== 'string') return false;
  const base = mimeType.split(';')[0].trim().toLowerCase();
  return ALLOWED_AUDIO_MIME_TYPES.has(base);
}

export function isSafeCertificateId(certId: unknown): certId is string {
  return typeof certId === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(certId.trim());
}
