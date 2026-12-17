import type {
  AdminRole,
  AiUsageLogEntry,
  CatalogLessonRecord,
  CertificateRecord,
  EvcCheckoutIntentResponse,
  EvcCheckoutRevealResponse,
  EvcPaymentRequest,
  PaymentProvider,
  PlatformPricingConfig,
  ProviderAvailability,
  SubscriptionPlan,
  SubscriptionStatus,
  SubscriptionTier,
  TransactionRecord,
} from '../types/lingua';
import type { RevenueAnalyticsSummary } from '../utils/subscriptionEngine';
import { getAuthIdToken } from './firebase';

export interface BillingConfigResponse {
  pricing: PlatformPricingConfig;
  providers: ProviderAvailability;
  evcMaskedMerchantNumber: string;
  caller: {
    authenticated: boolean;
    isAdmin: boolean;
    tier: SubscriptionTier;
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
    provider: PaymentProvider | null;
    quotaUsedToday: number;
    quotaLimitToday: number;
  };
}

export interface AdminOverviewResponse {
  analytics: RevenueAnalyticsSummary;
  pricing: PlatformPricingConfig;
  providers: ProviderAvailability;
  evcMerchantNumber?: string;
  totalRegisteredUsers: number;
  activeProSubscribers: number;
  freeUsersCount: number;
  transactions: TransactionRecord[];
  evcRequests: EvcPaymentRequest[];
  catalogLessons: CatalogLessonRecord[];
  aiUsageLogs: AiUsageLogEntry[];
  entitlements: {
    userId: string;
    email: string;
    tier: SubscriptionTier;
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
    provider: PaymentProvider;
    updatedAtIso: string;
  }[];
  admins: { uid: string; email: string; role: AdminRole; active: boolean }[];
  certificates: CertificateRecord[];
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const token = await getAuthIdToken();
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

export async function fetchBillingConfig(): Promise<BillingConfigResponse> {
  const res = await fetch('/api/billing/config', {
    headers: await getBearerHeaders(),
  });
  const data = (await res.json()) as BillingConfigResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not load subscription configuration.');
  return data;
}

export async function createEvcCheckoutIntent(params: {
  plan: 'monthly' | 'annual';
  senderPhone: string;
}): Promise<EvcCheckoutIntentResponse> {
  const res = await fetch('/api/billing/evc-intent', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as EvcCheckoutIntentResponse & { error?: string };
  if (!res.ok || !data.intentId || !data.intentToken) {
    throw new Error(data.error || 'Could not initialize secure EVC checkout.');
  }
  return data;
}

export async function revealEvcMerchantFinalStep(params: {
  intentId: string;
  intentToken: string;
  acceptedSecurityCheck: boolean;
}): Promise<EvcCheckoutRevealResponse> {
  const res = await fetch('/api/billing/evc-reveal', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as EvcCheckoutRevealResponse & { error?: string };
  if (!res.ok || !data.merchantNumber || !data.nonce) {
    throw new Error(data.error || 'Could not unlock final EVC payment step.');
  }
  return data;
}

export async function submitEvcPaymentRequest(params: {
  intentId: string;
  intentToken: string;
  nonce: string;
  transactionRef: string;
  userName?: string;
}): Promise<{ request: EvcPaymentRequest; message: string }> {
  const res = await fetch('/api/billing/evc-submit', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    request?: EvcPaymentRequest;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'Could not submit your EVC Plus verification request.');
  }
  return {
    request: data.request,
    message: data.message || 'EVC Plus payment submitted for verification.',
  };
}

export async function fetchMyEvcRequests(): Promise<EvcPaymentRequest[]> {
  const res = await fetch('/api/billing/evc-requests', {
    headers: await getBearerHeaders(),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { requests?: EvcPaymentRequest[] };
  return Array.isArray(data.requests) ? data.requests : [];
}

export async function resolveEvcPaymentRequest(params: {
  requestId: string;
  decision: 'approved' | 'rejected';
  note?: string;
}): Promise<EvcPaymentRequest> {
  const res = await fetch('/api/admin/evc-resolve', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { request?: EvcPaymentRequest; error?: string };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'Could not resolve EVC Plus request.');
  }
  return data.request;
}

export async function fetchPublicCatalogLessons(): Promise<CatalogLessonRecord[]> {
  try {
    const res = await fetch('/api/lessons', {
      headers: await getBearerHeaders(),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { lessons?: CatalogLessonRecord[] };
    return Array.isArray(data.lessons) ? data.lessons : [];
  } catch {
    return [];
  }
}

export async function saveAdminCatalogLesson(
  lesson: CatalogLessonRecord
): Promise<CatalogLessonRecord> {
  const res = await fetch('/api/admin/lessons', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(lesson),
  });
  const data = (await res.json()) as { lesson?: CatalogLessonRecord; error?: string };
  if (!res.ok || !data.lesson) {
    throw new Error(data.error || 'Could not publish lesson.');
  }
  return data.lesson;
}

export async function deleteAdminCatalogLesson(lessonId: string): Promise<void> {
  const res = await fetch(`/api/admin/lessons/${encodeURIComponent(lessonId)}`, {
    method: 'DELETE',
    headers: await getBearerHeaders(),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Could not delete lesson.');
  }
}

export async function verifyPurchaseOnServer(params: {
  provider: Exclude<PaymentProvider, 'admin_grant'>;
  plan: Exclude<SubscriptionPlan, 'free'>;
  receiptOrSessionId?: string;
  phoneNumber?: string;
}): Promise<{
  verified: boolean;
  entitlement: {
    tier: SubscriptionTier;
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
  };
}> {
  const res = await fetch('/api/billing/verify-purchase', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    verified?: boolean;
    entitlement?: { tier: SubscriptionTier; plan: SubscriptionPlan; status: SubscriptionStatus };
    error?: string;
  };
  if (!res.ok || !data.verified || !data.entitlement) {
    throw new Error(data.error || 'Payment verification failed.');
  }
  return { verified: true, entitlement: data.entitlement };
}

export async function restorePurchasesOnServer(): Promise<{
  restored: boolean;
  entitlement: { tier: SubscriptionTier; plan: SubscriptionPlan; status: SubscriptionStatus };
}> {
  const res = await fetch('/api/billing/restore', {
    method: 'POST',
    headers: await getBearerHeaders(),
  });
  const data = (await res.json()) as {
    restored?: boolean;
    entitlement?: { tier: SubscriptionTier; plan: SubscriptionPlan; status: SubscriptionStatus };
    error?: string;
  };
  if (!res.ok || !data.restored || !data.entitlement) {
    throw new Error(data.error || 'No verified Pro purchases found.');
  }
  return { restored: true, entitlement: data.entitlement };
}

export async function cancelSubscriptionOnServer(): Promise<{
  canceled: boolean;
  entitlement: { tier: SubscriptionTier; plan: SubscriptionPlan; status: SubscriptionStatus };
}> {
  const res = await fetch('/api/billing/cancel', {
    method: 'POST',
    headers: await getBearerHeaders(),
  });
  const data = (await res.json()) as {
    canceled?: boolean;
    entitlement?: { tier: SubscriptionTier; plan: SubscriptionPlan; status: SubscriptionStatus };
    error?: string;
  };
  if (!res.ok || !data.entitlement) {
    throw new Error(data.error || 'Could not cancel subscription.');
  }
  return { canceled: true, entitlement: data.entitlement };
}

export async function registerCertificateOnServer(cert: CertificateRecord): Promise<void> {
  try {
    await fetch('/api/certificates/register', {
      method: 'POST',
      headers: await getBearerHeaders(),
      body: JSON.stringify(cert),
    });
  } catch {
    // Non-fatal fallback if offline
  }
}

export async function lookupCertificateOnServer(certId: string): Promise<CertificateRecord | null> {
  try {
    const res = await fetch(`/api/certificates/${encodeURIComponent(certId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { certificate?: CertificateRecord };
    return data.certificate ?? null;
  } catch {
    return null;
  }
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const res = await fetch('/api/admin/overview', {
    headers: await getBearerHeaders(),
  });
  const data = (await res.json()) as AdminOverviewResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Admin access denied.');
  return data;
}

export async function updateAdminPricingConfig(
  payload: Pick<
    PlatformPricingConfig,
    'monthlyPriceUsd' | 'annualPriceUsd' | 'lifetimePriceUsd' | 'freeDailyAiLimit' | 'proDailyAiLimit'
  >
): Promise<PlatformPricingConfig> {
  const res = await fetch('/api/admin/pricing', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { pricing?: PlatformPricingConfig; error?: string };
  if (!res.ok || !data.pricing) throw new Error(data.error || 'Could not save pricing config.');
  return data.pricing;
}

export async function adminGrantSubscription(params: {
  targetUid: string;
  targetEmail: string;
  tier: SubscriptionTier;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  recordPaymentUsd?: number;
}): Promise<void> {
  const res = await fetch('/api/admin/subscriptions/grant', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not update subscription entitlement.');
}

export async function adminRefundTransaction(transactionId: string): Promise<void> {
  const res = await fetch('/api/admin/transactions/refund', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify({ transactionId }),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not process refund.');
}

export async function adminToggleCertificateRevoke(certId: string, revoked: boolean): Promise<void> {
  const res = await fetch('/api/admin/certificates/revoke', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify({ certId, revoked }),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not update certificate status.');
}

export async function adminAssignRole(params: {
  uid: string;
  email: string;
  role: AdminRole;
  active: boolean;
}): Promise<void> {
  const res = await fetch('/api/admin/roles', {
    method: 'POST',
    headers: await getBearerHeaders(),
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not save admin role.');
}
