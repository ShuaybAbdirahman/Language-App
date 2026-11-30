import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CatalogLessonRecord,
  CefrLevel,
  EvcPaymentRequest,
  PaymentProvider,
  RoomChatMessage,
  SubscriptionPlan,
  SubscriptionTier,
  TransactionRecord,
} from './src/types/lingua';
import { computeRevenueAnalytics, getEffectiveTier } from './src/utils/subscriptionEngine';
import { hashClientIp, verifyFirebaseBearerToken } from './server/firebaseAuth';
import {
  appendRoomMessage,
  EVC_MERCHANT_NUMBER,
  getProviderAvailability,
  getQuotaStatus,
  getRoomHistory,
  getUserEntitlement,
  isAuthorizedServerAdmin,
  loadLedger,
  recordAiUsageAndCheckQuota,
  registerKnownUser,
  saveLedger,
} from './server/ledgerStore';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateLanguage(val: unknown): val is 'english' | 'arabic' {
  return val === 'english' || val === 'arabic';
}

function validateExplanationLanguage(val: unknown): val is 'somali' | 'english' {
  return val === 'somali' || val === 'english';
}

function validateCefr(val: unknown): val is CefrLevel {
  return typeof val === 'string' && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(val);
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  let extracted = raw;
  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        error?: { message?: string; status?: string; code?: number };
      };
      if (parsed?.error?.message) {
        extracted = parsed.error.message;
      }
    } catch {
      // keep raw
    }
  }

  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API key is invalid or missing permissions. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI tutor rate limit reached temporarily. Please wait a moment and try again.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503') || raw.toLowerCase().includes('high demand')) {
    return {
      status: 503,
      message: 'The AI tutor is temporarily experiencing high demand. Please try again in a few seconds.',
    };
  }
  return {
    status: 502,
    message: `AI service error: ${extracted.slice(0, 220)}`,
  };
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('UNAVAILABLE') ||
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.toLowerCase().includes('high demand');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 200);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

async function resolveCallerContext(req: Request): Promise<{
  uid: string | null;
  email: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  tier: SubscriptionTier;
  quotaKey: string;
}> {
  const verified = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);
  if (verified) {
    registerKnownUser(verified.uid);
    const entitlement = getUserEntitlement(verified.uid);
    const tier = entitlement
      ? getEffectiveTier({
          subscriptionTier: entitlement.tier,
          subscriptionStatus: entitlement.status,
        })
      : 'free';
    const isAdmin = isAuthorizedServerAdmin(verified.uid, verified.isSuperAdmin);
    return {
      uid: verified.uid,
      email: verified.email,
      isSuperAdmin: verified.isSuperAdmin,
      isAdmin,
      tier: isAdmin ? 'pro' : tier,
      quotaKey: `user:${verified.uid}`,
    };
  }

  const forwarded = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local');
  const ipHash = hashClientIp(forwarded.split(',')[0].trim());
  return {
    uid: null,
    email: '',
    isSuperAdmin: false,
    isAdmin: false,
    tier: 'free',
    quotaKey: `anon:${ipHash}`,
  };
}

function getPlanPrice(plan: SubscriptionPlan): number {
  const { pricing } = loadLedger();
  if (plan === 'monthly') return pricing.monthlyPriceUsd;
  if (plan === 'annual') return pricing.annualPriceUsd;
  if (plan === 'lifetime') return pricing.lifetimePriceUsd;
  return 0;
}

interface RoomSocketMeta {
  ws: WebSocket;
  roomId: string;
  userId: string;
  userName: string;
  userLevel: CefrLevel;
  lastSentAtMs: number;
}

function setupLanguageRoomSockets(server: http.Server): void {
  const wss = new WebSocketServer({ server, path: '/ws/rooms' });
  const rooms = new Map<string, Set<RoomSocketMeta>>();

  const broadcastPresence = (roomId: string) => {
    const members = rooms.get(roomId);
    if (!members) return;
    const participants = Array.from(members).map((m) => ({
      userId: m.userId,
      userName: m.userName,
      userLevel: m.userLevel,
    }));
    const payload = JSON.stringify({
      type: 'room:presence',
      roomId,
      participants,
      count: participants.length,
    });
    members.forEach((m) => {
      if (m.ws.readyState === WebSocket.OPEN) {
        m.ws.send(payload);
      }
    });
  };

  wss.on('connection', (ws: WebSocket) => {
    let clientMeta: RoomSocketMeta | null = null;

    const detachCurrent = () => {
      if (!clientMeta) return;
      const set = rooms.get(clientMeta.roomId);
      if (set) {
        set.delete(clientMeta);
        if (set.size === 0) {
          rooms.delete(clientMeta.roomId);
        } else {
          broadcastPresence(clientMeta.roomId);
        }
      }
      clientMeta = null;
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          roomId?: string;
          userId?: string;
          userName?: string;
          userLevel?: CefrLevel;
          text?: string;
          messageId?: string;
          isVoiceTranscript?: boolean;
          proOnly?: boolean;
          authToken?: string;
        };

        if (msg.type === 'room:join') {
          const roomId = String(msg.roomId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
          if (!roomId) return;

          detachCurrent();

          const safeUid = String(msg.userId ?? `guest_${crypto.randomUUID().slice(0, 8)}`)
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 128);
          const safeName = String(msg.userName ?? 'University Student').trim().slice(0, 80) || 'Student';
          const safeLevel: CefrLevel = validateCefr(msg.userLevel) ? msg.userLevel : 'A1';

          clientMeta = {
            ws,
            roomId,
            userId: safeUid,
            userName: safeName,
            userLevel: safeLevel,
            lastSentAtMs: 0,
          };

          if (!rooms.has(roomId)) {
            rooms.set(roomId, new Set());
          }
          rooms.get(roomId)!.add(clientMeta);

          ws.send(
            JSON.stringify({
              type: 'room:history',
              roomId,
              messages: getRoomHistory(roomId),
            })
          );
          broadcastPresence(roomId);
          return;
        }

        if (msg.type === 'room:leave') {
          detachCurrent();
          return;
        }

        if (msg.type === 'room:message' && clientMeta) {
          const now = Date.now();
          if (now - clientMeta.lastSentAtMs < 500) {
            ws.send(JSON.stringify({ type: 'room:error', error: 'Please wait a moment before sending another message.' }));
            return;
          }
          const cleanText = String(msg.text ?? '').trim().slice(0, 1200);
          if (!cleanText) return;
          clientMeta.lastSentAtMs = now;

          const chatMsg: RoomChatMessage = {
            id: String(msg.messageId ?? `rm_${crypto.randomUUID().slice(0, 12)}`)
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 128),
            roomId: clientMeta.roomId,
            senderId: clientMeta.userId,
            senderName: clientMeta.userName,
            senderLevel: clientMeta.userLevel,
            text: cleanText,
            isVoiceTranscript: Boolean(msg.isVoiceTranscript),
            createdAtIso: new Date().toISOString(),
          };

          appendRoomMessage(clientMeta.roomId, chatMsg);
          const members = rooms.get(clientMeta.roomId);
          const outgoing = JSON.stringify({ type: 'room:message', message: chatMsg });
          members?.forEach((m) => {
            if (m.ws.readyState === WebSocket.OPEN) {
              m.ws.send(outgoing);
            }
          });
        }
      } catch {
        // Ignore malformed websocket packets cleanly
      }
    });

    ws.on('close', detachCurrent);
    ws.on('error', detachCurrent);
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasKey = Boolean(getAiClient());
    res.json({ ok: true, aiConfigured: hasKey, providers: getProviderAvailability() });
  });

  // ---------------------------------------------------------------------------
  // Subscription & Billing Endpoints (No Invented Confirmations)
  // ---------------------------------------------------------------------------
  app.get('/api/billing/config', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    const ledger = loadLedger();
    const entitlement = caller.uid ? getUserEntitlement(caller.uid) : null;
    const quota = getQuotaStatus(caller.quotaKey, caller.tier);
    const isOwnerFreePro = caller.isAdmin && (!entitlement || entitlement.tier !== 'pro');

    res.json({
      pricing: ledger.pricing,
      providers: getProviderAvailability(),
      evcMerchantNumber: EVC_MERCHANT_NUMBER,
      caller: {
        authenticated: Boolean(caller.uid),
        isAdmin: caller.isAdmin,
        tier: caller.tier,
        plan: isOwnerFreePro ? 'lifetime' : entitlement?.plan ?? 'free',
        status: isOwnerFreePro ? 'active' : entitlement?.status ?? 'active',
        provider: isOwnerFreePro ? 'admin_grant' : entitlement?.provider ?? null,
        quotaUsedToday: quota.usedToday,
        quotaLimitToday: quota.limit,
      },
    });
  });

  app.post('/api/billing/evc-submit', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({
        error: 'Please sign in with your verified account before submitting an EVC Plus payment for verification.',
      });
      return;
    }

    const { plan, senderPhone, transactionRef, userName } = req.body ?? {};
    if (plan !== 'monthly' && plan !== 'annual') {
      res.status(400).json({ error: 'Select Monthly ($5.00) or Yearly ($50.00) plan.' });
      return;
    }

    const cleanPhone = typeof senderPhone === 'string' ? senderPhone.replace(/[^0-9+]/g, '') : '';
    if (cleanPhone.length < 7 || cleanPhone.length > 20) {
      res.status(400).json({ error: 'Enter the valid EVC Plus phone number you sent the payment from.' });
      return;
    }

    const cleanRef =
      typeof transactionRef === 'string' && transactionRef.trim().length > 0
        ? transactionRef.trim().slice(0, 80)
        : `EVC-${Date.now().toString().slice(-6)}`;

    const ledger = loadLedger();
    const nowIso = new Date().toISOString();
    const amountUsd = getPlanPrice(plan);

    const requestRecord: EvcPaymentRequest = {
      id: `evc_req_${crypto.randomUUID().slice(0, 12)}`,
      userId: caller.uid,
      userEmail: caller.email,
      userName: String(userName || caller.email.split('@')[0] || 'Learner').trim().slice(0, 80),
      plan,
      amountUsd,
      senderPhone: cleanPhone,
      transactionRef: cleanRef,
      merchantNumber: EVC_MERCHANT_NUMBER,
      status: 'pending',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    ledger.evcRequests.unshift(requestRecord);
    if (ledger.evcRequests.length > 250) {
      ledger.evcRequests = ledger.evcRequests.slice(0, 250);
    }
    saveLedger(ledger);

    res.json({
      submitted: true,
      request: requestRecord,
      message: `Submitted $${amountUsd.toFixed(2)} EVC Plus verification request to ${EVC_MERCHANT_NUMBER}. Owner review activates Pro once confirmed.`,
    });
  });

  app.get('/api/billing/evc-requests', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.json({ requests: [] });
      return;
    }
    const ledger = loadLedger();
    const own = ledger.evcRequests.filter((r) => r.userId === caller.uid).slice(0, 25);
    res.json({ requests: own });
  });

  app.post('/api/billing/verify-purchase', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({
        error: 'Please sign in with your verified Google account before activating or verifying a subscription.',
      });
      return;
    }

    const { provider, plan, receiptOrSessionId, phoneNumber } = req.body ?? {};
    const validProviders: PaymentProvider[] = [
      'apple_iap',
      'google_play',
      'revenuecat',
      'stripe',
      'waafipay_somali',
    ];
    const validPlans: SubscriptionPlan[] = ['monthly', 'annual', 'lifetime'];

    if (!validProviders.includes(provider) || !validPlans.includes(plan)) {
      res.status(400).json({ error: 'Invalid payment provider or subscription plan.' });
      return;
    }

    const availability = getProviderAvailability();
    const ledger = loadLedger();
    const expectedAmount = getPlanPrice(plan);

    // 1. Stripe Web Checkout Verification
    if (provider === 'stripe') {
      if (!availability.stripe) {
        res.status(503).json({
          error:
            'Stripe billing is not configured on this server yet. Add STRIPE_SECRET_KEY in Settings > Secrets to verify live web checkout sessions.',
          missingCredentials: ['STRIPE_SECRET_KEY'],
        });
        return;
      }
      const sessionId = typeof receiptOrSessionId === 'string' ? receiptOrSessionId.trim() : '';
      if (!sessionId) {
        res.status(400).json({ error: 'A valid Stripe Checkout Session ID is required.' });
        return;
      }
      try {
        const stripeRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
          {
            headers: {
              Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
            },
          }
        );
        const sessionData = (await stripeRes.json()) as {
          payment_status?: string;
          amount_total?: number;
          error?: { message?: string };
        };
        if (!stripeRes.ok || sessionData.payment_status !== 'paid') {
          res.status(402).json({
            error: sessionData.error?.message || 'Stripe payment is not marked as paid.',
          });
          return;
        }
        const paidUsd = Number(((sessionData.amount_total ?? expectedAmount * 100) / 100).toFixed(2));
        const nowIso = new Date().toISOString();
        const tx: TransactionRecord = {
          id: `tx_${crypto.randomUUID().slice(0, 12)}`,
          userId: caller.uid,
          userEmail: caller.email,
          userName: caller.email.split('@')[0] || 'Student',
          plan,
          provider: 'stripe',
          amountUsd: paidUsd,
          status: 'succeeded',
          externalRef: sessionId,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        ledger.transactions.unshift(tx);
        ledger.entitlements[caller.uid] = {
          userId: caller.uid,
          email: caller.email,
          tier: 'pro',
          plan,
          status: 'active',
          provider: 'stripe',
          externalRef: sessionId,
          updatedAtIso: nowIso,
        };
        saveLedger(ledger);
        res.json({ verified: true, entitlement: ledger.entitlements[caller.uid], transaction: tx });
        return;
      } catch (err) {
        res.status(502).json({
          error: `Unable to contact Stripe verification API: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }

    // 2. RevenueCat Subscriber Verification (iOS & Android Cross-Platform)
    if (provider === 'revenuecat' || provider === 'apple_iap' || provider === 'google_play') {
      if (availability.revenuecat) {
        try {
          const rcRes = await fetch(
            `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(caller.uid)}`,
            {
              headers: {
                Authorization: `Bearer ${process.env.REVENUECAT_SECRET_API_KEY}`,
              },
            }
          );
          if (!rcRes.ok) {
            res.status(402).json({ error: 'No verified active entitlement found in RevenueCat for this account.' });
            return;
          }
          const rcJson = (await rcRes.json()) as {
            subscriber?: {
              entitlements?: Record<string, { expires_date?: string | null }>;
            };
          };
          const proEnt = rcJson.subscriber?.entitlements?.pro;
          const isValidEnt =
            proEnt && (!proEnt.expires_date || new Date(proEnt.expires_date).getTime() > Date.now());
          if (!isValidEnt) {
            res.status(402).json({ error: 'RevenueCat reports no active Pro entitlement for this account.' });
            return;
          }
          const nowIso = new Date().toISOString();
          const tx: TransactionRecord = {
            id: `tx_${crypto.randomUUID().slice(0, 12)}`,
            userId: caller.uid,
            userEmail: caller.email,
            userName: caller.email.split('@')[0] || 'Student',
            plan,
            provider,
            amountUsd: expectedAmount,
            status: 'succeeded',
            externalRef: String(receiptOrSessionId || `rc_${caller.uid}`).slice(0, 120),
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
          };
          ledger.transactions.unshift(tx);
          ledger.entitlements[caller.uid] = {
            userId: caller.uid,
            email: caller.email,
            tier: 'pro',
            plan,
            status: 'active',
            provider,
            externalRef: tx.externalRef,
            updatedAtIso: nowIso,
          };
          saveLedger(ledger);
          res.json({ verified: true, entitlement: ledger.entitlements[caller.uid], transaction: tx });
          return;
        } catch (err) {
          res.status(502).json({
            error: `RevenueCat verification failed: ${err instanceof Error ? err.message : String(err)}`,
          });
          return;
        }
      }

      const missing =
        provider === 'apple_iap'
          ? ['APPLE_IAP_SHARED_SECRET or REVENUECAT_SECRET_API_KEY']
          : provider === 'google_play'
          ? ['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON or REVENUECAT_SECRET_API_KEY']
          : ['REVENUECAT_SECRET_API_KEY'];

      res.status(503).json({
        error: `Store receipt verification requires backend credentials (${missing.join(', ')}) in Settings > Secrets. Unverified store receipts are never accepted.`,
        missingCredentials: missing,
      });
      return;
    }

    // 3. Somali Mobile Money via WaafiPay (EVC Plus / Zaad / Sahal)
    if (provider === 'waafipay_somali') {
      if (!availability.waafipay_somali) {
        res.status(503).json({
          error:
            'Somali Mobile Money (WaafiPay: EVC Plus / Zaad / Sahal) requires WAAFIPAY_MERCHANT_UID, WAAFIPAY_API_USER_ID, and WAAFIPAY_API_KEY in Settings > Secrets.',
          missingCredentials: ['WAAFIPAY_MERCHANT_UID', 'WAAFIPAY_API_USER_ID', 'WAAFIPAY_API_KEY'],
        });
        return;
      }
      const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^0-9+]/g, '') : '';
      if (cleanPhone.length < 8) {
        res.status(400).json({ error: 'Please enter a valid Somali mobile money number (EVC Plus / Zaad / Sahal).' });
        return;
      }

      try {
        const waafiRes = await fetch('https://api.waafipay.net/asm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            schemaVersion: '1.0',
            requestId: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            channelName: 'WEB',
            serviceName: 'API_PURCHASE',
            serviceParams: {
              merchantUid: process.env.WAAFIPAY_MERCHANT_UID,
              apiUserId: process.env.WAAFIPAY_API_USER_ID,
              apiKey: process.env.WAAFIPAY_API_KEY,
              paymentMethod: 'MWALLET_ACCOUNT',
              payerInfo: { accountNo: cleanPhone },
              transactionInfo: {
                referenceId: `LM-${caller.uid.slice(0, 8)}-${Date.now()}`,
                invoiceId: `INV-${Date.now()}`,
                amount: expectedAmount.toFixed(2),
                currency: 'USD',
                description: `LinguaMaster Pro (${plan})`,
              },
            },
          }),
        });
        const waafiData = (await waafiRes.json()) as {
          responseCode?: string;
          responseMsg?: string;
          params?: { transactionId?: string; state?: string };
        };

        if (!waafiRes.ok || waafiData.responseCode !== '2001') {
          const failedTx: TransactionRecord = {
            id: `tx_${crypto.randomUUID().slice(0, 12)}`,
            userId: caller.uid,
            userEmail: caller.email,
            userName: caller.email.split('@')[0] || 'Student',
            plan,
            provider: 'waafipay_somali',
            amountUsd: expectedAmount,
            status: 'failed',
            externalRef: String(waafiData.params?.transactionId || 'waafi_declined'),
            createdAtIso: new Date().toISOString(),
            updatedAtIso: new Date().toISOString(),
          };
          ledger.transactions.unshift(failedTx);
          saveLedger(ledger);
          res.status(402).json({
            error: waafiData.responseMsg || 'WaafiPay mobile money transaction was declined or canceled.',
          });
          return;
        }

        const nowIso = new Date().toISOString();
        const tx: TransactionRecord = {
          id: `tx_${crypto.randomUUID().slice(0, 12)}`,
          userId: caller.uid,
          userEmail: caller.email,
          userName: caller.email.split('@')[0] || 'Student',
          plan,
          provider: 'waafipay_somali',
          amountUsd: expectedAmount,
          status: 'succeeded',
          externalRef: String(waafiData.params?.transactionId || `waafi_${Date.now()}`),
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        ledger.transactions.unshift(tx);
        ledger.entitlements[caller.uid] = {
          userId: caller.uid,
          email: caller.email,
          tier: 'pro',
          plan,
          status: 'active',
          provider: 'waafipay_somali',
          externalRef: tx.externalRef,
          updatedAtIso: nowIso,
        };
        saveLedger(ledger);
        res.json({ verified: true, entitlement: ledger.entitlements[caller.uid], transaction: tx });
      } catch (err) {
        res.status(502).json({
          error: `WaafiPay mobile money error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }
  });

  app.post('/api/billing/restore', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({ error: 'Sign in with Google to restore verified purchases.' });
      return;
    }

    const existing = getUserEntitlement(caller.uid);
    if (existing && existing.tier === 'pro' && existing.status === 'active') {
      res.json({ restored: true, entitlement: existing });
      return;
    }

    if (process.env.REVENUECAT_SECRET_API_KEY?.trim()) {
      try {
        const rcRes = await fetch(
          `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(caller.uid)}`,
          {
            headers: {
              Authorization: `Bearer ${process.env.REVENUECAT_SECRET_API_KEY}`,
            },
          }
        );
        if (rcRes.ok) {
          const rcJson = (await rcRes.json()) as {
            subscriber?: {
              entitlements?: Record<string, { expires_date?: string | null; product_identifier?: string }>;
            };
          };
          const proEnt = rcJson.subscriber?.entitlements?.pro;
          if (proEnt && (!proEnt.expires_date || new Date(proEnt.expires_date).getTime() > Date.now())) {
            const ledger = loadLedger();
            const plan: SubscriptionPlan = proEnt.product_identifier?.includes('annual')
              ? 'annual'
              : proEnt.product_identifier?.includes('lifetime')
              ? 'lifetime'
              : 'monthly';
            ledger.entitlements[caller.uid] = {
              userId: caller.uid,
              email: caller.email,
              tier: 'pro',
              plan,
              status: 'active',
              provider: 'revenuecat',
              externalRef: `rc_restore_${caller.uid}`,
              updatedAtIso: new Date().toISOString(),
            };
            saveLedger(ledger);
            res.json({ restored: true, entitlement: ledger.entitlements[caller.uid] });
            return;
          }
        }
      } catch {
        // continue to not found
      }
    }

    res.status(404).json({
      restored: false,
      error: 'No verified active Pro subscription was found for this account.',
    });
  });

  app.post('/api/billing/cancel', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ledger = loadLedger();
    const current = ledger.entitlements[caller.uid];
    if (!current || current.tier !== 'pro') {
      res.status(400).json({ error: 'No active Pro subscription found to cancel.' });
      return;
    }
    const nowIso = new Date().toISOString();
    current.status = 'canceled';
    current.tier = 'free';
    current.updatedAtIso = nowIso;
    ledger.transactions.unshift({
      id: `tx_can_${crypto.randomUUID().slice(0, 10)}`,
      userId: caller.uid,
      userEmail: caller.email,
      userName: caller.email.split('@')[0] || 'Student',
      plan: current.plan,
      provider: current.provider,
      amountUsd: 0,
      status: 'canceled',
      externalRef: current.externalRef,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
    saveLedger(ledger);
    res.json({ canceled: true, entitlement: current });
  });

  app.post('/api/billing/webhook', (req: Request, res: Response) => {
    const configuredSecret = process.env.REVENUECAT_WEBHOOK_AUTH?.trim();
    if (!configuredSecret) {
      res.status(503).json({ error: 'Webhook verification secret not configured.' });
      return;
    }
    const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!authHeader || !safeTimingEqual(authHeader, configuredSecret)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const event = req.body?.event ?? req.body ?? {};
    const appUserId = typeof event.app_user_id === 'string' ? event.app_user_id : '';
    const eventType = typeof event.type === 'string' ? event.type : '';
    if (!appUserId || !eventType) {
      res.status(400).json({ error: 'Invalid webhook payload.' });
      return;
    }

    const ledger = loadLedger();
    const nowIso = new Date().toISOString();
    const existing = ledger.entitlements[appUserId];

    if (eventType === 'RENEWAL' || eventType === 'INITIAL_PURCHASE') {
      const plan: SubscriptionPlan = String(event.product_id || '').includes('annual') ? 'annual' : 'monthly';
      const amount = Number(event.price_in_purchased_currency ?? getPlanPrice(plan));
      ledger.entitlements[appUserId] = {
        userId: appUserId,
        email: existing?.email ?? '',
        tier: 'pro',
        plan,
        status: 'active',
        provider: 'revenuecat',
        externalRef: String(event.transaction_id || `wh_${Date.now()}`),
        updatedAtIso: nowIso,
      };
      ledger.transactions.unshift({
        id: `tx_wh_${crypto.randomUUID().slice(0, 10)}`,
        userId: appUserId,
        userEmail: existing?.email ?? '',
        userName: existing?.email?.split('@')[0] || 'Subscriber',
        plan,
        provider: 'revenuecat',
        amountUsd: Math.max(0, amount),
        status: 'succeeded',
        externalRef: String(event.transaction_id || `wh_${Date.now()}`),
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    } else if (eventType === 'CANCELLATION' || eventType === 'EXPIRATION') {
      if (existing) {
        existing.status = eventType === 'CANCELLATION' ? 'canceled' : 'expired';
        existing.tier = 'free';
        existing.updatedAtIso = nowIso;
      }
    } else if (eventType === 'REFUND' || eventType === 'BILLING_ISSUE') {
      if (existing) {
        existing.status = 'refunded';
        existing.tier = 'free';
        existing.updatedAtIso = nowIso;
      }
    }
    saveLedger(ledger);
    res.json({ received: true });
  });

  // ---------------------------------------------------------------------------
  // Certificate Registry & QR Lookup
  // ---------------------------------------------------------------------------
  app.post('/api/certificates/register', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    const cert = req.body ?? {};
    if (
      typeof cert.certId !== 'string' ||
      typeof cert.studentName !== 'string' ||
      !validateLanguage(cert.language) ||
      !validateCefr(cert.cefrLevel) ||
      typeof cert.finalScore !== 'number' ||
      cert.finalScore < 70
    ) {
      res.status(400).json({ error: 'Invalid certificate payload.' });
      return;
    }
    const ledger = loadLedger();
    ledger.certificates[cert.certId] = {
      certId: cert.certId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
      userId: caller.uid ?? String(cert.userId || 'local_student').slice(0, 128),
      studentName: cert.studentName.trim().slice(0, 120),
      language: cert.language,
      cefrLevel: cert.cefrLevel,
      finalScore: Math.round(cert.finalScore),
      issuer: 'LinguaMaster Online Academy',
      accredited: false,
      revoked: false,
      issuedAtIso: new Date().toISOString(),
    };
    saveLedger(ledger);
    res.json({ registered: true, certificate: ledger.certificates[cert.certId] });
  });

  app.get('/api/certificates/:certId', (req: Request, res: Response) => {
    const certId = String(req.params.certId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const ledger = loadLedger();
    const cert = ledger.certificates[certId];
    if (!cert) {
      res.status(404).json({ error: 'Certificate record not found.' });
      return;
    }
    res.json({ certificate: cert });
  });

  // ---------------------------------------------------------------------------
  // Dynamic Owner-Published Lessons & Roadmap Catalog
  // ---------------------------------------------------------------------------
  app.get('/api/lessons', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    const ledger = loadLedger();
    const lessons = caller.isAdmin
      ? ledger.catalogLessons
      : ledger.catalogLessons.filter((l) => l.active);
    res.json({ lessons });
  });

  // ---------------------------------------------------------------------------
  // Admin Dashboard & Finance Routes (Strictly Admin-Gated)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/overview', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized administrator credentials required.' });
      return;
    }
    const ledger = loadLedger();
    const entitlements = Object.values(ledger.entitlements);
    const activeProUsersCount = entitlements.filter((e) => e.tier === 'pro' && e.status === 'active').length;
    const totalUsersCount = Math.max(ledger.knownUserIds.length, entitlements.length, 1);

    const analytics = computeRevenueAnalytics({
      transactions: ledger.transactions,
      aiLogs: ledger.aiUsageLogs,
      totalUsersCount,
      activeProUsersCount,
      pricing: ledger.pricing,
    });

    res.json({
      analytics,
      pricing: ledger.pricing,
      providers: getProviderAvailability(),
      evcMerchantNumber: EVC_MERCHANT_NUMBER,
      totalRegisteredUsers: totalUsersCount,
      activeProSubscribers: activeProUsersCount,
      freeUsersCount: Math.max(0, totalUsersCount - activeProUsersCount),
      transactions: ledger.transactions.slice(0, 100),
      evcRequests: ledger.evcRequests.slice(0, 100),
      catalogLessons: ledger.catalogLessons,
      aiUsageLogs: ledger.aiUsageLogs.slice(0, 50),
      entitlements: entitlements.slice(0, 100),
      admins: Object.values(ledger.admins),
      certificates: Object.values(ledger.certificates).slice(0, 50),
    });
  });

  app.post('/api/admin/evc-resolve', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized Owner/Admin credentials required.' });
      return;
    }
    const { requestId, decision, note } = req.body ?? {};
    if (typeof requestId !== 'string' || (decision !== 'approved' && decision !== 'rejected')) {
      res.status(400).json({ error: 'Valid requestId and decision ("approved" or "rejected") required.' });
      return;
    }

    const ledger = loadLedger();
    const reqItem = ledger.evcRequests.find((r) => r.id === requestId);
    if (!reqItem) {
      res.status(404).json({ error: 'EVC Plus payment request not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    reqItem.status = decision;
    reqItem.note = typeof note === 'string' ? note.trim().slice(0, 200) : undefined;
    reqItem.updatedAtIso = nowIso;

    if (decision === 'approved') {
      ledger.entitlements[reqItem.userId] = {
        userId: reqItem.userId,
        email: reqItem.userEmail,
        tier: 'pro',
        plan: reqItem.plan,
        status: 'active',
        provider: 'waafipay_somali',
        externalRef: reqItem.transactionRef,
        updatedAtIso: nowIso,
      };
      ledger.transactions.unshift({
        id: `tx_evc_${crypto.randomUUID().slice(0, 10)}`,
        userId: reqItem.userId,
        userEmail: reqItem.userEmail,
        userName: reqItem.userName || reqItem.userEmail.split('@')[0] || 'Learner',
        plan: reqItem.plan,
        provider: 'waafipay_somali',
        amountUsd: reqItem.amountUsd,
        status: 'succeeded',
        externalRef: `EVC ${reqItem.senderPhone} (${reqItem.transactionRef})`,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }

    saveLedger(ledger);
    res.json({ request: reqItem });
  });

  app.post('/api/admin/lessons', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized Owner/Admin credentials required to publish lessons.' });
      return;
    }
    const body = req.body ?? {};
    if (
      !validateLanguage(body.language) ||
      !validateCefr(body.cefrLevel) ||
      typeof body.title !== 'string' ||
      body.title.trim().length < 2
    ) {
      res.status(400).json({ error: 'Valid language, CEFR level, and lesson title are required.' });
      return;
    }

    const rawId =
      typeof body.lessonId === 'string' && body.lessonId.trim().length > 0
        ? body.lessonId
        : `owner_${body.language}_${body.cefrLevel.toLowerCase()}_${crypto.randomUUID().slice(0, 6)}`;
    const lessonId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

    const record: CatalogLessonRecord = {
      lessonId,
      language: body.language,
      cefrLevel: body.cefrLevel,
      stageOrder: Math.max(1, Math.min(200, Math.round(Number(body.stageOrder ?? 2)))),
      durationMinutes: Math.max(5, Math.min(90, Math.round(Number(body.durationMinutes ?? 15)))),
      proOnly: typeof body.proOnly === 'boolean' ? body.proOnly : body.cefrLevel !== 'A1',
      title: String(body.title).trim().slice(0, 160),
      subtitle: String(body.subtitle ?? '').trim().slice(0, 300),
      grammarTopic: String(body.grammarTopic ?? 'Core Grammar').trim().slice(0, 160),
      grammarSummary: String(body.grammarSummary ?? '').trim().slice(0, 1500),
      somaliExplanation: String(body.somaliExplanation ?? '').trim().slice(0, 1500),
      exampleSentence: typeof body.exampleSentence === 'string' ? body.exampleSentence.trim().slice(0, 400) : '',
      somaliTranslation: typeof body.somaliTranslation === 'string' ? body.somaliTranslation.trim().slice(0, 400) : '',
      vocabularyItems: Array.isArray(body.vocabularyItems) ? body.vocabularyItems.slice(0, 20) : [],
      quizQuestions: Array.isArray(body.quizQuestions) ? body.quizQuestions.slice(0, 10) : [],
      active: body.active !== false,
      updatedAtIso: new Date().toISOString(),
    };

    const ledger = loadLedger();
    const existingIdx = ledger.catalogLessons.findIndex((l) => l.lessonId === lessonId);
    if (existingIdx >= 0) {
      ledger.catalogLessons[existingIdx] = record;
    } else {
      ledger.catalogLessons.push(record);
    }
    saveLedger(ledger);
    res.json({ lesson: record });
  });

  app.delete('/api/admin/lessons/:lessonId', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized Owner/Admin credentials required.' });
      return;
    }
    const lessonId = String(req.params.lessonId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const ledger = loadLedger();
    ledger.catalogLessons = ledger.catalogLessons.filter((l) => l.lessonId !== lessonId);
    saveLedger(ledger);
    res.json({ deleted: true, lessonId });
  });

  app.post('/api/admin/pricing', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized administrator credentials required.' });
      return;
    }
    const { monthlyPriceUsd, annualPriceUsd, lifetimePriceUsd, freeDailyAiLimit, proDailyAiLimit } =
      req.body ?? {};
    const m = Number(monthlyPriceUsd);
    const a = Number(annualPriceUsd);
    const l = Number(lifetimePriceUsd);
    const fl = Math.round(Number(freeDailyAiLimit));
    const pl = Math.round(Number(proDailyAiLimit));

    if (
      !Number.isFinite(m) ||
      m < 1 ||
      m > 999 ||
      !Number.isFinite(a) ||
      a < 1 ||
      a > 4999 ||
      !Number.isFinite(l) ||
      l < 1 ||
      l > 9999 ||
      !Number.isFinite(fl) ||
      fl < 1 ||
      fl > 100 ||
      !Number.isFinite(pl) ||
      pl < 20 ||
      pl > 2000
    ) {
      res.status(400).json({ error: 'Invalid pricing or quota configuration values.' });
      return;
    }

    const ledger = loadLedger();
    ledger.pricing = {
      configId: 'pricing',
      monthlyPriceUsd: Number(m.toFixed(2)),
      annualPriceUsd: Number(a.toFixed(2)),
      lifetimePriceUsd: Number(l.toFixed(2)),
      freeDailyAiLimit: fl,
      proDailyAiLimit: pl,
      updatedBy: caller.email,
      updatedAtIso: new Date().toISOString(),
    };
    saveLedger(ledger);
    res.json({ pricing: ledger.pricing });
  });

  app.post('/api/admin/subscriptions/grant', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized administrator credentials required.' });
      return;
    }
    const { targetUid, targetEmail, plan, tier, status, recordPaymentUsd } = req.body ?? {};
    const uid = String(targetUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (!uid) {
      res.status(400).json({ error: 'Valid targetUid is required.' });
      return;
    }
    const safeTier: SubscriptionTier = tier === 'pro' ? 'pro' : 'free';
    const safePlan: SubscriptionPlan = ['free', 'monthly', 'annual', 'lifetime'].includes(plan)
      ? plan
      : safeTier === 'pro'
      ? 'monthly'
      : 'free';
    const safeStatus = ['active', 'canceled', 'expired', 'refunded'].includes(status)
      ? status
      : 'active';

    const ledger = loadLedger();
    const nowIso = new Date().toISOString();
    ledger.entitlements[uid] = {
      userId: uid,
      email: String(targetEmail || ledger.entitlements[uid]?.email || '').slice(0, 200),
      tier: safeStatus === 'active' ? safeTier : 'free',
      plan: safePlan,
      status: safeStatus,
      provider: 'admin_grant',
      externalRef: `adm_${caller.uid.slice(0, 6)}_${Date.now()}`,
      updatedAtIso: nowIso,
    };

    const paymentAmt = Number(recordPaymentUsd ?? 0);
    if (safeTier === 'pro' && safeStatus === 'active' && paymentAmt > 0) {
      ledger.transactions.unshift({
        id: `tx_adm_${crypto.randomUUID().slice(0, 10)}`,
        userId: uid,
        userEmail: ledger.entitlements[uid].email,
        userName: ledger.entitlements[uid].email.split('@')[0] || 'Student',
        plan: safePlan,
        provider: 'admin_grant',
        amountUsd: Number(paymentAmt.toFixed(2)),
        status: 'succeeded',
        externalRef: ledger.entitlements[uid].externalRef,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
    saveLedger(ledger);
    res.json({ entitlement: ledger.entitlements[uid] });
  });

  app.post('/api/admin/transactions/refund', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized administrator credentials required.' });
      return;
    }
    const { transactionId } = req.body ?? {};
    const ledger = loadLedger();
    const tx = ledger.transactions.find((t) => t.id === transactionId);
    if (!tx) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    tx.status = 'refunded';
    tx.updatedAtIso = new Date().toISOString();
    if (ledger.entitlements[tx.userId]) {
      ledger.entitlements[tx.userId].status = 'refunded';
      ledger.entitlements[tx.userId].tier = 'free';
      ledger.entitlements[tx.userId].updatedAtIso = tx.updatedAtIso;
    }
    saveLedger(ledger);
    res.json({ transaction: tx });
  });

  app.post('/api/admin/certificates/revoke', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isAdmin) {
      res.status(403).json({ error: 'Authorized administrator credentials required.' });
      return;
    }
    const { certId, revoked } = req.body ?? {};
    const ledger = loadLedger();
    const cert = ledger.certificates[String(certId || '')];
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found in server registry.' });
      return;
    }
    cert.revoked = Boolean(revoked);
    saveLedger(ledger);
    res.json({ certificate: cert });
  });

  app.post('/api/admin/roles', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid || !caller.isSuperAdmin) {
      res.status(403).json({ error: 'Super Admin credentials required to manage staff roles.' });
      return;
    }
    const { uid, email, role, active } = req.body ?? {};
    const cleanUid = String(uid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (
      !cleanUid ||
      typeof email !== 'string' ||
      !['super_admin', 'content_editor', 'moderator', 'finance_admin'].includes(role)
    ) {
      res.status(400).json({ error: 'Invalid admin role assignment payload.' });
      return;
    }
    const ledger = loadLedger();
    ledger.admins[cleanUid] = {
      uid: cleanUid,
      email: email.trim().slice(0, 200),
      role,
      active: active !== false,
    };
    saveLedger(ledger);
    res.json({ admin: ledger.admins[cleanUid] });
  });

  // ---------------------------------------------------------------------------
  // AI Tutoring, Speaking Partner, Debate, Reading, Writing, TTS & Transcribe
  // ---------------------------------------------------------------------------
  app.post('/api/ai/conversation', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live AI conversations.',
      });
      return;
    }

    const caller = await resolveCallerContext(req);
    const {
      language,
      scenario,
      cefrLevel,
      explanationLanguage,
      studentName,
      history,
      userMessage,
      voiceMode,
    } = req.body ?? {};

    if (
      !validateLanguage(language) ||
      !validateCefr(cefrLevel) ||
      !validateExplanationLanguage(explanationLanguage) ||
      typeof userMessage !== 'string' ||
      userMessage.trim().length === 0 ||
      userMessage.length > 2000
    ) {
      res.status(400).json({ error: 'Invalid conversation request parameters.' });
      return;
    }

    if (voiceMode === true && caller.tier !== 'pro') {
      res.status(403).json({
        error: 'Advanced AI Voice Pronunciation & Fluency Scoring is a LinguaMaster Pro feature.',
        upgradeRequired: true,
      });
      return;
    }

    const quotaCheck = recordAiUsageAndCheckQuota({
      quotaKey: caller.quotaKey,
      userId: caller.uid ?? caller.quotaKey,
      tier: caller.tier,
      endpoint: '/api/ai/conversation',
      estimatedTokens: Math.min(1800, 450 + userMessage.length),
    });
    if (!quotaCheck.allowed) {
      res.status(429).json({
        error: `Daily AI turn limit reached (${quotaCheck.usedToday}/${quotaCheck.limit}). Upgrade to Pro for expanded fair-use AI tutoring.`,
        upgradeRequired: caller.tier === 'free',
      });
      return;
    }

    const safeScenario = typeof scenario === 'string' ? scenario.slice(0, 80) : 'university';
    const safeName =
      typeof studentName === 'string' && studentName.trim() ? studentName.trim().slice(0, 80) : 'Student';
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .filter(
            (m): m is { role: string; content: string } =>
              typeof m === 'object' && m !== null && typeof m.role === 'string' && typeof m.content === 'string'
          )
          .map((m) => `${m.role === 'user' ? 'Student' : 'Partner'}: ${m.content.slice(0, 500)}`)
          .join('\n')
      : '';

    const targetLangLabel =
      language === 'arabic'
        ? 'Modern Standard Arabic (الفصحى) with helpful vowel marks (tashkeel / الحركات) on key words'
        : 'Natural Everyday & Professional American English';

    const explanationRule =
      explanationLanguage === 'somali'
        ? 'Explain grammar or vocabulary nuances clearly in Somali inside "somaliExplanation".'
        : 'Write a concise grammar/usage explanation in clear English inside "somaliExplanation".';

    const systemInstruction = `You are LinguaMaster's friendly 1-to-1 AI Speaking & Conversation Partner talking with learner ${safeName}.
Target Language: ${targetLangLabel}.
Learner CEFR Level: ${cefrLevel}. Adjust vocabulary and complexity strictly to ${cefrLevel}.
Scenario: ${safeScenario}.
${explanationRule}
Return structured JSON evaluating the learner's message:
- "reply": Natural conversational response + engaging follow-up question in ${language === 'arabic' ? 'Modern Standard Arabic' : 'English'}.
- "grammarCorrection": Corrected learner sentence (or "No mistakes — well phrased!").
- "somaliExplanation": Clear explanation (${explanationLanguage === 'somali' ? 'in Somali' : 'in English'}).
- "naturalExpression": More natural everyday or professional alternative phrasing.
- "vocabRecommendations": 2 to 3 useful target-language vocabulary words/collocations fitting this scenario.
- "pronunciationFeedback": Actionable pronunciation, stress, or articulation tip tailored to Somali speakers learning ${language === 'arabic' ? 'Arabic' : 'American English'}.
- "fluencyScore": Integer 0 to 100 evaluating flow and clarity.
- "conversationScore": Integer 0 to 100 evaluating communicative relevance and grammar accuracy.`;

    try {
      const prompt = safeHistory
        ? `Previous dialogue:\n${safeHistory}\n\nStudent's new message: ${userMessage.trim()}`
        : `Start or continue the ${safeScenario} conversation. Student said: ${userMessage.trim()}`;

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: { type: Type.STRING },
                grammarCorrection: { type: Type.STRING },
                somaliExplanation: { type: Type.STRING },
                naturalExpression: { type: Type.STRING },
                vocabRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                pronunciationFeedback: { type: Type.STRING },
                fluencyScore: { type: Type.INTEGER },
                conversationScore: { type: Type.INTEGER },
              },
              required: [
                'reply',
                'grammarCorrection',
                'somaliExplanation',
                'naturalExpression',
                'vocabRecommendations',
                'pronunciationFeedback',
                'fluencyScore',
                'conversationScore',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        reply: String(parsed.reply ?? ''),
        grammarCorrection: String(parsed.grammarCorrection ?? ''),
        somaliExplanation: String(parsed.somaliExplanation ?? ''),
        naturalExpression: String(parsed.naturalExpression ?? ''),
        vocabRecommendations: Array.isArray(parsed.vocabRecommendations)
          ? parsed.vocabRecommendations.slice(0, 4).map(String)
          : [],
        pronunciationFeedback: String(parsed.pronunciationFeedback ?? ''),
        fluencyScore: Math.max(0, Math.min(100, Math.round(Number(parsed.fluencyScore ?? 78)))),
        conversationScore: Math.max(0, Math.min(100, Math.round(Number(parsed.conversationScore ?? 80)))),
        quota: { usedToday: quotaCheck.usedToday, limit: quotaCheck.limit },
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/tutor-grade', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to grade writing with AI Teacher.',
      });
      return;
    }

    const caller = await resolveCallerContext(req);
    const {
      language,
      cefrLevel,
      explanationLanguage,
      lessonTitle,
      promptText,
      submission,
      taughtWords,
    } = req.body ?? {};

    if (
      !validateLanguage(language) ||
      !validateCefr(cefrLevel) ||
      !validateExplanationLanguage(explanationLanguage) ||
      typeof submission !== 'string' ||
      submission.trim().length < 3 ||
      submission.length > 3000
    ) {
      res.status(400).json({ error: 'Please write at least a full sentence before submitting.' });
      return;
    }

    const quotaCheck = recordAiUsageAndCheckQuota({
      quotaKey: caller.quotaKey,
      userId: caller.uid ?? caller.quotaKey,
      tier: caller.tier,
      endpoint: '/api/ai/tutor-grade',
      estimatedTokens: Math.min(1600, 400 + submission.length),
    });
    if (!quotaCheck.allowed) {
      res.status(429).json({
        error: `Daily AI limit reached (${quotaCheck.usedToday}/${quotaCheck.limit}).`,
        upgradeRequired: caller.tier === 'free',
      });
      return;
    }

    const wordsHint = Array.isArray(taughtWords)
      ? taughtWords.slice(0, 12).map((w) => String(w)).join(', ')
      : '';

    const systemInstruction = `You are LinguaMaster's AI Language Teacher for learners of all backgrounds.
Grade a ${cefrLevel} ${language === 'arabic' ? 'Modern Standard Arabic' : 'English'} learner submission.
Lesson: ${String(lessonTitle ?? '').slice(0, 120)}
Target vocabulary: ${wordsHint}
Provide numeric scoring (0-100), specific corrections, a model version, and clear feedback in ${
      explanationLanguage === 'somali' ? 'Somali + concise English/Arabic examples' : 'English'
    }.`;

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Assignment Prompt: ${String(promptText ?? '').slice(0, 500)}\n\nStudent Submission:\n${submission.trim()}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                score: { type: Type.INTEGER },
                feedback: { type: Type.STRING },
                correctedVersion: { type: Type.STRING },
                somaliNotes: { type: Type.STRING },
                nextFocus: { type: Type.STRING },
              },
              required: ['score', 'feedback', 'correctedVersion', 'somaliNotes', 'nextFocus'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        score: Math.max(0, Math.min(100, Number(parsed.score ?? 75))),
        feedback: String(parsed.feedback ?? ''),
        correctedVersion: String(parsed.correctedVersion ?? ''),
        somaliNotes: String(parsed.somaliNotes ?? ''),
        nextFocus: String(parsed.nextFocus ?? ''),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/tutor-exercise', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate personalized AI Teacher drills.',
      });
      return;
    }

    const caller = await resolveCallerContext(req);
    const { language, cefrLevel, explanationLanguage, weakArea, masteredWords, goal } = req.body ?? {};
    if (!validateLanguage(language) || !validateCefr(cefrLevel) || !validateExplanationLanguage(explanationLanguage)) {
      res.status(400).json({ error: 'Invalid tutor exercise request.' });
      return;
    }

    const quotaCheck = recordAiUsageAndCheckQuota({
      quotaKey: caller.quotaKey,
      userId: caller.uid ?? caller.quotaKey,
      tier: caller.tier,
      endpoint: '/api/ai/tutor-exercise',
      estimatedTokens: 650,
    });
    if (!quotaCheck.allowed) {
      res.status(429).json({
        error: `Daily AI limit reached (${quotaCheck.usedToday}/${quotaCheck.limit}).`,
        upgradeRequired: caller.tier === 'free',
      });
      return;
    }

    const avoidList = Array.isArray(masteredWords)
      ? masteredWords.slice(0, 20).map((w) => String(w)).join(', ')
      : '';

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Create 1 personalized mini-lesson & challenge for a ${cefrLevel} ${language} learner.
Learner goal: ${String(goal ?? 'Everyday & career fluency').slice(0, 100)}
Identified weak area: ${String(weakArea ?? 'Sentence structure').slice(0, 100)}
Avoid repeating already mastered words: ${avoidList}
Explanation language: ${explanationLanguage}.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                conceptExplanation: { type: Type.STRING },
                somaliTip: { type: Type.STRING },
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                answerExplanation: { type: Type.STRING },
              },
              required: [
                'title',
                'conceptExplanation',
                'somaliTip',
                'question',
                'options',
                'correctIndex',
                'answerExplanation',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/debate', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured for Debate Academy.' });
      return;
    }
    const caller = await resolveCallerContext(req);
    const { language, topic, argument, explanationLanguage, cefrLevel } = req.body ?? {};
    if (
      !validateLanguage(language) ||
      !validateExplanationLanguage(explanationLanguage) ||
      !validateCefr(cefrLevel) ||
      typeof argument !== 'string' ||
      argument.trim().length < 8 ||
      argument.length > 2500
    ) {
      res.status(400).json({ error: 'Please present a clear debate argument (at least 8 characters).' });
      return;
    }

    const quotaCheck = recordAiUsageAndCheckQuota({
      quotaKey: caller.quotaKey,
      userId: caller.uid ?? caller.quotaKey,
      tier: caller.tier,
      endpoint: '/api/ai/debate',
      estimatedTokens: 750,
    });
    if (!quotaCheck.allowed) {
      res.status(429).json({
        error: `Daily AI limit reached (${quotaCheck.usedToday}/${quotaCheck.limit}).`,
        upgradeRequired: caller.tier === 'free',
      });
      return;
    }

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Debate Topic: ${String(topic ?? '').slice(0, 200)}\nStudent CEFR: ${cefrLevel}\nStudent Argument:\n${argument.trim()}`,
          config: {
            systemInstruction: `You are LinguaMaster's Academic Debate Judge & Opponent in ${
              language === 'arabic' ? 'Modern Standard Arabic' : 'Academic English'
            }. Provide a respectful scholarly counter-argument, evaluate logic and persuasion (0-100), and explain rhetorical improvements in ${
              explanationLanguage === 'somali' ? 'Somali' : 'English'
            }.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                counterArgument: { type: Type.STRING },
                persuasionScore: { type: Type.INTEGER },
                strongestPoint: { type: Type.STRING },
                somaliRhetoricTip: { type: Type.STRING },
              },
              required: ['counterArgument', 'persuasionScore', 'strongestPoint', 'somaliRhetoricTip'],
            },
          },
        })
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        counterArgument: String(parsed.counterArgument ?? ''),
        persuasionScore: Math.max(0, Math.min(100, Number(parsed.persuasionScore ?? 78))),
        strongestPoint: String(parsed.strongestPoint ?? ''),
        somaliRhetoricTip: String(parsed.somaliRhetoricTip ?? ''),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/reading-coach', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured for AI Reading Coach.' });
      return;
    }
    const caller = await resolveCallerContext(req);
    const { language, passage, summaryAttempt, explanationLanguage } = req.body ?? {};
    if (
      !validateLanguage(language) ||
      !validateExplanationLanguage(explanationLanguage) ||
      typeof passage !== 'string' ||
      typeof summaryAttempt !== 'string' ||
      summaryAttempt.trim().length < 5
    ) {
      res.status(400).json({ error: 'Please write your reading summary before submitting.' });
      return;
    }

    const quotaCheck = recordAiUsageAndCheckQuota({
      quotaKey: caller.quotaKey,
      userId: caller.uid ?? caller.quotaKey,
      tier: caller.tier,
      endpoint: '/api/ai/reading-coach',
      estimatedTokens: 700,
    });
    if (!quotaCheck.allowed) {
      res.status(429).json({ error: 'Daily AI limit reached.', upgradeRequired: caller.tier === 'free' });
      return;
    }

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Passage:\n${passage.slice(0, 2000)}\n\nStudent Summary:\n${summaryAttempt.slice(0, 1200)}`,
          config: {
            systemInstruction: `Evaluate the learner's reading comprehension summary in ${language}. Score 0-100, extract 3 key terms from the passage, and explain missed nuances in ${
              explanationLanguage === 'somali' ? 'Somali' : 'English'
            }.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                comprehensionScore: { type: Type.INTEGER },
                coachFeedback: { type: Type.STRING },
                somaliExplanation: { type: Type.STRING },
                keyTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['comprehensionScore', 'coachFeedback', 'somaliExplanation', 'keyTerms'],
            },
          },
        })
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        comprehensionScore: Math.max(0, Math.min(100, Number(parsed.comprehensionScore ?? 80))),
        coachFeedback: String(parsed.coachFeedback ?? ''),
        somaliExplanation: String(parsed.somaliExplanation ?? ''),
        keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms.slice(0, 4).map(String) : [],
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/tts', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY not configured for cloud TTS.' });
      return;
    }

    const { text, language } = req.body ?? {};
    if (!validateLanguage(language) || typeof text !== 'string' || text.trim().length === 0 || text.length > 1000) {
      res.status(400).json({ error: 'Invalid TTS input.' });
      return;
    }

    const voiceName = language === 'arabic' ? 'Charon' : 'Kore';
    const style =
      language === 'arabic'
        ? 'Clear, articulate Modern Standard Arabic language coach'
        : 'Clear, natural American English language coach';

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: text.trim(),
                  speechMetadata: {
                    style,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No audio returned by TTS model.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY not configured for cloud speech transcription.' });
      return;
    }

    const { audioBase64, mimeType, language } = req.body ?? {};
    if (
      !validateLanguage(language) ||
      typeof audioBase64 !== 'string' ||
      audioBase64.length === 0 ||
      typeof mimeType !== 'string'
    ) {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text:
                language === 'arabic'
                  ? 'Transcribe this spoken Arabic accurately. Return only the transcribed text.'
                  : 'Transcribe this spoken English accurately. Return only the transcribed text.',
            },
          ],
        },
      });

      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Vite dev middleware or production static assets
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const httpServer = http.createServer(app);
  setupLanguageRoomSockets(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LinguaMaster server & WebSockets running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
