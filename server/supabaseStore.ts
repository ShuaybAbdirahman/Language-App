import type {
  CatalogLessonRecord,
  CertificateRecord,
  EvcPaymentRequest,
  PaymentProvider,
  PlatformPricingConfig,
  SubscriptionPlan,
  SubscriptionStatus,
  SubscriptionTier,
  TransactionRecord,
} from '../src/types/lingua';
import { extractCoreReceiptDigits } from '../src/utils/checkoutSecurity';
import type {
  AdminUserRecord,
  EvcCheckoutIntent,
  EvcStrikeRecord,
  PlatformLedgerState,
  UserEntitlement,
} from './ledgerStore';

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  );
}

export function validateSupabaseBaseUrl(rawUrl: string | undefined): string | null {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getSupabaseCredentials(): { baseUrl: string; serviceRoleKey: string } | null {
  const baseUrl = validateSupabaseBaseUrl(process.env.SUPABASE_URL);
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || serviceRoleKey.length < 20) {
    return null;
  }
  return { baseUrl, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseCredentials() !== null;
}

async function supabaseRestRequest<T = unknown>(params: {
  table: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  query?: Record<string, string>;
  body?: unknown;
  prefer?: string;
}): Promise<T | null> {
  const creds = getSupabaseCredentials();
  if (!creds) return null;

  const safeTable = params.table.replace(/[^a-zA-Z0-9_]/g, '');
  const url = new URL(`/rest/v1/${safeTable}`, creds.baseUrl);
  if (params.query) {
    for (const [key, value] of Object.entries(params.query)) {
      url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = {
    apikey: creds.serviceRoleKey,
    Authorization: `Bearer ${creds.serviceRoleKey}`,
    'Content-Type': 'application/json',
  };
  if (params.prefer) {
    headers.Prefer = params.prefer;
  }

  const response = await fetch(url.toString(), {
    method: params.method ?? 'GET',
    headers,
    body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Supabase REST ${safeTable} (${response.status}): ${errText.slice(0, 180)}`);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text) as T;
}

export function mapPricingToSupabaseRow(pricing: PlatformPricingConfig) {
  return {
    config_id: pricing.configId || 'pricing',
    monthly_price_usd: pricing.monthlyPriceUsd,
    annual_price_usd: pricing.annualPriceUsd,
    lifetime_price_usd: pricing.lifetimePriceUsd,
    free_daily_ai_limit: pricing.freeDailyAiLimit,
    pro_daily_ai_limit: pricing.proDailyAiLimit,
    updated_by: pricing.updatedBy,
    updated_at: pricing.updatedAtIso,
  };
}

export function mapEvcRequestToSupabaseRow(req: EvcPaymentRequest) {
  return {
    id: req.id,
    user_id: req.userId,
    user_email: req.userEmail,
    user_name: req.userName,
    plan: req.plan,
    amount_usd: req.amountUsd,
    sender_phone: req.senderPhone,
    transaction_ref: req.transactionRef,
    core_receipt_digits: extractCoreReceiptDigits(req.transactionRef),
    payment_tag: req.paymentTag ?? '',
    merchant_number: req.merchantNumber,
    status: req.status,
    risk_level: req.riskLevel ?? 'trusted',
    prior_rejections: req.priorRejections ?? 0,
    note: req.note ?? '',
    created_at: req.createdAtIso,
    updated_at: req.updatedAtIso,
  };
}

export function mapEntitlementToSupabaseProfilePatch(ent: UserEntitlement) {
  return {
    uid: ent.userId,
    email: ent.email,
    subscription_tier: ent.tier,
    subscription_plan: ent.plan,
    subscription_status: ent.status,
    payment_provider: ent.provider,
    external_ref: ent.externalRef,
    updated_at: ent.updatedAtIso,
  };
}

export async function hydrateLedgerFromSupabase(
  current: PlatformLedgerState
): Promise<PlatformLedgerState | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const [configRows, requestRows, intentRows, strikeRows, txRows, profileRows, lessonRows, certRows, adminRows] =
      await Promise.all([
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'platform_config',
          query: { select: '*', config_id: 'eq.pricing', limit: '1' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'evc_payment_requests',
          query: { select: '*', order: 'created_at.desc', limit: '250' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'evc_payment_intents',
          query: { select: '*', order: 'created_at.desc', limit: '200' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'evc_security_strikes',
          query: { select: '*', limit: '300' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'transactions',
          query: { select: '*', order: 'created_at.desc', limit: '300' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'profiles',
          query: {
            select: 'uid,email,subscription_tier,subscription_plan,subscription_status,payment_provider,external_ref,updated_at',
            limit: '500',
          },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'catalog_lessons',
          query: { select: '*', order: 'stage_order.asc', limit: '200' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'certificates',
          query: { select: '*', order: 'issued_at.desc', limit: '200' },
        }),
        supabaseRestRequest<Array<Record<string, unknown>>>({
          table: 'admin_roles',
          query: { select: '*', limit: '50' },
        }),
      ]);

    const next: PlatformLedgerState = {
      ...current,
      entitlements: { ...current.entitlements },
      evcIntents: { ...current.evcIntents },
      evcStrikes: { ...current.evcStrikes },
      certificates: { ...current.certificates },
      admins: { ...current.admins },
    };

    if (configRows && configRows.length > 0) {
      const row = configRows[0];
      next.pricing = {
        configId: String(row.config_id || 'pricing'),
        monthlyPriceUsd: Number(row.monthly_price_usd ?? current.pricing.monthlyPriceUsd),
        annualPriceUsd: Number(row.annual_price_usd ?? current.pricing.annualPriceUsd),
        lifetimePriceUsd: Number(row.lifetime_price_usd ?? current.pricing.lifetimePriceUsd),
        freeDailyAiLimit: Number(row.free_daily_ai_limit ?? current.pricing.freeDailyAiLimit),
        proDailyAiLimit: Number(row.pro_daily_ai_limit ?? current.pricing.proDailyAiLimit),
        updatedBy: String(row.updated_by ?? current.pricing.updatedBy),
        updatedAtIso: String(row.updated_at ?? current.pricing.updatedAtIso),
      };
    }

    if (requestRows && requestRows.length > 0) {
      next.evcRequests = requestRows.map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        userEmail: String(r.user_email ?? ''),
        userName: String(r.user_name ?? 'Student'),
        plan: r.plan === 'annual' ? 'annual' : 'monthly',
        amountUsd: Number(r.amount_usd ?? 3),
        senderPhone: String(r.sender_phone ?? ''),
        transactionRef: String(r.transaction_ref ?? ''),
        paymentTag: r.payment_tag ? String(r.payment_tag) : undefined,
        merchantNumber: String(r.merchant_number ?? ''),
        status: (r.status as EvcPaymentRequest['status']) ?? 'pending',
        riskLevel: (r.risk_level as EvcPaymentRequest['riskLevel']) ?? 'trusted',
        priorRejections: Number(r.prior_rejections ?? 0),
        note: r.note ? String(r.note) : undefined,
        createdAtIso: String(r.created_at ?? new Date().toISOString()),
        updatedAtIso: String(r.updated_at ?? new Date().toISOString()),
      }));
    }

    if (intentRows) {
      for (const r of intentRows) {
        const id = String(r.intent_id);
        const intent: EvcCheckoutIntent = {
          intentId: id,
          userId: String(r.user_id),
          userEmail: String(r.user_email ?? ''),
          ipHash: String(r.ip_hash ?? ''),
          plan: 'monthly',
          amountUsd: Number(r.amount_usd ?? 3),
          senderPhone: String(r.sender_phone ?? ''),
          paymentTag: String(r.payment_tag ?? ''),
          maskedMerchantPhone: String(r.masked_merchant_phone ?? ''),
          nonce: r.nonce ? String(r.nonce) : undefined,
          revealCount: Number(r.reveal_count ?? 0),
          consumed: Boolean(r.consumed),
          expiresAtMs: new Date(String(r.expires_at)).getTime(),
          createdAtIso: String(r.created_at ?? new Date().toISOString()),
        };
        next.evcIntents[id] = intent;
      }
    }

    if (strikeRows) {
      for (const r of strikeRows) {
        const rec: EvcStrikeRecord = {
          count: Number(r.strike_count ?? 0),
          lastStrikeMs: new Date(String(r.last_strike_at)).getTime(),
          lockedUntilMs: r.locked_until ? new Date(String(r.locked_until)).getTime() : 0,
        };
        next.evcStrikes[String(r.strike_key)] = rec;
      }
    }

    if (txRows && txRows.length > 0) {
      next.transactions = txRows.map((t) => ({
        id: String(t.id),
        userId: String(t.user_id),
        userEmail: String(t.user_email ?? ''),
        userName: String(t.user_name ?? 'Student'),
        plan: (t.plan as SubscriptionPlan) ?? 'monthly',
        provider: (t.provider as PaymentProvider) ?? 'waafipay_somali',
        amountUsd: Number(t.amount_usd ?? 0),
        status: (t.status as TransactionRecord['status']) ?? 'succeeded',
        externalRef: String(t.external_ref ?? ''),
        createdAtIso: String(t.created_at ?? new Date().toISOString()),
        updatedAtIso: String(t.updated_at ?? new Date().toISOString()),
      }));
    }

    if (profileRows) {
      for (const p of profileRows) {
        const uid = String(p.uid);
        if (!next.knownUserIds.includes(uid)) {
          next.knownUserIds.push(uid);
        }
        next.entitlements[uid] = {
          userId: uid,
          email: String(p.email ?? ''),
          tier: (p.subscription_tier as SubscriptionTier) ?? 'free',
          plan: (p.subscription_plan as SubscriptionPlan) ?? 'free',
          status: (p.subscription_status as SubscriptionStatus) ?? 'active',
          provider: (p.payment_provider as PaymentProvider) ?? 'none',
          externalRef: String(p.external_ref ?? ''),
          updatedAtIso: String(p.updated_at ?? new Date().toISOString()),
        };
      }
    }

    if (lessonRows && lessonRows.length > 0) {
      next.catalogLessons = lessonRows.map((l) => ({
        lessonId: String(l.lesson_id),
        language: 'english',
        cefrLevel: (l.cefr_level as CatalogLessonRecord['cefrLevel']) ?? 'A1',
        stageOrder: Number(l.stage_order ?? 1),
        durationMinutes: Number(l.duration_minutes ?? 15),
        proOnly: Boolean(l.pro_only),
        title: String(l.title ?? ''),
        subtitle: String(l.subtitle ?? ''),
        grammarTopic: String(l.grammar_topic ?? ''),
        grammarSummary: String(l.grammar_summary ?? ''),
        exampleSentence: String(l.example_sentence ?? ''),
        somaliTranslation: String(l.somali_translation ?? ''),
        vocabularyItems: Array.isArray(l.vocabulary_items) ? (l.vocabulary_items as CatalogLessonRecord['vocabularyItems']) : [],
        quizQuestions: Array.isArray(l.quiz_questions) ? (l.quiz_questions as CatalogLessonRecord['quizQuestions']) : [],
        active: Boolean(l.active),
        updatedAtIso: String(l.updated_at ?? new Date().toISOString()),
      }));
    }

    if (certRows) {
      for (const c of certRows) {
        const certId = String(c.cert_id);
        const cert: CertificateRecord = {
          certId,
          userId: String(c.user_id),
          studentName: String(c.student_name ?? 'Learner'),
          language: 'english',
          cefrLevel: (c.cefr_level as CertificateRecord['cefrLevel']) ?? 'A1',
          finalScore: Number(c.final_score ?? 0),
          issuer: String(c.issuer ?? 'LinguaMaster Online Academy'),
          accredited: Boolean(c.accredited),
          revoked: Boolean(c.revoked),
          issuedAtIso: String(c.issued_at ?? new Date().toISOString()),
        };
        next.certificates[certId] = cert;
      }
    }

    if (adminRows) {
      for (const a of adminRows) {
        const uid = String(a.uid);
        const admin: AdminUserRecord = {
          uid,
          email: String(a.email ?? ''),
          role: (a.role as AdminUserRecord['role']) ?? 'moderator',
          active: Boolean(a.active),
        };
        next.admins[uid] = admin;
      }
    }

    return next;
  } catch (err) {
    console.warn('Supabase hydration deferred (verify schema.sql is applied):', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function syncLedgerToSupabase(state: PlatformLedgerState): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const tasks: Promise<unknown>[] = [
      supabaseRestRequest({
        table: 'platform_config',
        method: 'POST',
        query: { on_conflict: 'config_id' },
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: [mapPricingToSupabaseRow(state.pricing)],
      }),
    ];

    const entitlements = Object.values(state.entitlements);
    if (entitlements.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'profiles',
          method: 'POST',
          query: { on_conflict: 'uid' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: entitlements.map(mapEntitlementToSupabaseProfilePatch),
        })
      );
    }

    if (state.evcRequests.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'evc_payment_requests',
          method: 'POST',
          query: { on_conflict: 'id' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: state.evcRequests.slice(0, 100).map(mapEvcRequestToSupabaseRow),
        })
      );
    }

    const intents = Object.values(state.evcIntents);
    if (intents.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'evc_payment_intents',
          method: 'POST',
          query: { on_conflict: 'intent_id' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: intents.slice(0, 100).map((it) => ({
            intent_id: it.intentId,
            user_id: it.userId,
            user_email: it.userEmail,
            ip_hash: it.ipHash ?? '',
            plan: it.plan,
            amount_usd: it.amountUsd,
            sender_phone: it.senderPhone,
            payment_tag: it.paymentTag,
            masked_merchant_phone: it.maskedMerchantPhone,
            nonce: it.nonce ?? null,
            reveal_count: it.revealCount ?? 0,
            consumed: it.consumed,
            expires_at: new Date(it.expiresAtMs).toISOString(),
            created_at: it.createdAtIso,
          })),
        })
      );
    }

    const strikes = Object.entries(state.evcStrikes);
    if (strikes.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'evc_security_strikes',
          method: 'POST',
          query: { on_conflict: 'strike_key' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: strikes.map(([key, rec]) => ({
            strike_key: key,
            strike_count: rec.count,
            last_strike_at: new Date(rec.lastStrikeMs).toISOString(),
            locked_until: rec.lockedUntilMs > 0 ? new Date(rec.lockedUntilMs).toISOString() : null,
          })),
        })
      );
    }

    if (state.transactions.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'transactions',
          method: 'POST',
          query: { on_conflict: 'id' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: state.transactions.slice(0, 150).map((tx) => ({
            id: tx.id,
            user_id: tx.userId,
            user_email: tx.userEmail,
            user_name: tx.userName,
            plan: tx.plan,
            provider: tx.provider,
            amount_usd: tx.amountUsd,
            status: tx.status,
            external_ref: tx.externalRef,
            created_at: tx.createdAtIso,
            updated_at: tx.updatedAtIso,
          })),
        })
      );
    }

    if (state.catalogLessons.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'catalog_lessons',
          method: 'POST',
          query: { on_conflict: 'lesson_id' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: state.catalogLessons.map((lesson) => ({
            lesson_id: lesson.lessonId,
            language: 'english',
            cefr_level: lesson.cefrLevel,
            stage_order: lesson.stageOrder ?? 1,
            duration_minutes: lesson.durationMinutes ?? 15,
            pro_only: Boolean(lesson.proOnly),
            title: lesson.title,
            subtitle: lesson.subtitle,
            grammar_topic: lesson.grammarTopic,
            grammar_summary: lesson.grammarSummary,
            example_sentence: lesson.exampleSentence ?? '',
            somali_translation: lesson.somaliTranslation ?? '',
            vocabulary_items: lesson.vocabularyItems ?? [],
            quiz_questions: lesson.quizQuestions ?? [],
            active: lesson.active,
            updated_at: lesson.updatedAtIso,
          })),
        })
      );
    }

    const certificates = Object.values(state.certificates);
    if (certificates.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'certificates',
          method: 'POST',
          query: { on_conflict: 'cert_id' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: certificates.map((cert) => ({
            cert_id: cert.certId,
            user_id: cert.userId,
            student_name: cert.studentName,
            cefr_level: cert.cefrLevel,
            final_score: cert.finalScore,
            issuer: cert.issuer,
            accredited: cert.accredited,
            revoked: cert.revoked,
            issued_at: cert.issuedAtIso,
          })),
        })
      );
    }

    const admins = Object.values(state.admins);
    if (admins.length > 0) {
      tasks.push(
        supabaseRestRequest({
          table: 'admin_roles',
          method: 'POST',
          query: { on_conflict: 'uid' },
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: admins.map((adm) => ({
            uid: adm.uid,
            email: adm.email,
            role: adm.role,
            active: adm.active,
          })),
        })
      );
    }

    await Promise.all(tasks);
  } catch (err) {
    console.warn('Supabase background sync warning:', err instanceof Error ? err.message : err);
  }
}

export async function deleteCatalogLessonFromSupabase(lessonId: string): Promise<void> {
  if (!isSupabaseConfigured() || !lessonId) return;
  try {
    await supabaseRestRequest({
      table: 'catalog_lessons',
      method: 'DELETE',
      query: { lesson_id: `eq.${lessonId}` },
    });
  } catch (err) {
    console.warn('Supabase catalog lesson delete warning:', err instanceof Error ? err.message : err);
  }
}
