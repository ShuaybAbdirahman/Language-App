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
import {
  buildEvcUssdCode,
  extractCoreReceiptDigits,
  formatLocalEvcNumber,
  isAllowedAudioMimeType,
  isAllowedOrigin,
  isReservedPlatformPhone,
  isSafeCertificateId,
  isValidTransactionRef,
  maskMerchantPhone,
  normalizeSomaliPhone,
  normalizeTransactionRef,
} from './src/utils/checkoutSecurity';
import { computeRevenueAnalytics, getEffectiveTier } from './src/utils/subscriptionEngine';
import { hashClientIp, verifyFirebaseBearerToken } from './server/firebaseAuth';
import {
  appendRoomMessage,
  clearSecurityStrikes,
  EVC_MERCHANT_NUMBER,
  getActiveLockoutRemainingMs,
  getLearnerBeginnerProgress,
  getProviderAvailability,
  getQuotaStatus,
  getRoomHistory,
  getStrikeCount,
  getUserEntitlement,
  hashOwnerPasscode,
  initializeLedgerStore,
  isAuthorizedServerAdmin,
  loadLedger,
  recordAiUsageAndCheckQuota,
  recordSecurityStrike,
  registerKnownUser,
  saveLearnerBeginnerProgress,
  saveLedger,
  verifyOwnerPasscode,
  WHATSAPP_SUPPORT_NUMBER,
} from './server/ledgerStore';
import { deleteCatalogLessonFromSupabase } from './server/supabaseStore';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function loadOrCreateCheckoutSecret(): string {
  const configured = process.env.CHECKOUT_HMAC_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 24) return configured;

  const secretPath = path.resolve(process.cwd(), '.data', '.checkout-hmac-secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const CHECKOUT_HMAC_SECRET = loadOrCreateCheckoutSecret();

const evcActionTimestamps = new Map<string, number[]>();
const billingIpTimestamps = new Map<string, number[]>();
const usedChallengeIds = new Map<string, number>();

function signHumanChallenge(payload: {
  challengeId: string;
  userKey: string;
  expectedAnswer: number;
  issuedAtMs: number;
}): string {
  const body = `chal|${payload.challengeId}|${payload.userKey}|${payload.expectedAnswer}|${payload.issuedAtMs}`;
  return crypto.createHmac('sha256', CHECKOUT_HMAC_SECRET).update(body).digest('hex');
}

function generatePaymentTag(): string {
  const digits = crypto.randomInt(1000, 9999);
  return `LM-${digits}`;
}

function getClientIpHash(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local');
  return hashClientIp(forwarded.split(',')[0].trim());
}

function checkSlidingRateLimit(
  store: Map<string, number[]>,
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const prev = (store.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    store.set(key, prev);
    return true;
  }
  prev.push(now);
  store.set(key, prev);
  return false;
}

function isRateLimitedEvc(userId: string, ipHash: string, maxRequests = 8, windowMs = 600_000): boolean {
  const userLimited = checkSlidingRateLimit(evcActionTimestamps, userId, maxRequests, windowMs);
  const ipLimited = checkSlidingRateLimit(billingIpTimestamps, ipHash, maxRequests * 2, windowMs);
  return userLimited || ipLimited;
}

function signCheckoutIntent(payload: {
  intentId: string;
  userId: string;
  ipHash: string;
  plan: string;
  amountUsd: number;
  senderPhone: string;
  paymentTag: string;
  expiresAtMs: number;
}): string {
  const body = `${payload.intentId}|${payload.userId}|${payload.ipHash}|${payload.plan}|${payload.amountUsd.toFixed(2)}|${payload.senderPhone}|${payload.paymentTag}|${payload.expiresAtMs}`;
  return crypto.createHmac('sha256', CHECKOUT_HMAC_SECRET).update(body).digest('hex');
}

function signCheckoutReveal(payload: {
  intentId: string;
  userId: string;
  ipHash: string;
  nonce: string;
  amountUsd: number;
}): string {
  const body = `reveal|${payload.intentId}|${payload.userId}|${payload.ipHash}|${payload.nonce}|${payload.amountUsd.toFixed(2)}`;
  return crypto.createHmac('sha256', CHECKOUT_HMAC_SECRET).update(body).digest('hex');
}

function isValidLearnerId(val: unknown): val is string {
  return typeof val === 'string' && /^lm_[a-zA-Z0-9_-]{8,48}$/.test(val.trim());
}

function signLearnerSessionToken(learnerId: string, issuedAtMs: number): string {
  const sig = crypto
    .createHmac('sha256', CHECKOUT_HMAC_SECRET)
    .update(`learner|${learnerId}|${issuedAtMs}`)
    .digest('hex');
  return `lm1.${learnerId}.${issuedAtMs}.${sig}`;
}

function verifyLearnerSessionToken(learnerId: string, token: string): boolean {
  if (!isValidLearnerId(learnerId) || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'lm1' || parts[1] !== learnerId) return false;
  const issuedAtMs = Number(parts[2]);
  if (!Number.isFinite(issuedAtMs) || Date.now() - issuedAtMs > 30 * 24 * 3600_000) return false;
  const expected = signLearnerSessionToken(learnerId, issuedAtMs);
  return safeTimingEqual(token, expected);
}

function signOwnerSessionToken(issuedAtMs: number): string {
  const sig = crypto
    .createHmac('sha256', CHECKOUT_HMAC_SECRET)
    .update(`owner|owner_studio|${issuedAtMs}`)
    .digest('hex');
  return `ow1.owner_studio.${issuedAtMs}.${sig}`;
}

function verifyOwnerSessionToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'ow1' || parts[1] !== 'owner_studio') return false;
  const issuedAtMs = Number(parts[2]);
  if (!Number.isFinite(issuedAtMs) || Date.now() - issuedAtMs > 24 * 3600_000) return false;
  const expected = signOwnerSessionToken(issuedAtMs);
  return safeTimingEqual(token, expected);
}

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

function validateLanguage(val: unknown): val is 'english' {
  return val === 'english';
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
    message: 'Speech service encountered a temporary upstream error. Please try again shortly.',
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
  ipHash: string;
}> {
  const ipHash = getClientIpHash(req);

  if (verifyOwnerSessionToken(req.headers.authorization)) {
    return {
      uid: 'owner_studio',
      email: 'owner@linguamaster.local',
      isSuperAdmin: true,
      isAdmin: true,
      tier: 'pro',
      quotaKey: 'owner:studio',
      ipHash,
    };
  }

  const learnerIdHeader = typeof req.headers['x-learner-id'] === 'string' ? req.headers['x-learner-id'].trim() : '';
  const learnerTokenHeader =
    typeof req.headers['x-learner-token'] === 'string' ? req.headers['x-learner-token'].trim() : '';
  if (learnerIdHeader && learnerTokenHeader && verifyLearnerSessionToken(learnerIdHeader, learnerTokenHeader)) {
    registerKnownUser(learnerIdHeader);
    const entitlement = getUserEntitlement(learnerIdHeader);
    const tier = entitlement
      ? getEffectiveTier({
          subscriptionTier: entitlement.tier,
          subscriptionStatus: entitlement.status,
        })
      : 'free';
    return {
      uid: learnerIdHeader,
      email: '',
      isSuperAdmin: false,
      isAdmin: false,
      tier,
      quotaKey: `user:${learnerIdHeader}`,
      ipHash,
    };
  }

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
      ipHash,
    };
  }

  return {
    uid: null,
    email: '',
    isSuperAdmin: false,
    isAdmin: false,
    tier: 'free',
    quotaKey: `anon:${ipHash}`,
    ipHash,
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

interface DuoQueueEntry {
  ws: WebSocket;
  userId: string;
  userName: string;
  userLevel: CefrLevel;
  topic: string;
  queuedAtMs: number;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return `LM-${code}`;
}

function setupLanguageRoomSockets(server: http.Server): void {
  const wss = new WebSocketServer({
    server,
    path: '/ws/rooms',
    maxPayload: 16 * 1024,
    verifyClient: (info, done) => {
      const allowed = isAllowedOrigin(
        info.origin,
        info.req.headers.host,
        process.env.APP_URL
      );
      done(allowed, allowed ? undefined : 403, allowed ? undefined : 'Forbidden Origin');
    },
  });
  const rooms = new Map<string, Set<RoomSocketMeta>>();
  const roomLimits = new Map<string, { maxSeats: number; inviteCode?: string; topic?: string }>();
  const inviteCodeToRoomId = new Map<string, string>();
  const duoQueue: DuoQueueEntry[] = [];

  const removeFromDuoQueue = (ws: WebSocket) => {
    const idx = duoQueue.findIndex((entry) => entry.ws === ws);
    if (idx !== -1) {
      duoQueue.splice(idx, 1);
    }
  };

  const broadcastPresence = (roomId: string) => {
    const members = rooms.get(roomId);
    if (!members) return;
    const limitInfo = roomLimits.get(roomId);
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
      maxSeats: limitInfo?.maxSeats ?? null,
      inviteCode: limitInfo?.inviteCode ?? null,
      topic: limitInfo?.topic ?? null,
    });
    members.forEach((m) => {
      if (m.ws.readyState === WebSocket.OPEN) {
        m.ws.send(payload);
      }
    });
  };

  wss.on('connection', (ws: WebSocket) => {
    let clientMeta: RoomSocketMeta | null = null;
    const socketStableId = `sock_${crypto.randomUUID().slice(0, 12)}`;
    const socketEventTimestamps: number[] = [];

    const detachCurrent = () => {
      removeFromDuoQueue(ws);
      if (!clientMeta) return;
      const prevRoomId = clientMeta.roomId;
      const set = rooms.get(prevRoomId);
      if (set) {
        set.delete(clientMeta);
        if (set.size === 0) {
          rooms.delete(prevRoomId);
          const meta = roomLimits.get(prevRoomId);
          if (meta?.inviteCode) {
            inviteCodeToRoomId.delete(meta.inviteCode);
          }
          roomLimits.delete(prevRoomId);
        } else {
          broadcastPresence(prevRoomId);
        }
      }
      clientMeta = null;
    };

    const joinResolvedRoom = (params: {
      roomId: string;
      userId: string;
      userName: string;
      userLevel: CefrLevel;
      maxSeats?: number;
      inviteCode?: string;
      topic?: string;
    }): boolean => {
      const existingSet = rooms.get(params.roomId);
      const limit = params.maxSeats ?? roomLimits.get(params.roomId)?.maxSeats ?? (params.roomId.startsWith('duo_') ? 2 : 100);
      const distinctUsers = new Set(Array.from(existingSet ?? []).map((m) => m.userId));

      if (existingSet && limit === 2 && !distinctUsers.has(params.userId) && distinctUsers.size >= 2) {
        ws.send(
          JSON.stringify({
            type: 'room:full',
            roomId: params.roomId,
            error: 'This 1-on-1 conversation room already has 2 speakers.',
          })
        );
        return false;
      }

      detachCurrent();

      const meta: RoomSocketMeta = {
        ws,
        roomId: params.roomId,
        userId: params.userId,
        userName: params.userName,
        userLevel: params.userLevel,
        lastSentAtMs: 0,
      };
      clientMeta = meta;

      if (!rooms.has(params.roomId)) {
        rooms.set(params.roomId, new Set());
      }
      if (params.maxSeats || !roomLimits.has(params.roomId)) {
        const currentLimit = roomLimits.get(params.roomId);
        roomLimits.set(params.roomId, {
          maxSeats: params.maxSeats ?? currentLimit?.maxSeats ?? (params.roomId.startsWith('duo_') ? 2 : 100),
          inviteCode: params.inviteCode ?? currentLimit?.inviteCode,
          topic: params.topic ?? currentLimit?.topic,
        });
      }
      rooms.get(params.roomId)!.add(meta);

      ws.send(
        JSON.stringify({
          type: 'room:history',
          roomId: params.roomId,
          messages: getRoomHistory(params.roomId),
        })
      );
      broadcastPresence(params.roomId);
      return true;
    };

    ws.on('message', (raw) => {
      try {
        const now = Date.now();
        while (socketEventTimestamps.length > 0 && now - socketEventTimestamps[0] > 10_000) {
          socketEventTimestamps.shift();
        }
        if (socketEventTimestamps.length >= 25) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Slow down slightly before sending more events.' }));
          return;
        }
        socketEventTimestamps.push(now);

        // Prune stale queue entries older than 10 minutes
        for (let i = duoQueue.length - 1; i >= 0; i--) {
          if (now - duoQueue[i].queuedAtMs > 600_000 || duoQueue[i].ws.readyState !== WebSocket.OPEN) {
            duoQueue.splice(i, 1);
          }
        }

        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          roomId?: string;
          inviteCode?: string;
          topic?: string;
          userId?: string;
          userName?: string;
          userLevel?: CefrLevel;
          text?: string;
          messageId?: string;
          isVoiceTranscript?: boolean;
          isTyping?: boolean;
        };

        const safeUid = socketStableId;
        const safeName =
          String(msg.userName ?? 'Learner')
            .replace(/[\r\n\t<>]/g, ' ')
            .trim()
            .slice(0, 80) || 'Learner';
        const safeLevel: CefrLevel = validateCefr(msg.userLevel) ? msg.userLevel : 'A1';

        if (msg.type === 'duo:find') {
          detachCurrent();
          const partnerIdx = duoQueue.findIndex(
            (q) => q.ws.readyState === WebSocket.OPEN && q.userId !== safeUid
          );

          if (partnerIdx !== -1) {
            const partner = duoQueue.splice(partnerIdx, 1)[0];
            const duoRoomId = `duo_${crypto.randomUUID().slice(0, 10)}`;
            const sharedTopic = String(msg.topic || partner.topic || 'Everyday English Talk').trim().slice(0, 140);

            roomLimits.set(duoRoomId, { maxSeats: 2, topic: sharedTopic });
            rooms.set(duoRoomId, new Set());

            // Connect partner socket if waiting
            const partnerMeta: RoomSocketMeta = {
              ws: partner.ws,
              roomId: duoRoomId,
              userId: partner.userId,
              userName: partner.userName,
              userLevel: partner.userLevel,
              lastSentAtMs: 0,
            };
            rooms.get(duoRoomId)!.add(partnerMeta);

            // Notify partner first, then join current user
            if (partner.ws.readyState === WebSocket.OPEN) {
              partner.ws.send(
                JSON.stringify({
                  type: 'duo:matched',
                  roomId: duoRoomId,
                  partnerName: safeName,
                  partnerLevel: safeLevel,
                  topic: sharedTopic,
                  maxSeats: 2,
                })
              );
            }

            joinResolvedRoom({
              roomId: duoRoomId,
              userId: safeUid,
              userName: safeName,
              userLevel: safeLevel,
              maxSeats: 2,
              topic: sharedTopic,
            });

            ws.send(
              JSON.stringify({
                type: 'duo:matched',
                roomId: duoRoomId,
                partnerName: partner.userName,
                partnerLevel: partner.userLevel,
                topic: sharedTopic,
                maxSeats: 2,
              })
            );
            return;
          }

          duoQueue.push({
            ws,
            userId: safeUid,
            userName: safeName,
            userLevel: safeLevel,
            topic: String(msg.topic || 'Everyday English Talk').trim().slice(0, 140),
            queuedAtMs: Date.now(),
          });
          ws.send(JSON.stringify({ type: 'duo:waiting', queueSize: duoQueue.length }));
          return;
        }

        if (msg.type === 'duo:cancel_find') {
          removeFromDuoQueue(ws);
          ws.send(JSON.stringify({ type: 'duo:cancelled' }));
          return;
        }

        if (msg.type === 'duo:create') {
          const code = generateInviteCode();
          const duoRoomId = `duo_${code.replace(/[^A-Z0-9]/g, '').toLowerCase()}_${crypto.randomUUID().slice(0, 4)}`;
          const topic = String(msg.topic || '1-on-1 Practice With a Friend').trim().slice(0, 140);
          inviteCodeToRoomId.set(code, duoRoomId);

          joinResolvedRoom({
            roomId: duoRoomId,
            userId: safeUid,
            userName: safeName,
            userLevel: safeLevel,
            maxSeats: 2,
            inviteCode: code,
            topic,
          });

          ws.send(
            JSON.stringify({
              type: 'duo:created',
              roomId: duoRoomId,
              inviteCode: code,
              topic,
              maxSeats: 2,
            })
          );
          return;
        }

        if (msg.type === 'duo:join') {
          const rawCode = String(msg.inviteCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
          const normalizedCode = rawCode.startsWith('LM-') ? rawCode : rawCode.length === 4 ? `LM-${rawCode}` : rawCode;
          const targetRoomId = inviteCodeToRoomId.get(normalizedCode);
          if (!targetRoomId) {
            ws.send(
              JSON.stringify({
                type: 'room:error',
                error: 'Invite code not found or room closed. Ask your friend for a fresh code.',
              })
            );
            return;
          }

          const joined = joinResolvedRoom({
            roomId: targetRoomId,
            userId: safeUid,
            userName: safeName,
            userLevel: safeLevel,
            maxSeats: 2,
            inviteCode: normalizedCode,
          });
          if (joined) {
            const info = roomLimits.get(targetRoomId);
            ws.send(
              JSON.stringify({
                type: 'duo:joined',
                roomId: targetRoomId,
                inviteCode: normalizedCode,
                topic: info?.topic ?? '1-on-1 Friend Conversation',
                maxSeats: 2,
              })
            );
          }
          return;
        }

        if (msg.type === 'room:join') {
          const roomId = String(msg.roomId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
          if (!roomId) return;
          joinResolvedRoom({
            roomId,
            userId: safeUid,
            userName: safeName,
            userLevel: safeLevel,
          });
          return;
        }

        if (msg.type === 'room:leave') {
          detachCurrent();
          return;
        }

        if (msg.type === 'room:typing') {
          const targetRoomId = clientMeta?.roomId ?? (typeof msg.roomId === 'string' ? msg.roomId : '');
          if (!targetRoomId) return;
          const members = rooms.get(targetRoomId);
          const outgoing = JSON.stringify({
            type: 'room:typing',
            roomId: targetRoomId,
            userId: clientMeta?.userId ?? safeUid,
            userName: clientMeta?.userName ?? safeName,
            isTyping: Boolean(msg.isTyping),
          });
          members?.forEach((m) => {
            if (m.ws !== ws && m.ws.readyState === WebSocket.OPEN) {
              m.ws.send(outgoing);
            }
          });
          return;
        }

        if (msg.type === 'room:message') {
          // Support both tracked clientMeta and matched duo room members
          let activeMeta = clientMeta;
          if (!activeMeta && typeof msg.roomId === 'string') {
            const set = rooms.get(msg.roomId);
            activeMeta = Array.from(set ?? []).find((m) => m.ws === ws) ?? null;
            if (activeMeta) clientMeta = activeMeta;
          }
          if (!activeMeta) return;

          const now = Date.now();
          if (now - activeMeta.lastSentAtMs < 350) {
            ws.send(JSON.stringify({ type: 'room:error', error: 'Please wait a moment before sending another message.' }));
            return;
          }
          const cleanText = String(msg.text ?? '').trim().slice(0, 1200);
          if (!cleanText) return;
          activeMeta.lastSentAtMs = now;

          const chatMsg: RoomChatMessage = {
            id: String(msg.messageId ?? `rm_${crypto.randomUUID().slice(0, 12)}`)
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 128),
            roomId: activeMeta.roomId,
            senderId: activeMeta.userId,
            senderName: activeMeta.userName,
            senderLevel: activeMeta.userLevel,
            text: cleanText,
            isVoiceTranscript: Boolean(msg.isVoiceTranscript),
            createdAtIso: new Date().toISOString(),
          };

          appendRoomMessage(activeMeta.roomId, chatMsg);
          const members = rooms.get(activeMeta.roomId);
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
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use(['/api/billing', '/api/admin', '/api/certificates', '/api/progress'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');

    // Enforce same-origin checks on state-changing requests carrying a browser Origin header
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      !req.originalUrl.startsWith('/api/billing/webhook')
    ) {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
      if (!isAllowedOrigin(origin, req.get('host'), process.env.APP_URL)) {
        res.status(403).json({ error: 'Cross-site request origin blocked for security.' });
        return;
      }
    }
    next();
  });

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
      evcMaskedMerchantNumber: maskMerchantPhone(EVC_MERCHANT_NUMBER),
      whatsappSupportPhone: WHATSAPP_SUPPORT_NUMBER,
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

  app.get('/api/billing/session', (req: Request, res: Response) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isAllowedOrigin(origin, req.get('host'), process.env.APP_URL)) {
      res.status(403).json({ error: 'Cross-site session request blocked.' });
      return;
    }
    const ipHash = getClientIpHash(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `sess:${ipHash}`, 40, 600_000)) {
      res.status(429).json({ error: 'Too many session requests. Please wait a moment.' });
      return;
    }
    const rawId = typeof req.query.learnerId === 'string' ? req.query.learnerId.trim() : '';
    const learnerId = isValidLearnerId(rawId)
      ? rawId
      : `lm_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    registerKnownUser(learnerId);
    const learnerToken = signLearnerSessionToken(learnerId, Date.now());
    res.json({ learnerId, learnerToken });
  });

  app.get('/api/billing/challenge', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `chal:${caller.ipHash}`, 30, 600_000)) {
      res.status(429).json({ error: 'Too many security check refreshes. Please wait a moment.' });
      return;
    }

    const a = crypto.randomInt(2, 10);
    const b = crypto.randomInt(1, 9);
    const expectedAnswer = a + b;
    const challengeId = `ch_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const issuedAtMs = Date.now();
    const userKey = caller.uid ?? caller.ipHash;
    const sig = signHumanChallenge({
      challengeId,
      userKey,
      expectedAnswer,
      issuedAtMs,
    });

    res.json({
      challengeId,
      question: `Security Check: ${a} + ${b} = ?`,
      issuedAtMs,
      challengeToken: `${expectedAnswer}.${sig}`,
    });
  });

  app.post('/api/billing/evc-intent', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({
        error: 'Checkout security session could not be verified. Please refresh and try again.',
      });
      return;
    }

    const ledger = loadLedger();
    const now = Date.now();
    const activeLockMs = getActiveLockoutRemainingMs(
      ledger,
      [`user:${caller.uid}`, `ip:${caller.ipHash}`],
      now
    );
    if (activeLockMs > 0) {
      const hoursLeft = Math.max(1, Math.ceil(activeLockMs / 3600_000));
      res.status(429).json({
        error: `Checkout is temporarily locked for ${hoursLeft}h due to repeated invalid attempts. Contact WhatsApp Support (+252 610 999 089) if you need assistance.`,
      });
      return;
    }

    if (isRateLimitedEvc(caller.uid, caller.ipHash, 8, 600_000)) {
      res.status(429).json({ error: 'Too many checkout attempts. Please wait a few minutes and try again.' });
      return;
    }

    if (caller.tier === 'pro' && !caller.isAdmin) {
      res.status(409).json({ error: 'Your Pro membership is already active on this account.' });
      return;
    }

    const {
      plan,
      senderPhone,
      challengeId,
      challengeAnswer,
      issuedAtMs,
      challengeToken,
      companyWebsite,
    } = req.body ?? {};

    // Honeypot trap against automated bot fillers
    if (typeof companyWebsite === 'string' && companyWebsite.trim().length > 0) {
      recordSecurityStrike(ledger, [`user:${caller.uid}`, `ip:${caller.ipHash}`]);
      saveLedger(ledger);
      res.status(403).json({ error: 'Automated form activity blocked.' });
      return;
    }

    if (plan !== undefined && plan !== 'monthly') {
      res.status(400).json({ error: 'Only Monthly Pro ($3.00/mo) is available.' });
      return;
    }

    // Verify signed single-use human verification challenge + minimum human timing guard
    if (
      typeof challengeId !== 'string' ||
      typeof challengeToken !== 'string' ||
      typeof issuedAtMs !== 'number' ||
      typeof challengeAnswer !== 'number'
    ) {
      res.status(400).json({ error: 'Complete the quick security verification math check first.' });
      return;
    }
    if (now - issuedAtMs < 1200) {
      res.status(400).json({ error: 'Please wait a moment and submit the security check naturally.' });
      return;
    }
    if (now - issuedAtMs > 15 * 60 * 1000) {
      res.status(410).json({ error: 'Security check expired. Refreshing a new check now.' });
      return;
    }
    if (usedChallengeIds.has(challengeId)) {
      res.status(409).json({ error: 'Security check already used. Please answer the fresh check.' });
      return;
    }
    for (const [cid, ts] of usedChallengeIds.entries()) {
      if (now - ts > 1800_000) usedChallengeIds.delete(cid);
    }

    const [expectedAnsStr = '', chalSig = ''] = challengeToken.split('.');
    const expectedAns = Number(expectedAnsStr);
    const expectedChalSig = signHumanChallenge({
      challengeId,
      userKey: caller.uid,
      expectedAnswer: expectedAns,
      issuedAtMs,
    });
    if (!safeTimingEqual(chalSig, expectedChalSig) || Math.round(challengeAnswer) !== expectedAns) {
      recordSecurityStrike(ledger, [`user:${caller.uid}`], 4, 3600_000);
      saveLedger(ledger);
      res.status(400).json({ error: 'Security answer did not match. Please try the updated question.' });
      return;
    }
    usedChallengeIds.set(challengeId, now);

    const normalizedSender = normalizeSomaliPhone(String(senderPhone || ''));
    if (!normalizedSender) {
      res.status(400).json({
        error: 'Enter a valid 12-digit Somali EVC Plus number (example: 061xxxxxxx or 25261xxxxxxx).',
      });
      return;
    }
    if (isReservedPlatformPhone(normalizedSender, EVC_MERCHANT_NUMBER, WHATSAPP_SUPPORT_NUMBER)) {
      res.status(400).json({
        error: 'Enter your own personal EVC Plus number, not the platform payment or WhatsApp support number.',
      });
      return;
    }

    const phoneLockMs = getActiveLockoutRemainingMs(ledger, [`phone:${normalizedSender}`], now);
    if (phoneLockMs > 0) {
      res.status(429).json({
        error: 'This phone number is temporarily locked due to rejected attempts. Contact WhatsApp Support (+252 610 999 089).',
      });
      return;
    }

    const pendingUserRequests = ledger.evcRequests.filter(
      (r) => r.userId === caller.uid && r.status === 'pending'
    ).length;
    if (pendingUserRequests >= 1) {
      res.status(429).json({
        error: 'You already have 1 EVC Plus payment waiting for Owner verification. Message WhatsApp +252 610 999 089 for fast activation.',
      });
      return;
    }

    const pendingPhoneRequests = ledger.evcRequests.filter(
      (r) => r.senderPhone === normalizedSender && r.status === 'pending'
    ).length;
    if (pendingPhoneRequests >= 1) {
      res.status(429).json({
        error: 'This sender phone already has a payment pending verification.',
      });
      return;
    }

    // Invalidate any older unconsumed intents for this user so only 1 vault session stays active
    for (const [key, item] of Object.entries(ledger.evcIntents)) {
      if (item.userId === caller.uid && !item.consumed) {
        item.consumed = true;
        item.consumedAtIso = new Date().toISOString();
      }
      if (now - item.expiresAtMs > 3600_000) {
        delete ledger.evcIntents[key];
      }
    }

    const amountUsd = getPlanPrice('monthly');
    const intentId = `intent_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const paymentTag = generatePaymentTag();
    const expiresAtMs = now + 10 * 60 * 1000;
    const maskedMerchantPhone = maskMerchantPhone(EVC_MERCHANT_NUMBER);

    ledger.evcIntents[intentId] = {
      intentId,
      userId: caller.uid,
      userEmail: caller.email,
      ipHash: caller.ipHash,
      plan: 'monthly',
      amountUsd,
      senderPhone: normalizedSender,
      paymentTag,
      maskedMerchantPhone,
      revealCount: 0,
      consumed: false,
      expiresAtMs,
      createdAtIso: new Date().toISOString(),
    };

    saveLedger(ledger);

    const intentToken = signCheckoutIntent({
      intentId,
      userId: caller.uid,
      ipHash: caller.ipHash,
      plan: 'monthly',
      amountUsd,
      senderPhone: normalizedSender,
      paymentTag,
      expiresAtMs,
    });

    res.json({
      intentId,
      intentToken,
      paymentTag,
      plan: 'monthly',
      amountUsd,
      senderPhone: normalizedSender,
      maskedMerchantPhone,
      expiresAtMs,
    });
  });

  app.post('/api/billing/evc-reveal', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({ error: 'Checkout security session expired. Please refresh and try again.' });
      return;
    }

    if (isRateLimitedEvc(caller.uid, caller.ipHash, 12, 600_000)) {
      res.status(429).json({ error: 'Too many vault unlock attempts. Please wait a few minutes.' });
      return;
    }

    const { intentId, intentToken, acceptedSecurityCheck } = req.body ?? {};
    if (
      typeof intentId !== 'string' ||
      typeof intentToken !== 'string' ||
      acceptedSecurityCheck !== true
    ) {
      res.status(400).json({ error: 'Security verification required before unlocking the EVC payment number.' });
      return;
    }

    const ledger = loadLedger();
    const intent = ledger.evcIntents[intentId];
    if (!intent || intent.userId !== caller.uid || (intent.ipHash && intent.ipHash !== caller.ipHash)) {
      res.status(403).json({ error: 'Vault session does not match your verified account and network session.' });
      return;
    }
    if (intent.consumed) {
      res.status(409).json({ error: 'This vault session has already been used. Start a fresh checkout.' });
      return;
    }
    if (Date.now() > intent.expiresAtMs) {
      res.status(410).json({ error: 'Vault security session expired. Please restart verification.' });
      return;
    }
    if ((intent.revealCount ?? 0) >= 2) {
      res.status(429).json({ error: 'Unlock limit reached for this session. Restart for a fresh security token.' });
      return;
    }

    const expectedSig = signCheckoutIntent({
      intentId: intent.intentId,
      userId: intent.userId,
      ipHash: intent.ipHash || caller.ipHash,
      plan: intent.plan,
      amountUsd: intent.amountUsd,
      senderPhone: intent.senderPhone,
      paymentTag: intent.paymentTag || '',
      expiresAtMs: intent.expiresAtMs,
    });
    if (!safeTimingEqual(intentToken, expectedSig)) {
      res.status(403).json({ error: 'Invalid vault security signature.' });
      return;
    }

    const nonce = crypto.randomBytes(16).toString('hex');
    const revealSignature = signCheckoutReveal({
      intentId: intent.intentId,
      userId: intent.userId,
      ipHash: intent.ipHash || caller.ipHash,
      nonce,
      amountUsd: intent.amountUsd,
    });

    intent.nonce = nonce;
    intent.revealSignature = revealSignature;
    intent.revealCount = (intent.revealCount ?? 0) + 1;
    intent.revealedAtIso = new Date().toISOString();
    saveLedger(ledger);

    res.json({
      intentId: intent.intentId,
      merchantNumber: EVC_MERCHANT_NUMBER,
      merchantLocalNumber: formatLocalEvcNumber(EVC_MERCHANT_NUMBER),
      ussdCode: buildEvcUssdCode(EVC_MERCHANT_NUMBER, intent.amountUsd),
      paymentTag: intent.paymentTag,
      nonce: `${nonce}.${revealSignature}`,
      amountUsd: intent.amountUsd,
      expiresAtMs: intent.expiresAtMs,
    });
  });

  app.post('/api/billing/evc-submit', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({
        error: 'Checkout security session expired. Please refresh and try again.',
      });
      return;
    }

    if (isRateLimitedEvc(caller.uid, caller.ipHash, 6, 600_000)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait before submitting another receipt.' });
      return;
    }

    const { intentId, intentToken, nonce, transactionRef, userName, confirmedExactAmount } = req.body ?? {};
    if (
      typeof intentId !== 'string' ||
      typeof intentToken !== 'string' ||
      typeof nonce !== 'string' ||
      confirmedExactAmount !== true
    ) {
      res.status(400).json({ error: 'Confirm you sent the exact $3.00 EVC Plus transfer and complete all security steps.' });
      return;
    }

    const ledger = loadLedger();
    const now = Date.now();
    const lockMs = getActiveLockoutRemainingMs(ledger, [`user:${caller.uid}`, `ip:${caller.ipHash}`], now);
    if (lockMs > 0) {
      res.status(429).json({
        error: 'Checkout temporarily locked due to repeated invalid attempts. Contact WhatsApp Support (+252 610 999 089).',
      });
      return;
    }

    const cleanRef = normalizeTransactionRef(String(transactionRef || ''));
    if (!isValidTransactionRef(cleanRef)) {
      recordSecurityStrike(ledger, [`user:${caller.uid}`, `ip:${caller.ipHash}`], 4, 24 * 3600_000);
      saveLedger(ledger);
      res.status(400).json({
        error: 'Invalid EVC SMS receipt code. Enter the real code from Hormuud SMS (no test, fake, or repeated characters).',
      });
      return;
    }

    const pendingUserRequests = ledger.evcRequests.filter(
      (r) => r.userId === caller.uid && r.status === 'pending'
    ).length;
    if (pendingUserRequests >= 1) {
      res.status(429).json({
        error: 'You already have 1 EVC Plus payment waiting for verification. Need fast help? Message WhatsApp +252 610 999 089.',
      });
      return;
    }

    const intent = ledger.evcIntents[intentId];
    if (!intent || intent.userId !== caller.uid || (intent.ipHash && intent.ipHash !== caller.ipHash)) {
      res.status(403).json({ error: 'Verified vault session not found for this account and network session.' });
      return;
    }
    if (intent.consumed) {
      res.status(409).json({ error: 'This payment session was already submitted.' });
      return;
    }
    if (now > intent.expiresAtMs) {
      res.status(410).json({ error: 'Vault session expired. Please restart verification.' });
      return;
    }

    const expectedSig = signCheckoutIntent({
      intentId: intent.intentId,
      userId: intent.userId,
      ipHash: intent.ipHash || caller.ipHash,
      plan: intent.plan,
      amountUsd: intent.amountUsd,
      senderPhone: intent.senderPhone,
      paymentTag: intent.paymentTag || '',
      expiresAtMs: intent.expiresAtMs,
    });
    const [submittedNonce, submittedRevealSig = ''] = nonce.split('.');
    const expectedRevealSig = intent.nonce
      ? signCheckoutReveal({
          intentId: intent.intentId,
          userId: intent.userId,
          ipHash: intent.ipHash || caller.ipHash,
          nonce: intent.nonce,
          amountUsd: intent.amountUsd,
        })
      : '';

    if (
      !safeTimingEqual(intentToken, expectedSig) ||
      !intent.nonce ||
      !intent.revealedAtIso ||
      !submittedNonce ||
      !safeTimingEqual(submittedNonce, intent.nonce) ||
      !expectedRevealSig ||
      !safeTimingEqual(submittedRevealSig, expectedRevealSig)
    ) {
      res.status(403).json({ error: 'Security token mismatch. Please restart verification cleanly.' });
      return;
    }

    // Global deduplication across full ref AND core digit sequence (>= 6 digits)
    const cleanDigits = extractCoreReceiptDigits(cleanRef);
    const duplicateRef =
      ledger.evcRequests.some((r) => {
        if (r.status === 'rejected') return false;
        const normExisting = normalizeTransactionRef(r.transactionRef);
        const existingDigits = extractCoreReceiptDigits(r.transactionRef);
        return (
          normExisting === cleanRef ||
          (cleanDigits.length >= 6 && existingDigits.length >= 6 && cleanDigits === existingDigits)
        );
      }) ||
      ledger.transactions.some((t) => {
        const normalizedExt = normalizeTransactionRef(t.externalRef);
        const extDigits = extractCoreReceiptDigits(t.externalRef);
        return (
          normalizedExt === cleanRef ||
          normalizedExt.includes(`(${cleanRef})`) ||
          (cleanDigits.length >= 6 && extDigits.includes(cleanDigits))
        );
      });

    if (duplicateRef) {
      recordSecurityStrike(ledger, [`user:${caller.uid}`, `phone:${intent.senderPhone}`], 3, 24 * 3600_000);
      saveLedger(ledger);
      res.status(409).json({
        error: 'This EVC transaction reference has already been used. Each official Hormuud SMS receipt works once only.',
      });
      return;
    }

    const priorRejections = ledger.evcRequests.filter(
      (r) => (r.userId === caller.uid || r.senderPhone === intent.senderPhone) && r.status === 'rejected'
    ).length;
    const strikeCount = getStrikeCount(ledger, [`user:${caller.uid}`, `phone:${intent.senderPhone}`], now);

    const nowIso = new Date().toISOString();
    intent.consumed = true;
    intent.consumedAtIso = nowIso;

    const cleanUserName =
      String(userName || caller.email.split('@')[0] || 'Learner')
        .replace(/[\r\n\t<>]/g, ' ')
        .trim()
        .slice(0, 80) || 'Learner';
    const riskLevel: 'trusted' | 'review' | 'flagged' =
      priorRejections >= 1 || strikeCount >= 1
        ? 'flagged'
        : cleanUserName.length >= 3
        ? 'trusted'
        : 'review';

    const requestRecord: EvcPaymentRequest = {
      id: `evc_req_${crypto.randomUUID().slice(0, 12)}`,
      userId: caller.uid,
      userEmail: caller.email,
      userName: cleanUserName,
      plan: 'monthly',
      amountUsd: intent.amountUsd,
      senderPhone: intent.senderPhone,
      transactionRef: cleanRef,
      paymentTag: intent.paymentTag,
      merchantNumber: maskMerchantPhone(EVC_MERCHANT_NUMBER),
      status: 'pending',
      riskLevel,
      priorRejections,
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
      message: `Submitted $${intent.amountUsd.toFixed(2)} EVC Plus verification (Tag: ${intent.paymentTag} · Ref: ${cleanRef}). Owner confirmation activates Pro once verified.`,
    });
  });

  app.get('/api/billing/evc-requests', async (req: Request, res: Response) => {
    const ipHash = getClientIpHash(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `reqlist:${ipHash}`, 40, 60_000)) {
      res.status(429).json({ error: 'Too many requests.' });
      return;
    }
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({ error: 'Session verification required.', requests: [] });
      return;
    }
    const ledger = loadLedger();
    const own = ledger.evcRequests
      .filter((r) => r.userId === caller.uid)
      .slice(0, 25)
      .map((r) => ({
        ...r,
        merchantNumber: maskMerchantPhone(r.merchantNumber || EVC_MERCHANT_NUMBER),
      }));
    res.json({ requests: own });
  });

  app.post('/api/billing/verify-purchase', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({
        error: 'Session verification required before verifying a purchase.',
      });
      return;
    }

    if (isRateLimitedEvc(caller.uid, caller.ipHash, 10, 600_000)) {
      res.status(429).json({ error: 'Too many payment verification attempts. Please wait a few minutes.' });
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
      if (!sessionId || !/^cs_[a-zA-Z0-9_]{12,120}$/.test(sessionId)) {
        res.status(400).json({ error: 'A valid Stripe Checkout Session ID is required.' });
        return;
      }
      if (ledger.transactions.some((t) => t.provider === 'stripe' && t.externalRef === sessionId)) {
        res.status(409).json({ error: 'This Stripe checkout session has already been redeemed.' });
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
          client_reference_id?: string | null;
          error?: { message?: string };
        };
        if (!stripeRes.ok || sessionData.payment_status !== 'paid') {
          res.status(402).json({
            error: sessionData.error?.message || 'Stripe payment is not marked as paid.',
          });
          return;
        }
        if (sessionData.client_reference_id && sessionData.client_reference_id !== caller.uid) {
          res.status(403).json({ error: 'Stripe checkout session belongs to a different account.' });
          return;
        }
        const expectedCents = Math.round(expectedAmount * 100);
        if (typeof sessionData.amount_total !== 'number' || sessionData.amount_total < expectedCents - 1) {
          res.status(402).json({ error: 'Stripe paid amount does not cover the selected plan price.' });
          return;
        }
        const paidUsd = Number((sessionData.amount_total / 100).toFixed(2));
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
      const cleanPhone = normalizeSomaliPhone(String(phoneNumber || ''));
      if (!cleanPhone) {
        res.status(400).json({
          error: 'Please enter a valid 12-digit Somali mobile money number (EVC Plus / Zaad / Sahal).',
        });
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
      res.status(401).json({ error: 'Could not verify your learner session to restore purchases.' });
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
    if (!caller.uid) {
      res.status(401).json({ error: 'Learner session verification required to register a certificate.' });
      return;
    }
    const cert = req.body ?? {};
    if (
      !isSafeCertificateId(cert.certId) ||
      typeof cert.studentName !== 'string' ||
      cert.studentName.trim().length < 2 ||
      !validateLanguage(cert.language) ||
      !validateCefr(cert.cefrLevel) ||
      typeof cert.finalScore !== 'number' ||
      cert.finalScore < 70 ||
      cert.finalScore > 100
    ) {
      res.status(400).json({ error: 'Invalid certificate payload.' });
      return;
    }
    const safeCertId = cert.certId.trim();
    const ledger = loadLedger();
    const existing = ledger.certificates[safeCertId];
    if (existing && existing.userId !== caller.uid && !caller.isAdmin) {
      res.status(403).json({ error: 'Certificate ID belongs to another learner account.' });
      return;
    }
    ledger.certificates[safeCertId] = {
      certId: safeCertId,
      userId: caller.uid,
      studentName: cert.studentName.replace(/[\r\n\t<>]/g, ' ').trim().slice(0, 120),
      language: cert.language,
      cefrLevel: cert.cefrLevel,
      finalScore: Math.round(cert.finalScore),
      issuer: 'LinguaMaster Online Academy',
      accredited: false,
      revoked: existing?.revoked ?? false,
      issuedAtIso: new Date().toISOString(),
    };
    saveLedger(ledger);
    res.json({ registered: true, certificate: ledger.certificates[safeCertId] });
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
  // Beginner 10-Step Progression & Unlock Persistence
  // ---------------------------------------------------------------------------
  app.get('/api/progress/beginner', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({ error: 'Learner session verification required.' });
      return;
    }
    res.json({ progress: getLearnerBeginnerProgress(caller.uid) });
  });

  app.post('/api/progress/beginner', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.uid) {
      res.status(401).json({ error: 'Learner session verification required.' });
      return;
    }
    const { lessonId, quizScore } = req.body ?? {};
    if (
      typeof lessonId !== 'string' ||
      !/^step_([1-9]|10)_[1-9]$/.test(lessonId.trim()) ||
      typeof quizScore !== 'number' ||
      Number.isNaN(quizScore)
    ) {
      res.status(400).json({ error: 'Invalid lesson progress payload.' });
      return;
    }
    const record = saveLearnerBeginnerProgress(caller.uid, lessonId.trim(), quizScore);
    res.json({ ok: true, record });
  });

  // ---------------------------------------------------------------------------
  // Owner Passcode Authentication (No Email/Google Login Required)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
    const envConfigured = Boolean(process.env.OWNER_PASSCODE?.trim());
    const claimed = Boolean(loadLedger().ownerPasscodeHash);
    res.json({
      envConfigured,
      claimed,
      readyForLogin: envConfigured || claimed,
    });
  });

  app.post('/api/admin/auth/claim', (req: Request, res: Response) => {
    const ipHash = getClientIpHash(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `owner_claim:${ipHash}`, 8, 600_000)) {
      res.status(429).json({ error: 'Too many setup attempts. Please wait a moment.' });
      return;
    }
    if (process.env.OWNER_PASSCODE?.trim()) {
      res.status(409).json({ error: 'Owner passcode is already configured via environment secret.' });
      return;
    }
    const ledger = loadLedger();
    if (ledger.ownerPasscodeHash) {
      res.status(409).json({ error: 'Owner passcode has already been claimed on this server.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Choose an Owner passcode between 8 and 128 characters.' });
      return;
    }
    ledger.ownerPasscodeHash = hashOwnerPasscode(passcode);
    saveLedger(ledger);
    res.json({ ownerToken: signOwnerSessionToken(Date.now()) });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const ipHash = getClientIpHash(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `owner_login:${ipHash}`, 10, 600_000)) {
      res.status(429).json({ error: 'Too many passcode attempts. Please wait a few minutes.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Enter your Owner passcode.' });
      return;
    }
    const envPass = process.env.OWNER_PASSCODE?.trim();
    const ledger = loadLedger();
    if (!envPass && !ledger.ownerPasscodeHash) {
      res.status(409).json({
        needsClaim: true,
        error: 'Set your initial Owner passcode first.',
      });
      return;
    }
    const valid = envPass
      ? safeTimingEqual(passcode, envPass)
      : Boolean(ledger.ownerPasscodeHash && verifyOwnerPasscode(passcode, ledger.ownerPasscodeHash));
    if (!valid) {
      res.status(401).json({ error: 'Incorrect Owner passcode.' });
      return;
    }
    res.json({ ownerToken: signOwnerSessionToken(Date.now()) });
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
      whatsappSupportPhone: WHATSAPP_SUPPORT_NUMBER,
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
    if (reqItem.status !== 'pending') {
      res.status(409).json({ error: `This request was already ${reqItem.status}.` });
      return;
    }

    const normalizedRef = normalizeTransactionRef(reqItem.transactionRef);
    if (
      decision === 'approved' &&
      ledger.transactions.some(
        (t) => t.status === 'succeeded' && normalizeTransactionRef(t.externalRef).includes(normalizedRef)
      )
    ) {
      res.status(409).json({ error: 'Duplicate EVC transaction reference already approved in ledger.' });
      return;
    }

    const nowIso = new Date().toISOString();
    reqItem.status = decision;
    reqItem.note = typeof note === 'string' ? note.trim().slice(0, 200) : undefined;
    reqItem.updatedAtIso = nowIso;

    if (decision === 'approved') {
      clearSecurityStrikes(ledger, [`user:${reqItem.userId}`, `phone:${reqItem.senderPhone}`]);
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
    } else {
      // Strike both the account and sender phone on rejected/fake submissions (2 strikes = 24h lock)
      recordSecurityStrike(
        ledger,
        [`user:${reqItem.userId}`, `phone:${reqItem.senderPhone}`],
        2,
        24 * 3600_000
      );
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
      !validateCefr(body.cefrLevel) ||
      typeof body.title !== 'string' ||
      body.title.trim().length < 2
    ) {
      res.status(400).json({ error: 'Valid CEFR level and lesson title are required.' });
      return;
    }

    const rawId =
      typeof body.lessonId === 'string' && body.lessonId.trim().length > 0
        ? body.lessonId
        : `owner_english_${body.cefrLevel.toLowerCase()}_${crypto.randomUUID().slice(0, 6)}`;
    const lessonId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

    const record: CatalogLessonRecord = {
      lessonId,
      language: 'english',
      cefrLevel: body.cefrLevel,
      stageOrder: Math.max(1, Math.min(200, Math.round(Number(body.stageOrder ?? 2)))),
      durationMinutes: Math.max(5, Math.min(90, Math.round(Number(body.durationMinutes ?? 15)))),
      proOnly: typeof body.proOnly === 'boolean' ? body.proOnly : body.cefrLevel !== 'A1',
      title: String(body.title).trim().slice(0, 160),
      subtitle: String(body.subtitle ?? '').trim().slice(0, 300),
      grammarTopic: String(body.grammarTopic ?? 'Core Grammar').trim().slice(0, 160),
      grammarSummary: String(body.grammarSummary ?? '').trim().slice(0, 1500),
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
    void deleteCatalogLessonFromSupabase(lessonId);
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
      scenario,
      cefrLevel,
      studentName,
      history,
      userMessage,
      voiceMode,
    } = req.body ?? {};

    if (
      !validateCefr(cefrLevel) ||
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

    const safeScenario = typeof scenario === 'string' ? scenario.slice(0, 80) : 'everyday';
    const safeName =
      typeof studentName === 'string' && studentName.trim() ? studentName.trim().slice(0, 80) : 'Learner';
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .filter(
            (m): m is { role: string; content: string } =>
              typeof m === 'object' && m !== null && typeof m.role === 'string' && typeof m.content === 'string'
          )
          .map((m) => `${m.role === 'user' ? 'Learner' : 'Partner'}: ${m.content.slice(0, 500)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are LinguaMaster's friendly 1-to-1 English Speaking Partner talking with ${safeName}.
Target Language: Natural Everyday and Professional American English.
Learner CEFR Level: ${cefrLevel}. Adjust vocabulary and complexity strictly to ${cefrLevel}.
Scenario: ${safeScenario}.
Never use em-dashes (—) or filler preambles. Be concise, natural, and direct.
Return structured JSON:
- "reply": Natural conversational reply + engaging follow-up question in English.
- "grammarCorrection": Corrected learner sentence (or "No mistakes, well phrased!").
- "naturalExpression": More natural everyday or professional English alternative phrasing.
- "vocabRecommendations": 2 to 3 useful English vocabulary words or phrases fitting this scenario.
- "pronunciationFeedback": Short pronunciation, word stress, or articulation tip in English.
- "fluencyScore": Integer 0 to 100 evaluating flow and clarity.
- "conversationScore": Integer 0 to 100 evaluating relevance and accuracy.`;

    try {
      const prompt = safeHistory
        ? `Previous dialogue:\n${safeHistory}\n\nLearner's new message: ${userMessage.trim()}`
        : `Start or continue the ${safeScenario} conversation. Learner said: ${userMessage.trim()}`;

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
                naturalExpression: { type: Type.STRING },
                vocabRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                pronunciationFeedback: { type: Type.STRING },
                fluencyScore: { type: Type.INTEGER },
                conversationScore: { type: Type.INTEGER },
              },
              required: [
                'reply',
                'grammarCorrection',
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
        reply: String(parsed.reply ?? '').replace(/—/g, ', '),
        grammarCorrection: String(parsed.grammarCorrection ?? '').replace(/—/g, ', '),
        naturalExpression: String(parsed.naturalExpression ?? '').replace(/—/g, ', '),
        vocabRecommendations: Array.isArray(parsed.vocabRecommendations)
          ? parsed.vocabRecommendations.slice(0, 4).map((w: unknown) => String(w).replace(/—/g, '-'))
          : [],
        pronunciationFeedback: String(parsed.pronunciationFeedback ?? '').replace(/—/g, ', '),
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
      cefrLevel,
      lessonTitle,
      promptText,
      submission,
      taughtWords,
    } = req.body ?? {};

    if (
      !validateCefr(cefrLevel) ||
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

    const systemInstruction = `You are LinguaMaster's AI English Writing Coach.
Grade a ${cefrLevel} English learner submission.
Lesson: ${String(lessonTitle ?? '').slice(0, 120)}
Target vocabulary: ${wordsHint}
Never use em-dashes (—). Keep feedback direct and actionable in English.`;

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Assignment Prompt: ${String(promptText ?? '').slice(0, 500)}\n\nSubmission:\n${submission.trim()}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                score: { type: Type.INTEGER },
                feedback: { type: Type.STRING },
                correctedVersion: { type: Type.STRING },
                nextFocus: { type: Type.STRING },
              },
              required: ['score', 'feedback', 'correctedVersion', 'nextFocus'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        score: Math.max(0, Math.min(100, Number(parsed.score ?? 75))),
        feedback: String(parsed.feedback ?? '').replace(/—/g, ', '),
        correctedVersion: String(parsed.correctedVersion ?? '').replace(/—/g, ', '),
        nextFocus: String(parsed.nextFocus ?? '').replace(/—/g, ', '),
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
    const { cefrLevel, weakArea, masteredWords, goal } = req.body ?? {};
    if (!validateCefr(cefrLevel)) {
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
          contents: `Create 1 concise personalized English drill for a ${cefrLevel} learner. Never use em-dashes (—).
Learner goal: ${String(goal ?? 'Everyday & career fluency').slice(0, 100)}
Identified weak area: ${String(weakArea ?? 'Sentence structure').slice(0, 100)}
Avoid repeating already mastered words: ${avoidList}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                keyPattern: { type: Type.STRING },
                practiceTip: { type: Type.STRING },
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                answerNote: { type: Type.STRING },
              },
              required: [
                'title',
                'keyPattern',
                'practiceTip',
                'question',
                'options',
                'correctIndex',
                'answerNote',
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
    const { topic, argument, cefrLevel } = req.body ?? {};
    if (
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
          contents: `Debate Topic: ${String(topic ?? '').slice(0, 200)}\nLearner CEFR: ${cefrLevel}\nLearner Argument:\n${argument.trim()}`,
          config: {
            systemInstruction:
              'You are LinguaMaster English Discussion Coach. Never use em-dashes (—). Provide a respectful counter-argument, score 0-100, strongest point, and one short rhetorical improvement tip in English.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                counterArgument: { type: Type.STRING },
                persuasionScore: { type: Type.INTEGER },
                strongestPoint: { type: Type.STRING },
                rhetoricTip: { type: Type.STRING },
              },
              required: ['counterArgument', 'persuasionScore', 'strongestPoint', 'rhetoricTip'],
            },
          },
        })
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        counterArgument: String(parsed.counterArgument ?? '').replace(/—/g, ', '),
        persuasionScore: Math.max(0, Math.min(100, Number(parsed.persuasionScore ?? 78))),
        strongestPoint: String(parsed.strongestPoint ?? '').replace(/—/g, ', '),
        rhetoricTip: String(parsed.rhetoricTip ?? '').replace(/—/g, ', '),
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
    const { passage, summaryAttempt } = req.body ?? {};
    if (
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
          contents: `Passage:\n${passage.slice(0, 2000)}\n\nLearner Summary:\n${summaryAttempt.slice(0, 1200)}`,
          config: {
            systemInstruction:
              'Evaluate the English reading summary. Never use em-dashes (—). Score 0-100, give concise feedback in English, and extract 3 key terms.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                comprehensionScore: { type: Type.INTEGER },
                coachFeedback: { type: Type.STRING },
                keyTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['comprehensionScore', 'coachFeedback', 'keyTerms'],
            },
          },
        })
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        comprehensionScore: Math.max(0, Math.min(100, Number(parsed.comprehensionScore ?? 80))),
        coachFeedback: String(parsed.coachFeedback ?? '').replace(/—/g, ', '),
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
      res.status(503).json({ error: 'Speech service is not configured.' });
      return;
    }

    const caller = await resolveCallerContext(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `tts:${caller.quotaKey}`, 45, 600_000)) {
      res.status(429).json({ error: 'Too many audio playback requests. Please wait a moment.' });
      return;
    }

    const { text } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length === 0 || text.length > 1000) {
      res.status(400).json({ error: 'Invalid TTS input.' });
      return;
    }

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
                    style: 'Clear, natural American English instructor',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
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
      res.status(503).json({ error: 'Speech transcription service is not configured.' });
      return;
    }

    const caller = await resolveCallerContext(req);
    if (checkSlidingRateLimit(billingIpTimestamps, `transcribe:${caller.quotaKey}`, 30, 600_000)) {
      res.status(429).json({ error: 'Too many transcription requests. Please wait a moment.' });
      return;
    }

    const { audioBase64, mimeType } = req.body ?? {};
    if (
      typeof audioBase64 !== 'string' ||
      audioBase64.length === 0 ||
      audioBase64.length > 2_500_000 ||
      !isAllowedAudioMimeType(mimeType)
    ) {
      res.status(400).json({ error: 'Invalid or oversized audio payload.' });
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
              text: 'Transcribe this spoken English accurately. Return only the transcribed text.',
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
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        const defaultOrigin = 'https://ais-pre-2mxymef7cudhhn7nwmobmd-93098090196.europe-west2.run.app';
        const configuredOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
        const reqHost = req.get('host');
        const reqOrigin = reqHost ? `${req.protocol}://${reqHost}` : '';
        const targetOrigin =
          configuredOrigin && configuredOrigin !== 'MY_APP_URL'
            ? configuredOrigin
            : reqOrigin || defaultOrigin;
        const html = fs.readFileSync(indexHtml, 'utf8').replaceAll(defaultOrigin, targetOrigin);
        res.type('html').send(html);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  await initializeLedgerStore();

  const httpServer = http.createServer(app);
  setupLanguageRoomSockets(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LinguaMaster server & WebSockets running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
