import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  EvcPaymentRequest,
  PlatformPricingConfig,
  ProviderAvailability,
  StudentProfile,
  SubscriptionPlan,
} from '../types/lingua';
import {
  cancelSubscriptionOnServer,
  EVC_MERCHANT_PHONE,
  fetchMyEvcRequests,
  restorePurchasesOnServer,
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
  'English A1 & Arabic A1 structured starter lessons',
  'Daily Word of the Day & vocabulary flashcards',
  'Clear Somali & English grammar explanations',
  'Daily AI text conversation practice (fair-use turns)',
  'Reading & listening foundation checks for everyone',
];

const PRO_BENEFITS = [
  'Unlimited AI text conversations (up to fair-use safety cap)',
  'Live AI Voice Pronunciation & Fluency Scoring',
  'All Owner-published English & Arabic Roadmap stages (A1–C2)',
  'Downloadable offline study packs & Pro Live Speaking Rooms',
  'Weekly & mastery certification exams with QR verification',
  'Priority AI tutoring tailored to your daily, career, or study goals',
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
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('monthly');
  const [senderPhone, setSenderPhone] = useState('');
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
  const ussdCode = `*712*${EVC_MERCHANT_PHONE}*${Math.round(selectedPrice)}#`;
  const annualSavingsPct = Math.max(
    0,
    Math.round((1 - annualUsd / Math.max(1, monthlyUsd * 12)) * 100)
  );

  useEffect(() => {
    if (!isAuthenticated) {
      setMyRequests([]);
      return;
    }
    fetchMyEvcRequests()
      .then((list) => setMyRequests(list))
      .catch(() => {});
  }, [isAuthenticated]);

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(EVC_MERCHANT_PHONE);
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 1800);
    } catch {
      setCopiedNumber(false);
    }
  };

  const handleSubmitEvcVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setStatusMessage({
        type: 'err',
        text: 'Please sign in first (Google or Email/Password) so Pro links to your account.',
      });
      return;
    }
    if (senderPhone.replace(/[^0-9]/g, '').length < 7) {
      setStatusMessage({
        type: 'err',
        text: 'Enter the EVC Plus phone number you used to send the payment (e.g. 61xxxxxxx).',
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await submitEvcPaymentRequest({
        plan: selectedPlan,
        senderPhone,
        transactionRef,
        userName: profile.fullName,
      });
      setMyRequests((prev) => [res.request, ...prev]);
      setSenderPhone('');
      setTransactionRef('');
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
        className="rounded-2xl border border-amber-300/60 dark:border-amber-500/35 bg-gradient-to-br from-indigo-600 via-violet-600 to-amber-500 p-6 sm:p-8 text-white shadow-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200">
              <Crown className="w-4 h-4" />
              <span>LinguaMaster Pro · Simple Pricing · EVC Plus Only</span>
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-4xl font-extrabold text-white text-balance">
              Unlock Full English &amp; Arabic Mastery for Everyone
            </h2>
            <p className="mt-2 text-sm sm:text-base text-indigo-50/95 leading-relaxed">
              Affordable global access for everyday learners, professionals, travelers, and students: just{' '}
              <span className="font-mono-nums font-extrabold text-amber-200">
                ${monthlyUsd.toFixed(2)}/month
              </span>{' '}
              or{' '}
              <span className="font-mono-nums font-extrabold text-amber-200">
                ${annualUsd.toFixed(2)}/year
              </span>{' '}
              exclusively via <span className="font-extrabold">EVC Plus ({EVC_MERCHANT_PHONE})</span>.
            </p>
          </div>

          <div className="shrink-0 rounded-2xl bg-slate-950/45 backdrop-blur-sm border border-white/25 p-5 min-w-[235px]">
            <div className="text-xs uppercase tracking-wider text-amber-200 font-bold">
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
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Pro Status</span>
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
                  className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl bg-rose-500/80 hover:bg-rose-500 text-xs font-bold text-white"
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
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Crown className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Owner Account Verified — Free Unlimited Pro Active
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Signed in as verified Owner. All Pro AI tutoring, Roadmaps, exams, and Owner Studio controls are unlocked free of charge.
              </p>
            </div>
          </div>
          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold shadow-sm"
            >
              Open Owner Studio &amp; EVC Queue
            </button>
          )}
        </div>
      )}

      {/* Free vs Pro Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Free For Everyone
          </div>
          <h3 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Free Membership · $0 / forever
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Genuine daily English &amp; Arabic education open to every learner.
          </p>
          <ul className="mt-5 space-y-3">
            {FREE_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-indigo-300 dark:border-indigo-500/40 bg-gradient-to-br from-indigo-50/70 via-white to-amber-50/40 dark:from-indigo-950/35 dark:via-slate-900/85 dark:to-amber-950/20 p-6 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Pro Complete Mastery
          </div>
          <h3 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Pro Membership · ${monthlyUsd.toFixed(2)} / mo or ${annualUsd.toFixed(2)} / yr
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Full voice coaching, all A1–C2 Owner Roadmap courses, and official certificates.
          </p>
          <ul className="mt-5 space-y-3">
            {PRO_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                <Crown className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Plan Selection & EVC Plus Only (252611560480) Checkout */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 sm:p-7 space-y-6 shadow-sm">
        <div>
          <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            1. Choose Your Plan
          </h3>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setSelectedPlan('monthly')}
              className={`p-5 rounded-2xl border text-left transition ${
                selectedPlan === 'monthly'
                  ? 'border-indigo-500 bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/60 dark:to-blue-950/35 ring-2 ring-indigo-500/40 shadow-md'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-indigo-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Monthly Pro
                </span>
                <Zap className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="mt-2 font-mono-nums text-3xl font-extrabold text-slate-900 dark:text-white">
                ${monthlyUsd.toFixed(2)}
                <span className="text-sm font-sans font-semibold text-slate-500 dark:text-slate-400">
                  {' '}/ month
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Flexible 30-day full access via EVC Plus ({EVC_MERCHANT_PHONE}).
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPlan('annual')}
              className={`p-5 rounded-2xl border text-left transition ${
                selectedPlan === 'annual'
                  ? 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/35 ring-2 ring-emerald-500/40 shadow-md'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-emerald-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Yearly Pro
                </span>
                <span className="text-xs font-mono-nums font-extrabold text-amber-600 dark:text-amber-400">
                  Save {annualSavingsPct}%
                </span>
              </div>
              <div className="mt-2 font-mono-nums text-3xl font-extrabold text-slate-900 dark:text-white">
                ${annualUsd.toFixed(2)}
                <span className="text-sm font-sans font-semibold text-slate-500 dark:text-slate-400">
                  {' '}/ year
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                12 full months of Pro access for one yearly EVC Plus transfer.
              </p>
            </button>
          </div>
        </div>

        {/* EVC Plus Only Box */}
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-500/35 bg-gradient-to-br from-emerald-50/80 to-teal-50/50 dark:from-emerald-950/35 dark:to-slate-950/80 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  2. Pay Exclusively via EVC Plus
                </div>
                <h4 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  EVC Plus Only · {EVC_MERCHANT_PHONE}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  Send{' '}
                  <span className="font-mono-nums font-extrabold text-slate-900 dark:text-white">
                    ${selectedPrice.toFixed(2)}
                  </span>{' '}
                  to <span className="font-mono-nums font-extrabold">{EVC_MERCHANT_PHONE}</span>, then submit your phone number below for verified activation.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyNumber}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedNumber ? 'Copied 252611560480!' : `Copy ${EVC_MERCHANT_PHONE}`}</span>
            </button>
          </div>

          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                USSD Dial Code (Hormuud EVC Plus)
              </div>
              <div className="mt-1 font-mono-nums text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                {ussdCode}
              </div>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 max-w-sm">
              Your account is NEVER upgraded without real verification — Owner or WaafiPay confirms every transfer first.
            </div>
          </div>

          {!isAuthenticated && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-amber-900 dark:text-amber-200 font-semibold">
                Sign in first so your EVC Plus payment attaches cleanly to your verified account.
              </div>
              <div className="flex flex-wrap gap-2">
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold"
                  >
                    Sign In with Email
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
                >
                  Google Sign In
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitEvcVerification} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Your EVC Plus Sender Phone
              </label>
              <input
                type="tel"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder="e.g., 25261xxxxxxx"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                EVC SMS Ref / Note (Optional)
              </label>
              <input
                type="text"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g., EVC Ref or Name"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full whitespace-nowrap px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-display font-extrabold text-sm shadow-md"
              >
                {submitting ? 'Submitting...' : `Submit $${selectedPrice.toFixed(0)} EVC`}
              </button>
            </div>
          </form>

          {providers.waafipay_somali && (
            <div className="pt-2 border-t border-emerald-200 dark:border-emerald-500/20 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                WaafiPay Live API is active on this server — you can also trigger instant WaafiPay push verification.
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={handleInstantWaafiPay}
                className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold"
              >
                Instant WaafiPay Push
              </button>
            </div>
          )}

          {statusMessage && (
            <div
              className={`rounded-xl border p-3.5 text-sm font-semibold ${
                statusMessage.type === 'ok'
                  ? 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-100/70 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : 'border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300'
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
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {reqItem.plan === 'annual' ? 'Yearly Pro ($50)' : 'Monthly Pro ($5)'}
                    </span>{' '}
                    · From <span className="font-mono-nums">{reqItem.senderPhone}</span> · Ref:{' '}
                    <span className="font-mono-nums">{reqItem.transactionRef}</span>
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
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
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
    </div>
  );
};
