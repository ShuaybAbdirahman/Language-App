import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AiUsageLogEntry,
  CatalogLessonRecord,
  CertificateRecord,
  EvcPaymentRequest,
  PaymentProvider,
  PlatformPricingConfig,
  ProviderAvailability,
  RoomChatMessage,
  SubscriptionPlan,
  SubscriptionStatus,
  SubscriptionTier,
  TransactionRecord,
} from '../src/types/lingua';
import { DEFAULT_PRICING_CONFIG } from '../src/utils/subscriptionEngine';

export const EVC_MERCHANT_NUMBER = (process.env.EVC_MERCHANT_PHONE || '252611560480').replace(/[^0-9]/g, '');

export interface EvcCheckoutIntent {
  intentId: string;
  userId: string;
  userEmail: string;
  ipHash?: string;
  plan: 'monthly' | 'annual';
  amountUsd: number;
  senderPhone: string;
  maskedMerchantPhone: string;
  revealedAtIso?: string;
  revealCount?: number;
  nonce?: string;
  revealSignature?: string;
  consumed: boolean;
  consumedAtIso?: string;
  expiresAtMs: number;
  createdAtIso: string;
}

export interface UserEntitlement {
  userId: string;
  email: string;
  tier: SubscriptionTier;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  provider: PaymentProvider;
  externalRef: string;
  updatedAtIso: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: 'super_admin' | 'content_editor' | 'moderator' | 'finance_admin';
  active: boolean;
}

export interface PlatformLedgerState {
  pricing: PlatformPricingConfig;
  entitlements: Record<string, UserEntitlement>;
  transactions: TransactionRecord[];
  evcRequests: EvcPaymentRequest[];
  evcIntents: Record<string, EvcCheckoutIntent>;
  catalogLessons: CatalogLessonRecord[];
  aiUsageLogs: AiUsageLogEntry[];
  dailyQuota: Record<string, number>;
  roomMessages: Record<string, RoomChatMessage[]>;
  certificates: Record<string, CertificateRecord>;
  knownUserIds: string[];
  admins: Record<string, AdminUserRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LEDGER_PATH = path.join(DATA_DIR, 'platform-ledger.json');

function createInitialLedger(): PlatformLedgerState {
  return {
    pricing: { ...DEFAULT_PRICING_CONFIG },
    entitlements: {},
    transactions: [],
    evcRequests: [],
    evcIntents: {},
    catalogLessons: [],
    aiUsageLogs: [],
    dailyQuota: {},
    roomMessages: {},
    certificates: {},
    knownUserIds: [],
    admins: {},
  };
}

let memoryLedger: PlatformLedgerState | null = null;

export function loadLedger(): PlatformLedgerState {
  if (memoryLedger) return memoryLedger;
  try {
    if (fs.existsSync(LEDGER_PATH)) {
      const raw = fs.readFileSync(LEDGER_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PlatformLedgerState>;
      const mergedPricing: PlatformPricingConfig = {
        ...DEFAULT_PRICING_CONFIG,
        ...(parsed.pricing ?? {}),
      };
      // Migrate legacy initial defaults (9.99 / 79.99 / 199.99) cleanly to updated $5 / $50 pricing
      if (mergedPricing.monthlyPriceUsd === 9.99) mergedPricing.monthlyPriceUsd = 5.0;
      if (mergedPricing.annualPriceUsd === 79.99) mergedPricing.annualPriceUsd = 50.0;
      if (mergedPricing.lifetimePriceUsd === 199.99) mergedPricing.lifetimePriceUsd = 120.0;

      memoryLedger = {
        ...createInitialLedger(),
        ...parsed,
        pricing: mergedPricing,
        evcRequests: Array.isArray(parsed.evcRequests) ? parsed.evcRequests : [],
        evcIntents: parsed.evcIntents && typeof parsed.evcIntents === 'object' ? parsed.evcIntents : {},
        catalogLessons: Array.isArray(parsed.catalogLessons) ? parsed.catalogLessons : [],
      };
      return memoryLedger;
    }
  } catch (err) {
    console.error('Failed to read platform-ledger.json, initializing fresh store:', err);
  }
  memoryLedger = createInitialLedger();
  return memoryLedger;
}

export function saveLedger(state: PlatformLedgerState): void {
  memoryLedger = state;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${LEDGER_PATH}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, LEDGER_PATH);
  } catch (err) {
    console.error('Failed to persist platform-ledger.json:', err);
  }
}

export function getProviderAvailability(): ProviderAvailability {
  return {
    apple_iap: Boolean(process.env.APPLE_IAP_SHARED_SECRET?.trim()),
    google_play: Boolean(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim()),
    revenuecat: Boolean(process.env.REVENUECAT_SECRET_API_KEY?.trim()),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    waafipay_somali: Boolean(
      process.env.WAAFIPAY_MERCHANT_UID?.trim() &&
        process.env.WAAFIPAY_API_USER_ID?.trim() &&
        process.env.WAAFIPAY_API_KEY?.trim()
    ),
  };
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getUserEntitlement(uid: string): UserEntitlement | null {
  const ledger = loadLedger();
  return ledger.entitlements[uid] ?? null;
}

export function registerKnownUser(uid: string): void {
  if (!uid) return;
  const ledger = loadLedger();
  if (!ledger.knownUserIds.includes(uid)) {
    ledger.knownUserIds.push(uid);
    saveLedger(ledger);
  }
}

export function recordAiUsageAndCheckQuota(params: {
  quotaKey: string;
  userId: string;
  tier: SubscriptionTier;
  endpoint: string;
  estimatedTokens: number;
}): { allowed: boolean; usedToday: number; limit: number } {
  const ledger = loadLedger();
  const dateKey = `${params.quotaKey}:${getTodayDateKey()}`;
  const current = ledger.dailyQuota[dateKey] ?? 0;
  const limit =
    params.tier === 'pro' ? ledger.pricing.proDailyAiLimit : ledger.pricing.freeDailyAiLimit;

  if (current >= limit) {
    return { allowed: false, usedToday: current, limit };
  }

  ledger.dailyQuota[dateKey] = current + 1;
  const estimatedCostUsd = Number(((params.estimatedTokens / 1000) * 0.00035).toFixed(6));
  ledger.aiUsageLogs.unshift({
    id: `ai_${crypto.randomUUID().slice(0, 12)}`,
    userId: params.userId,
    endpoint: params.endpoint,
    tier: params.tier,
    estimatedTokens: params.estimatedTokens,
    estimatedCostUsd,
    createdAtIso: new Date().toISOString(),
  });
  if (ledger.aiUsageLogs.length > 500) {
    ledger.aiUsageLogs = ledger.aiUsageLogs.slice(0, 500);
  }
  saveLedger(ledger);
  return { allowed: true, usedToday: current + 1, limit };
}

export function getQuotaStatus(quotaKey: string, tier: SubscriptionTier): { usedToday: number; limit: number } {
  const ledger = loadLedger();
  const dateKey = `${quotaKey}:${getTodayDateKey()}`;
  const usedToday = ledger.dailyQuota[dateKey] ?? 0;
  const limit = tier === 'pro' ? ledger.pricing.proDailyAiLimit : ledger.pricing.freeDailyAiLimit;
  return { usedToday, limit };
}

export function appendRoomMessage(roomId: string, msg: RoomChatMessage): RoomChatMessage[] {
  const ledger = loadLedger();
  const existing = ledger.roomMessages[roomId] ?? [];
  if (!existing.some((m) => m.id === msg.id)) {
    const next = [...existing, msg].slice(-120);
    ledger.roomMessages[roomId] = next;
    saveLedger(ledger);
    return next;
  }
  return existing;
}

export function getRoomHistory(roomId: string): RoomChatMessage[] {
  const ledger = loadLedger();
  return ledger.roomMessages[roomId] ?? [];
}

export function isAuthorizedServerAdmin(uid: string, isSuperAdmin: boolean): boolean {
  if (isSuperAdmin) return true;
  const ledger = loadLedger();
  const rec = ledger.admins[uid];
  return Boolean(rec && rec.active);
}
