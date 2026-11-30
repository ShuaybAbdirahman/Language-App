import type {
  AiUsageLogEntry,
  BadgeDefinition,
  LanguageRoom,
  LessonModule,
  LessonProgressRecord,
  PlatformExamDefinition,
  PlatformPricingConfig,
  StudentProfile,
  SubscriptionTier,
  TransactionRecord,
} from '../types/lingua';

export const DEFAULT_PRICING_CONFIG: PlatformPricingConfig = {
  configId: 'pricing',
  monthlyPriceUsd: 5.0,
  annualPriceUsd: 50.0,
  lifetimePriceUsd: 120.0,
  freeDailyAiLimit: 10,
  proDailyAiLimit: 250,
  updatedBy: 'engshuaybabdirahman@gmail.com',
  updatedAtIso: '2026-01-01T00:00:00.000Z',
};

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'first_lesson',
    title: 'First Milestone',
    somaliTitle: 'Casharkii Ugu Horreeyay',
    description: 'Complete your first structured Academy lesson with 70%+.',
    xpReward: 50,
    iconName: 'book',
  },
  {
    id: 'streak_7',
    title: '7-Day Learner',
    somaliTitle: '7 Maalmood oo Joogto ah',
    description: 'Maintain an active study streak for 7 consecutive days.',
    xpReward: 100,
    iconName: 'flame',
  },
  {
    id: 'vocab_50',
    title: 'Lexicon Builder',
    somaliTitle: 'Dhisaha Erayada',
    description: 'Master at least 50 practical English or Arabic vocabulary words.',
    xpReward: 120,
    iconName: 'sparkles',
  },
  {
    id: 'speaker_pro',
    title: 'Confident Speaker',
    somaliTitle: 'Ku Hadal Kalsooni leh',
    description: 'Complete 5 live AI speaking or Language Room turns.',
    xpReward: 80,
    iconName: 'mic',
  },
  {
    id: 'certified_graduate',
    title: 'CEFR Certified',
    somaliTitle: 'Shahaadada CEFR',
    description: 'Pass a CEFR level mastery examination and earn a QR certificate.',
    xpReward: 200,
    iconName: 'award',
  },
  {
    id: 'community_helper',
    title: 'Community Mentor',
    somaliTitle: 'Caawiyaha Bulshada',
    description: 'Contribute positively in the Learning Community forum.',
    xpReward: 60,
    iconName: 'globe',
  },
];

export function getEffectiveTier(profile: Pick<StudentProfile, 'subscriptionTier' | 'subscriptionStatus'> | null): SubscriptionTier {
  if (!profile) return 'free';
  if (profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active') {
    return 'pro';
  }
  return 'free';
}

export function canAccessLesson(
  lesson: Pick<LessonModule, 'cefrLevel'> & { proOnly?: boolean },
  tier: SubscriptionTier
): boolean {
  if (tier === 'pro') return true;
  if (typeof lesson.proOnly === 'boolean') {
    return !lesson.proOnly;
  }
  return lesson.cefrLevel === 'A1';
}

export function canAccessRoom(
  room: Pick<LanguageRoom, 'proOnly'>,
  tier: SubscriptionTier
): boolean {
  if (tier === 'pro') return true;
  return !room.proOnly;
}

export function canAccessExam(
  exam: Pick<PlatformExamDefinition, 'proOnly' | 'cefrLevel'>,
  tier: SubscriptionTier
): boolean {
  if (tier === 'pro') return true;
  return !exam.proOnly || exam.cefrLevel === 'A1';
}

export function canUseVoiceEvaluation(tier: SubscriptionTier): boolean {
  return tier === 'pro';
}

export function getDailyAiLimit(
  tier: SubscriptionTier,
  pricing: Pick<PlatformPricingConfig, 'freeDailyAiLimit' | 'proDailyAiLimit'> = DEFAULT_PRICING_CONFIG
): number {
  return tier === 'pro' ? pricing.proDailyAiLimit : pricing.freeDailyAiLimit;
}

export function getRemainingDailyAiTurns(
  usedToday: number,
  tier: SubscriptionTier,
  pricing: Pick<PlatformPricingConfig, 'freeDailyAiLimit' | 'proDailyAiLimit'> = DEFAULT_PRICING_CONFIG
): number {
  const limit = getDailyAiLimit(tier, pricing);
  return Math.max(0, limit - Math.max(0, Math.floor(usedToday)));
}

export interface RevenueAnalyticsSummary {
  grossSucceededRevenueUsd: number;
  refundedVolumeUsd: number;
  failedVolumeUsd: number;
  monthlyRecurringRevenueUsd: number;
  annualRunRateUsd: number;
  payingTransactionsCount: number;
  payingUsersCount: number;
  cancellationsCount: number;
  totalAiCostUsd: number;
  estimatedNetProfitUsd: number;
  conversionRatePct: number;
  churnRatePct: number;
}

/**
 * Computes commercial SaaS & financial metrics from verified ledger transactions.
 * CRITICAL: Failed and refunded transactions MUST NEVER count toward gross/net revenue.
 */
export function computeRevenueAnalytics(params: {
  transactions: TransactionRecord[];
  aiLogs: AiUsageLogEntry[];
  totalUsersCount: number;
  activeProUsersCount: number;
  pricing?: PlatformPricingConfig;
}): RevenueAnalyticsSummary {
  const pricing = params.pricing ?? DEFAULT_PRICING_CONFIG;

  const succeeded = params.transactions.filter((t) => t.status === 'succeeded');
  const refunded = params.transactions.filter((t) => t.status === 'refunded');
  const failed = params.transactions.filter((t) => t.status === 'failed');
  const canceled = params.transactions.filter((t) => t.status === 'canceled');

  const grossSucceededRevenueUsd = Number(
    succeeded.reduce((sum, t) => sum + Math.max(0, t.amountUsd), 0).toFixed(2)
  );
  const refundedVolumeUsd = Number(
    refunded.reduce((sum, t) => sum + Math.max(0, t.amountUsd), 0).toFixed(2)
  );
  const failedVolumeUsd = Number(
    failed.reduce((sum, t) => sum + Math.max(0, t.amountUsd), 0).toFixed(2)
  );

  // Calculate active MRR contribution only from succeeded non-refunded transactions
  const mrrTotal = succeeded.reduce((sum, t) => {
    if (t.plan === 'monthly') return sum + t.amountUsd;
    if (t.plan === 'annual') return sum + t.amountUsd / 12;
    if (t.plan === 'lifetime') return sum + pricing.monthlyPriceUsd;
    return sum;
  }, 0);

  const monthlyRecurringRevenueUsd = Number(mrrTotal.toFixed(2));
  const annualRunRateUsd = Number((monthlyRecurringRevenueUsd * 12).toFixed(2));

  const uniquePayingUsers = new Set(succeeded.map((t) => t.userId));
  const totalUsers = Math.max(1, params.totalUsersCount, uniquePayingUsers.size, params.activeProUsersCount);
  const conversionRatePct = Number(
    ((Math.max(uniquePayingUsers.size, params.activeProUsersCount) / totalUsers) * 100).toFixed(1)
  );

  const churnDenom = Math.max(1, uniquePayingUsers.size + canceled.length);
  const churnRatePct = Number(((canceled.length / churnDenom) * 100).toFixed(1));

  const totalAiCostUsd = Number(
    params.aiLogs.reduce((sum, log) => sum + Math.max(0, log.estimatedCostUsd), 0).toFixed(4)
  );

  const estimatedNetProfitUsd = Number(
    Math.max(-totalAiCostUsd, grossSucceededRevenueUsd - totalAiCostUsd).toFixed(2)
  );

  return {
    grossSucceededRevenueUsd,
    refundedVolumeUsd,
    failedVolumeUsd,
    monthlyRecurringRevenueUsd,
    annualRunRateUsd,
    payingTransactionsCount: succeeded.length,
    payingUsersCount: uniquePayingUsers.size,
    cancellationsCount: canceled.length,
    totalAiCostUsd,
    estimatedNetProfitUsd,
    conversionRatePct,
    churnRatePct,
  };
}

export function clampXpIncrement(currentXp: number, deltaXp: number, maxStep = 250): number {
  const safeCurrent = Math.max(0, Math.round(currentXp));
  const safeDelta = Math.max(0, Math.min(maxStep, Math.round(deltaXp)));
  return Math.min(5000000, safeCurrent + safeDelta);
}

export function evaluateEarnedBadges(params: {
  profile: StudentProfile;
  lessonProgress: Record<string, LessonProgressRecord>;
  certificatesCount: number;
  communityPostsCount: number;
  conversationTurnsCount: number;
}): string[] {
  const badges = new Set<string>(params.profile.badges ?? []);
  const completedCount = Object.values(params.lessonProgress).filter((l) => l.completed).length;

  if (completedCount >= 1) badges.add('first_lesson');
  if (params.profile.streakDays >= 7) badges.add('streak_7');
  if (params.profile.vocabularyLearnedCount >= 50) badges.add('vocab_50');
  if (params.conversationTurnsCount >= 5) badges.add('speaker_pro');
  if (params.certificatesCount >= 1) badges.add('certified_graduate');
  if (params.communityPostsCount >= 1) badges.add('community_helper');

  return Array.from(badges).slice(0, 40);
}
