import test from 'node:test';
import assert from 'node:assert/strict';
import type { AiUsageLogEntry, LanguageRoom, LessonModule, TransactionRecord } from '../types/lingua';
import {
  canAccessExam,
  canAccessLesson,
  canAccessRoom,
  canUseVoiceEvaluation,
  clampXpIncrement,
  computeRevenueAnalytics,
  DEFAULT_PRICING_CONFIG,
  getRemainingDailyAiTurns,
} from './subscriptionEngine';

test('Default pricing is $5.00 monthly and $50.00 yearly', () => {
  assert.equal(DEFAULT_PRICING_CONFIG.monthlyPriceUsd, 5);
  assert.equal(DEFAULT_PRICING_CONFIG.annualPriceUsd, 50);
});

test('Free vs Pro access gating allows A1 free and reserves A2-C2 & Pro rooms/voice for Pro', () => {
  const a1Lesson = { cefrLevel: 'A1' } as Pick<LessonModule, 'cefrLevel'>;
  const b2Lesson = { cefrLevel: 'B2' } as Pick<LessonModule, 'cefrLevel'>;
  const customFreeB1 = { cefrLevel: 'B1', proOnly: false } as Pick<LessonModule, 'cefrLevel' | 'proOnly'>;

  assert.equal(canAccessLesson(a1Lesson, 'free'), true);
  assert.equal(canAccessLesson(b2Lesson, 'free'), false);
  assert.equal(canAccessLesson(customFreeB1, 'free'), true);
  assert.equal(canAccessLesson(b2Lesson, 'pro'), true);

  const openRoom = { proOnly: false } as Pick<LanguageRoom, 'proOnly'>;
  const proRoom = { proOnly: true } as Pick<LanguageRoom, 'proOnly'>;

  assert.equal(canAccessRoom(openRoom, 'free'), true);
  assert.equal(canAccessRoom(proRoom, 'free'), false);
  assert.equal(canAccessRoom(proRoom, 'pro'), true);

  assert.equal(canAccessExam({ proOnly: true, cefrLevel: 'B1' }, 'free'), false);
  assert.equal(canAccessExam({ proOnly: false, cefrLevel: 'A1' }, 'free'), true);
  assert.equal(canAccessExam({ proOnly: true, cefrLevel: 'C2' }, 'pro'), true);

  assert.equal(canUseVoiceEvaluation('free'), false);
  assert.equal(canUseVoiceEvaluation('pro'), true);
});

test('Daily AI quota enforces configurable limits per tier', () => {
  assert.equal(getRemainingDailyAiTurns(4, 'free', DEFAULT_PRICING_CONFIG), 6);
  assert.equal(getRemainingDailyAiTurns(15, 'free', DEFAULT_PRICING_CONFIG), 0);
  assert.equal(getRemainingDailyAiTurns(25, 'pro', DEFAULT_PRICING_CONFIG), 225);
});

test('computeRevenueAnalytics strictly excludes failed and refunded transactions from revenue and subtracts AI costs', () => {
  const transactions: TransactionRecord[] = [
    {
      id: 'tx1',
      userId: 'u1',
      userEmail: 'u1@learner.so',
      userName: 'Learner One',
      plan: 'monthly',
      provider: 'waafipay_somali',
      amountUsd: 5,
      status: 'succeeded',
      externalRef: 'evc_1',
      createdAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'tx2',
      userId: 'u2',
      userEmail: 'u2@learner.so',
      userName: 'Learner Two',
      plan: 'annual',
      provider: 'waafipay_somali',
      amountUsd: 50,
      status: 'succeeded',
      externalRef: 'evc_2',
      createdAtIso: '2026-01-02T00:00:00.000Z',
      updatedAtIso: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 'tx_fail',
      userId: 'u3',
      userEmail: 'u3@learner.so',
      userName: 'Learner Three',
      plan: 'monthly',
      provider: 'waafipay_somali',
      amountUsd: 5,
      status: 'failed',
      externalRef: 'evc_fail',
      createdAtIso: '2026-01-03T00:00:00.000Z',
      updatedAtIso: '2026-01-03T00:00:00.000Z',
    },
    {
      id: 'tx_ref',
      userId: 'u4',
      userEmail: 'u4@learner.so',
      userName: 'Learner Four',
      plan: 'annual',
      provider: 'waafipay_somali',
      amountUsd: 50,
      status: 'refunded',
      externalRef: 'evc_ref',
      createdAtIso: '2026-01-04T00:00:00.000Z',
      updatedAtIso: '2026-01-04T00:00:00.000Z',
    },
  ];

  const aiLogs: AiUsageLogEntry[] = [
    {
      id: 'ai_1',
      userId: 'u1',
      endpoint: '/api/ai/conversation',
      tier: 'pro',
      estimatedTokens: 1200,
      estimatedCostUsd: 1.5,
      createdAtIso: '2026-01-04T00:00:00.000Z',
    },
  ];

  const summary = computeRevenueAnalytics({
    transactions,
    aiLogs,
    totalUsersCount: 10,
    activeProUsersCount: 2,
  });

  // Only tx1 (5) + tx2 (50) = 55; failed and refunded excluded
  assert.equal(summary.grossSucceededRevenueUsd, 55);
  assert.equal(summary.failedVolumeUsd, 5);
  assert.equal(summary.refundedVolumeUsd, 50);
  // MRR = 5 + (50 / 12) = 9.17
  assert.equal(summary.monthlyRecurringRevenueUsd, 9.17);
  assert.equal(summary.totalAiCostUsd, 1.5);
  assert.equal(summary.estimatedNetProfitUsd, 53.5);
  assert.equal(summary.payingUsersCount, 2);
});

test('clampXpIncrement prevents client XP tampering jumps', () => {
  assert.equal(clampXpIncrement(100, 50000, 250), 350);
  assert.equal(clampXpIncrement(100, -50, 250), 100);
});
