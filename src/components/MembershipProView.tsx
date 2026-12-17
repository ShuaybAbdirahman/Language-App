import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  EvcCheckoutIntentResponse,
  EvcCheckoutRevealResponse,
  EvcPaymentRequest,
  PlatformPricingConfig,
  ProviderAvailability,
  StudentProfile,
  SubscriptionPlan,
} from '../types/lingua';
import {
  cancelSubscriptionOnServer,
  createEvcCheckoutIntent,
  fetchBillingConfig,
  fetchMyEvcRequests,
  restorePurchasesOnServer,
  revealEvcMerchantFinalStep,
  submitEvcPaymentRequest,
  verifyPurchaseOnServer,
} from '../services/billingService';

interface MembershipProViewProps {
  profile: StudentProfile;
  pricing: PlatformPricingConfig;
  providers: ProviderAvailability;
  isAuthenticated: boolean;
  isAdmin?: boolean;
  onSignInGoogle: () => Promise<void>;
  onOpenProfile?: () => void;
  onOpenAdmin?: () => void;
  onEntitlementUpdated: (
    tier: 'free' | 'pro',
    plan: SubscriptionPlan,
    status: 'active' | 'canceled' | 'expired' | 'refunded'
  ) => void;
}

const FREE_BENEFITS = [
  'All Beginner (A1 & A2) English lessons',
  'Grammar guides, core vocabulary & V1 to V3 verb tables',
  'Audio pronunciation playback & quick stage quizzes',
];

const PRO_BENEFITS = [
  'All Intermediate (B1 & B2) English lessons',
  'All Advanced (C1 & C2) English lessons',
  'Full access to every Owner-published Pro course',
  'Verified Pro membership synced across your devices',
];

export const MembershipProView: React.FC<MembershipProViewProps> = ({
  profile,
  pricing,
  providers,
  isAuthenticated,
  isAdmin = false,
  onSignInGoogle,
  onOpenProfile,
  onOpenAdmin,
  onEntitlementUpdated,
}) => {
  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('monthly');
  const [senderPhone, setSenderPhone] = useState('');
  const [maskedMerchant, setMaskedMerchant] = useState('+252 61 ••• •480');
  const [intent, setIntent] = useState<EvcCheckoutIntentResponse | null>(null);
  const [acceptedSecurityCheck, setAcceptedSecurityCheck] = useState(false);
  const [revealData, setRevealData] = useState<EvcCheckoutRevealResponse | null>(null);
  const [transactionRef, setTransactionRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [myRequests, setMyRequests] = useState<EvcPaymentRequest[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isPro =
    isAdmin || (profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active');

  const monthlyUsd = pricing.monthlyPriceUsd ?? 5;
  const annualUsd = pricing.annualPriceUsd ?? 50;
  const selectedPrice = selectedPlan === 'monthly' ? monthlyUsd : annualUsd;
  const annualSavingsPct = Math.max(
    0,
    Math.round((1 - annualUsd / Math.max(1, monthlyUsd * 12)) * 100)
  );

  useEffect(() => {
    fetchBillingConfig()
      .then((cfg) => {
        if (cfg.evcMaskedMerchantNumber) setMaskedMerchant(cfg.evcMaskedMerchantNumber);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setMyRequests([]);
      return;
    }
    fetchMyEvcRequests()
      .then((list) => setMyRequests(list))
      .catch(() => {});
  }, [isAuthenticated]);

  const resetCheckoutFlow = () => {
    setCheckoutStep(1);
    setIntent(null);
    setRevealData(null);
    setAcceptedSecurityCheck(false);
    setTransactionRef('');
    setStatusMessage(null);
  };

  const handlePlanSelect = (plan: 'monthly' | 'annual') => {
    setSelectedPlan(plan);
    if (checkoutStep > 1) {
      setIntent(null);
      setRevealData(null);
      setAcceptedSecurityCheck(false);
      setCheckoutStep(2);
    }
  };

  const handleStep2CreateIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setStatusMessage({
        type: 'err',
        text: 'Please sign in first (Google or Email/Password) so Pro links to your account.',
      });
      return;
    }
    if (senderPhone.replace(/[^0-9]/g, '').length < 9) {
      setStatusMessage({
        type: 'err',
        text: 'Enter a valid Somali EVC Plus sender number (example: 25261xxxxxxx or 61xxxxxxx).',
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const created = await createEvcCheckoutIntent({
        plan: selectedPlan,
        senderPhone,
      });
      setIntent(created);
      setMaskedMerchant(created.maskedMerchantPhone);
      setRevealData(null);
      setAcceptedSecurityCheck(false);
      setCheckoutStep(3);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not initialize secure checkout.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStep3RevealMerchant = async () => {
    if (!intent) return;
    if (!acceptedSecurityCheck) {
      setStatusMessage({
        type: 'err',
        text: 'Confirm the security check box before revealing the final payment number.',
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const revealed = await revealEvcMerchantFinalStep({
        intentId: intent.intentId,
        intentToken: intent.intentToken,
        acceptedSecurityCheck: true,
      });
      setRevealData(revealed);
      setCheckoutStep(4);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not unlock final step.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRevealedNumber = async () => {
    if (!revealData?.merchantNumber) return;
    try {
      await navigator.clipboard.writeText(revealData.merchantNumber);
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 1800);
    } catch {
      setCopiedNumber(false);
    }
  };

  const handleStep4SubmitRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intent || !revealData) return;
    if (transactionRef.trim().length < 5) {
      setStatusMessage({
        type: 'err',
        text: 'Enter the EVC SMS transaction reference code you received after dialing.',
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await submitEvcPaymentRequest({
        intentId: intent.intentId,
        intentToken: intent.intentToken,
        nonce: revealData.nonce,
        transactionRef,
        userName: profile.fullName,
      });
      setMyRequests((prev) => [res.request, ...prev]);
      setSenderPhone('');
      setTransactionRef('');
      setIntent(null);
      setRevealData(null);
      setAcceptedSecurityCheck(false);
      setCheckoutStep(1);
      setStatusMessage({
        type: 'ok',
        text: res.message,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Submission failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleInstantWaafiPay = async () => {
    if (!isAuthenticated) {
      setStatusMessage({
        type: 'err',
        text: 'Please sign in first before initiating an instant WaafiPay checkout.',
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await verifyPurchaseOnServer({
        provider: 'waafipay_somali',
        plan: selectedPlan,
        phoneNumber: senderPhone,
      });
      onEntitlementUpdated(res.entitlement.tier, res.entitlement.plan, res.entitlement.status);
      setStatusMessage({
        type: 'ok',
        text: 'WaafiPay verified! Your LinguaMaster Pro membership is now active.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'WaafiPay verification could not be completed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestore = async () => {
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await restorePurchasesOnServer();
      onEntitlementUpdated(res.entitlement.tier, res.entitlement.plan, res.entitlement.status);
      const latest = await fetchMyEvcRequests().catch(() => []);
      setMyRequests(latest);
      setStatusMessage({
        type: 'ok',
        text: 'Verified Pro entitlement restored from server!',
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'No active Pro subscription found yet.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await cancelSubscriptionOnServer();
      onEntitlementUpdated(res.entitlement.tier, res.entitlement.plan, res.entitlement.status);
      setStatusMessage({
        type: 'ok',
        text: 'Subscription canceled. Free A1 education remains permanently open.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cancellation failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-2xl border-2 border-amber-300/60 bg-gradient-to-br from-blue-700 via-sky-600 to-amber-500 p-6 sm:p-8 text-white shadow-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-200">
              <Crown className="w-4 h-4" />
              <span>LinguaMaster Pro · Hardened 4-Step EVC Plus Security</span>
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-4xl font-extrabold text-white text-balance">
              Unlock Full English Mastery for Everyone
            </h2>
            <p className="mt-2 text-sm sm:text-base font-semibold text-blue-50/95 leading-relaxed">
              Just{' '}
              <span className="font-mono-nums font-extrabold text-amber-200">
                ${monthlyUsd.toFixed(2)}/month
              </span>{' '}
              or{' '}
              <span className="font-mono-nums font-extrabold text-amber-200">
                ${annualUsd.toFixed(2)}/year
              </span>{' '}
              via protected EVC Plus checkout. Payment destination stays hidden until Step 4 verification.
            </p>
          </div>

          <div className="shrink-0 rounded-2xl bg-slate-950/50 backdrop-blur-sm border border-white/25 p-5 min-w-[235px]">
            <div className="text-xs uppercase tracking-wider text-amber-200 font-extrabold">
              Membership Status
            </div>
            <div className="mt-1 flex items-center gap-2">
              {isPro ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                  <span className="font-display font-extrabold text-lg text-white">
                    {isAdmin ? 'Owner Free Pro' : `Pro · ${profile.subscriptionPlan.toUpperCase()}`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-amber-300" />
                  <span className="font-display font-extrabold text-lg text-white">Free Member</span>
                </>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRestore}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Status</span>
              </button>
              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Owner Studio</span>
                </button>
              )}
              {isPro && !isAdmin && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCancel}
                  className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-extrabold text-white"
                >
                  Cancel Plan
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Owner Free Pro Active Callout */}
      {isAdmin && (
        <div className="rounded-2xl border-2 border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Crown className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Owner Account Verified: Free Pro Active
              </h3>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                All Beginner, Intermediate, Advanced courses and Owner Studio controls are unlocked free.
              </p>
            </div>
          </div>
          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
            >
              Open Owner Studio &amp; EVC Queue
            </button>
          )}
        </div>
      )}

      {/* Free vs Pro Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Free For Everyone
          </div>
          <h3 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Free Membership · $0 / forever
          </h3>
          <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-400">
            All Beginner English lessons open free.
          </p>
          <ul className="mt-5 space-y-3">
            {FREE_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border-2 border-amber-400/50 bg-gradient-to-br from-blue-50/70 via-white to-amber-50/50 dark:from-blue-950/35 dark:via-slate-900/85 dark:to-amber-950/20 p-6 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Pro Complete Mastery
          </div>
          <h3 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Pro Membership · ${monthlyUsd.toFixed(2)} / mo or ${annualUsd.toFixed(2)} / yr
          </h3>
          <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">
            Unlock Intermediate &amp; Advanced lessons in one step.
          </p>
          <ul className="mt-5 space-y-3">
            {PRO_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                <Crown className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Hardened 4-Step Hidden-Phone Checkout */}
      <div className="rounded-2xl border-2 border-blue-400/30 bg-white dark:bg-slate-900/85 p-6 sm:p-7 space-y-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-amber-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Protected 4-Step EVC Plus Checkout</span>
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              Upgrade Safely With Hidden-Number Protection
            </h3>
          </div>
          {checkoutStep > 1 && (
            <button
              type="button"
              onClick={resetCheckoutFlow}
              className="whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-extrabold text-slate-600 dark:text-slate-300"
            >
              Restart Steps
            </button>
          )}
        </div>

        {/* 4-Step Progress Indicator */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { num: 1, label: '1. Select Plan' },
            { num: 2, label: '2. Auth & Phone' },
            { num: 3, label: '3. Security Check' },
            { num: 4, label: '4. Final Pay & Ref' },
          ].map((s) => {
            const active = checkoutStep === s.num;
            const passed = checkoutStep > s.num;
            return (
              <div
                key={s.num}
                className={`rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold flex items-center justify-between ${
                  active
                    ? 'border-blue-500 bg-blue-600 text-white'
                    : passed
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500'
                }`}
              >
                <span>{s.label}</span>
                {passed && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              </div>
            );
          })}
        </div>

        {/* STEP 1: Choose Plan */}
        {checkoutStep === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => handlePlanSelect('monthly')}
                className={`p-5 rounded-2xl border-2 text-left transition ${
                  selectedPlan === 'monthly'
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/45 ring-2 ring-blue-500/35 shadow-md'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-blue-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Monthly Pro
                  </span>
                  <Zap className="w-4 h-4 text-blue-500" />
                </div>
                <div className="mt-2 font-mono-nums text-3xl font-extrabold text-slate-900 dark:text-white">
                  ${monthlyUsd.toFixed(2)}
                  <span className="text-sm font-sans font-bold text-slate-500 dark:text-slate-400">
                    {' '}/ month
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  30-day full Pro access via verified EVC Plus ({maskedMerchant}).
                </p>
              </button>

              <button
                type="button"
                onClick={() => handlePlanSelect('annual')}
                className={`p-5 rounded-2xl border-2 text-left transition ${
                  selectedPlan === 'annual'
                    ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/35 ring-2 ring-amber-400/40 shadow-md'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Yearly Pro
                  </span>
                  <span className="text-xs font-mono-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                    Save {annualSavingsPct}%
                  </span>
                </div>
                <div className="mt-2 font-mono-nums text-3xl font-extrabold text-slate-900 dark:text-white">
                  ${annualUsd.toFixed(2)}
                  <span className="text-sm font-sans font-bold text-slate-500 dark:text-slate-400">
                    {' '}/ year
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  12 months of Pro access for one protected EVC Plus transfer.
                </p>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setCheckoutStep(2)}
                className="whitespace-nowrap inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-110 text-white font-display font-extrabold text-sm shadow-md"
              >
                <span>Continue to Step 2 (${selectedPrice.toFixed(2)})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Account & Sender Phone */}
        {checkoutStep === 2 && (
          <form onSubmit={handleStep2CreateIntent} className="space-y-4">
            {!isAuthenticated && (
              <div className="rounded-xl border-2 border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm text-amber-900 dark:text-amber-200 font-bold">
                  Sign in first so this encrypted payment session binds to your account.
                </div>
                <div className="flex flex-wrap gap-2">
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold"
                    >
                      Sign In with Email
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
                  >
                    Google Sign In
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-5 space-y-4">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-blue-600 dark:text-blue-400 uppercase">
                  Selected: {selectedPlan === 'annual' ? 'Yearly Pro' : 'Monthly Pro'} (${selectedPrice.toFixed(2)})
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Merchant: {maskedMerchant} (Hidden until Step 4)
                </span>
              </div>

              <div>
                <label htmlFor="evc-sender-phone" className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                  Your EVC Plus Sender Phone Number
                </label>
                <input
                  id="evc-sender-phone"
                  type="tel"
                  required
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="e.g., 25261xxxxxxx or 61xxxxxxx"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCheckoutStep(1)}
                  className="text-xs font-extrabold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Back to Plans
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="whitespace-nowrap inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-110 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-md"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{submitting ? 'Creating Secure Session...' : 'Lock Rate & Review Security'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* STEP 3: Security Review (Phone Still Masked) */}
        {checkoutStep === 3 && intent && (
          <div className="rounded-2xl border-2 border-amber-400/50 bg-amber-50/60 dark:bg-slate-950/80 p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Step 3: Pre-Payment Security Verification
                </h4>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                  Verify your session details below. The merchant EVC number stays masked until you confirm the final step.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="text-slate-500 font-bold">Checkout Session</div>
                <div className="mt-1 font-mono-nums font-extrabold text-slate-900 dark:text-white truncate">
                  {intent.intentId}
                </div>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="text-slate-500 font-bold">Locked Amount</div>
                <div className="mt-1 font-mono-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                  ${intent.amountUsd.toFixed(2)} USD ({intent.plan})
                </div>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="text-slate-500 font-bold">Protected Merchant</div>
                <div className="mt-1 font-mono-nums font-extrabold text-slate-900 dark:text-white">
                  {intent.maskedMerchantPhone}
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedSecurityCheck}
                onChange={(e) => setAcceptedSecurityCheck(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-blue-600"
              />
              <span>
                I will send exactly ${intent.amountUsd.toFixed(2)} from {intent.senderPhone} and enter the official EVC SMS transaction reference on Step 4.
              </span>
            </label>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCheckoutStep(2)}
                className="text-xs font-extrabold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Edit Phone
              </button>
              <button
                type="button"
                disabled={submitting || !acceptedSecurityCheck}
                onClick={handleStep3RevealMerchant}
                className="whitespace-nowrap inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-extrabold shadow-md"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{submitting ? 'Unlocking...' : 'Reveal Payment Number (Final Step)'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Final Reveal & EVC Transaction Ref */}
        {checkoutStep === 4 && intent && revealData && (
          <form
            onSubmit={handleStep4SubmitRef}
            className="rounded-2xl border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-50 to-teal-50/70 dark:from-emerald-950/35 dark:to-slate-950/85 p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Final Step · Single-Use Secure Nonce Active
                  </div>
                  <h4 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    EVC Plus Merchant: <span className="font-mono-nums">{revealData.merchantNumber}</span>
                  </h4>
                  <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                    Send <span className="font-mono-nums font-extrabold">${revealData.amountUsd.toFixed(2)}</span> via EVC Plus, then enter the SMS reference code below.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyRevealedNumber}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedNumber ? 'Copied Number!' : `Copy ${revealData.merchantNumber}`}</span>
              </button>
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Hormuud EVC Plus Dial Code
                </div>
                <div className="mt-1 font-mono-nums text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                  {revealData.ussdCode}
                </div>
              </div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 max-w-sm">
                Session token expires at{' '}
                <span className="font-mono-nums font-bold">
                  {new Date(revealData.expiresAtMs).toLocaleTimeString()}
                </span>
                . Pro activates only after reference verification.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-8">
                <label htmlFor="evc-tx-ref" className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                  Official EVC SMS Transaction Reference
                </label>
                <input
                  id="evc-tx-ref"
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="Enter EVC SMS Reference (e.g., EVC9942018)"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-sm font-mono-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="md:col-span-4 flex items-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full whitespace-nowrap px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-display font-extrabold text-sm shadow-md"
                >
                  {submitting ? 'Verifying...' : 'Submit Paid Reference'}
                </button>
              </div>
            </div>
          </form>
        )}

        {providers.waafipay_somali && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              WaafiPay Live API is active on this server for instant push verification.
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={handleInstantWaafiPay}
              className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold"
            >
              Instant WaafiPay Push
            </button>
          </div>
        )}

        {statusMessage && (
          <div
            className={`rounded-xl border-2 p-3.5 text-sm font-bold ${
              statusMessage.type === 'ok'
                ? 'border-emerald-400/50 bg-emerald-100/70 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                : 'border-red-400/50 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* User's Submitted EVC Verification Requests */}
        {myRequests.length > 0 && (
          <div className="pt-2 space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Your EVC Verification Requests
            </div>
            {myRequests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {reqItem.plan === 'annual' ? 'Yearly Pro ($50)' : 'Monthly Pro ($5)'}
                  </span>{' '}
                  · From <span className="font-mono-nums font-bold">{reqItem.senderPhone}</span> · Ref:{' '}
                  <span className="font-mono-nums font-bold">{reqItem.transactionRef}</span>
                </div>
                <div className="flex items-center gap-1.5 font-extrabold uppercase">
                  {reqItem.status === 'pending' ? (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Clock className="w-3.5 h-3.5" />
                      Pending Owner Verification
                    </span>
                  ) : reqItem.status === 'approved' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approved · Pro Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                      <Lock className="w-3.5 h-3.5" />
                      Declined {reqItem.note ? `(${reqItem.note})` : ''}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
