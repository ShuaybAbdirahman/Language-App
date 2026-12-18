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
import {
  OFFICIAL_EVC_MERCHANT_E164,
  OFFICIAL_WHATSAPP_SUPPORT_E164,
} from '../src/utils/checkoutSecurity';
import { DEFAULT_PRICING_CONFIG } from '../src/utils/subscriptionEngine';
import {
  hydrateLedgerFromSupabase,
  isSupabaseConfigured,
  syncLedgerToSupabase,
} from './supabaseStore';

export const EVC_MERCHANT_NUMBER = (
  process.env.EVC_MERCHANT_PHONE || OFFICIAL_EVC_MERCHANT_E164
).replace(/[^0-9]/g, '');

export const WHATSAPP_SUPPORT_NUMBER = (
  process.env.WHATSAPP_SUPPORT_PHONE || OFFICIAL_WHATSAPP_SUPPORT_E164
).replace(/[^0-9]/g, '');

export interface EvcCheckoutIntent {
  intentId: string;
  userId: string;
  userEmail: string;
  ipHash?: string;
  plan: 'monthly';
  amountUsd: number;
  senderPhone: string;
  paymentTag: string;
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

export interface EvcStrikeRecord {
  count: number;
  lastStrikeMs: number;
  lockedUntilMs: number;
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
  evcStrikes: Record<string, EvcStrikeRecord>;
  catalogLessons: CatalogLessonRecord[];
  aiUsageLogs: AiUsageLogEntry[];
  dailyQuota: Record<string, number>;
  roomMessages: Record<string, RoomChatMessage[]>;
  certificates: Record<string, CertificateRecord>;
  knownUserIds: string[];
  admins: Record<string, AdminUserRecord>;
  ownerPasscodeHash?: string;
  learnerProgress?: Record<
    string,
    Record<string, { completed: boolean; quizScore: number; updatedAtIso: string }>
  >;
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
    evcStrikes: {},
    catalogLessons: [],
    aiUsageLogs: [],
    dailyQuota: {},
    roomMessages: {},
    certificates: {},
    knownUserIds: [],
    admins: {},
    learnerProgress: {},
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
      // Migrate previous pricing defaults cleanly to single $3.00/mo plan
      if (mergedPricing.monthlyPriceUsd === 9.99 || mergedPricing.monthlyPriceUsd === 5.0) {
        mergedPricing.monthlyPriceUsd = 3.0;
      }
      if (mergedPricing.annualPriceUsd === 79.99) mergedPricing.annualPriceUsd = 50.0;
      if (mergedPricing.lifetimePriceUsd === 199.99) mergedPricing.lifetimePriceUsd = 120.0;

      memoryLedger = {
        ...createInitialLedger(),
        ...parsed,
        pricing: mergedPricing,
        evcRequests: Array.isArray(parsed.evcRequests) ? parsed.evcRequests : [],
        evcIntents: parsed.evcIntents && typeof parsed.evcIntents === 'object' ? parsed.evcIntents : {},
        evcStrikes: parsed.evcStrikes && typeof parsed.evcStrikes === 'object' ? parsed.evcStrikes : {},
        catalogLessons: Array.isArray(parsed.catalogLessons) ? parsed.catalogLessons : [],
        learnerProgress:
          parsed.learnerProgress && typeof parsed.learnerProgress === 'object'
            ? parsed.learnerProgress
            : {},
      };
      return memoryLedger;
    }
  } catch (err) {
    console.error('Failed to read platform-ledger.json, initializing fresh store:', err);
  }
  memoryLedger = createInitialLedger();
  return memoryLedger;
}

let syncTimer: NodeJS.Timeout | null = null;
let syncInFlight = false;
let syncQueued = false;

async function flushSupabaseSync(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (syncInFlight) {
    syncQueued = true;
    return;
  }
  syncInFlight = true;
  try {
    const snapshot = loadLedger();
    await syncLedgerToSupabase(snapshot);
  } finally {
    syncInFlight = false;
    if (syncQueued) {
      syncQueued = false;
      void flushSupabaseSync();
    }
  }
}

function scheduleSupabaseSync(): void {
  if (!isSupabaseConfigured()) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void flushSupabaseSync();
  }, 150);
}

export async function initializeLedgerStore(): Promise<void> {
  const local = loadLedger();
  if (!isSupabaseConfigured()) return;
  const hydrated = await hydrateLedgerFromSupabase(local);
  if (hydrated) {
    memoryLedger = hydrated;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpPath = `${LEDGER_PATH}.${crypto.randomUUID()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(hydrated, null, 2), 'utf8');
      fs.renameSync(tmpPath, LEDGER_PATH);
    } catch {
      // ignore disk write warning when Supabase is active
    }
  }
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
  scheduleSupabaseSync();
}

export function getActiveLockoutRemainingMs(
  ledger: PlatformLedgerState,
  keys: string[],
  now = Date.now()
): number {
  let maxRemaining = 0;
  for (const key of keys) {
    if (!key) continue;
    const rec = ledger.evcStrikes[key];
    if (rec && rec.lockedUntilMs > now) {
      maxRemaining = Math.max(maxRemaining, rec.lockedUntilMs - now);
    }
  }
  return maxRemaining;
}

export function getStrikeCount(ledger: PlatformLedgerState, keys: string[], now = Date.now()): number {
  let total = 0;
  for (const key of keys) {
    if (!key) continue;
    const rec = ledger.evcStrikes[key];
    if (rec && now - rec.lastStrikeMs < 7 * 24 * 3600_000) {
      total = Math.max(total, rec.count);
    }
  }
  return total;
}

export function recordSecurityStrike(
  ledger: PlatformLedgerState,
  keys: string[],
  strikeThreshold = 2,
  lockDurationMs = 24 * 3600_000
): void {
  const now = Date.now();
  for (const key of keys) {
    if (!key) continue;
    const prev = ledger.evcStrikes[key];
    const recentCount = prev && now - prev.lastStrikeMs < 24 * 3600_000 ? prev.count : 0;
    const nextCount = recentCount + 1;
    ledger.evcStrikes[key] = {
      count: nextCount,
      lastStrikeMs: now,
      lockedUntilMs: nextCount >= strikeThreshold ? now + lockDurationMs : prev?.lockedUntilMs ?? 0,
    };
  }
}

export function clearSecurityStrikes(ledger: PlatformLedgerState, keys: string[]): void {
  for (const key of keys) {
    if (key && ledger.evcStrikes[key]) {
      delete ledger.evcStrikes[key];
    }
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

export function hashOwnerPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyOwnerPasscode(passcode: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function getLearnerBeginnerProgress(
  uid: string
): Record<string, { completed: boolean; quizScore: number; updatedAtIso: string }> {
  const ledger = loadLedger();
  return ledger.learnerProgress?.[uid] ?? {};
}

export function saveLearnerBeginnerProgress(
  uid: string,
  lessonId: string,
  quizScore: number
): { completed: boolean; quizScore: number; updatedAtIso: string } {
  const ledger = loadLedger();
  if (!ledger.learnerProgress) ledger.learnerProgress = {};
  if (!ledger.learnerProgress[uid]) ledger.learnerProgress[uid] = {};
  const prev = ledger.learnerProgress[uid][lessonId];
  const clampedScore = Math.max(0, Math.min(100, Math.round(quizScore)));
  const bestScore = Math.max(clampedScore, prev?.quizScore ?? 0);
  const completed = bestScore >= 80 || Boolean(prev?.completed);
  const record = {
    completed,
    quizScore: bestScore,
    updatedAtIso: new Date().toISOString(),
  };
  ledger.learnerProgress[uid][lessonId] = record;
  saveLedger(ledger);
  return record;
}

