import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Fingerprint,
  KeyRound,
  Lock,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type {
  EvcCheckoutIntentResponse,
  EvcCheckoutRevealResponse,
  EvcHumanChallengeResponse,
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
  fetchEvcHumanChallenge,
  fetchMyEvcRequests,
  restorePurchasesOnServer,
  revealEvcMerchantFinalStep,
  submitEvcPaymentRequest,
  verifyPurchaseOnServer,
} from '../services/billingService';
import {
  buildWhatsAppSupportUrl,
  formatCountdownClock,
  formatWhatsAppDisplay,
  getRemainingCheckoutSeconds,
  isReservedPlatformPhone,
  isValidTransactionRef,
  normalizeSomaliPhone,
  normalizeTransactionRef,
  OFFICIAL_EVC_MERCHANT_E164,
  OFFICIAL_WHATSAPP_SUPPORT_E164,
} from '../utils/checkoutSecurity';

interface MembershipProViewProps {
  profile: StudentProfile;
  pricing: PlatformPricingConfig;
  providers: ProviderAvailability;
  isAdmin?: boolean;
  onUpdateLearnerName?: (fullName: string) => void;
  onOpenAdmin?: () => void;
  onEntitlementUpdated: (
    tier: 'free' | 'pro',
    plan: SubscriptionPlan,
    status: 'active' | 'canceled' | 'expired' | 'refunded'
  ) => void;
}

const PRO_UNLOCKS = [
  'All Intermediate (B1 & B2) English lessons & speaking drills',
  'All Advanced (C1 & C2) English mastery lessons & writing feedback',
  '1-on-1 Live Conversation Rooms & real-time partner matching',
  'Official verifiable CEFR progress certificates & all Owner courses',
];

const FREE_FOREVER = [
  'All Beginner (A1 & A2) lessons open free forever',
  'Core vocabulary audio playback & grammar guides',
];

export const MembershipProView: React.FC<MembershipProViewProps> = ({
  profile,
  pricing,
  providers,
  isAdmin = false,
  onUpdateLearnerName,
  onOpenAdmin,
  onEntitlementUpdated,
}) => {
  const [vaultStage, setVaultStage] = useState<1 | 2 | 3>(1);
  const [learnerName, setLearnerName] = useState(() =>
    profile.fullName && profile.fullName !== 'Learner' ? profile.fullName : ''
  );
  const [senderPhone, setSenderPhone] = useState('');
  const [challenge, setChallenge] = useState<EvcHumanChallengeResponse | null>(null);
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [honeypotWebsite, setHoneypotWebsite] = useState('');

  const [maskedMerchant, setMaskedMerchant] = useState('+252 61 ••• •480');
  const [whatsappNumber, setWhatsappNumber] = useState(OFFICIAL_WHATSAPP_SUPPORT_E164);

  const [intent, setIntent] = useState<EvcCheckoutIntentResponse | null>(null);
  const [revealData, setRevealData] = useState<EvcCheckoutRevealResponse | null>(null);
  const [transactionRef, setTransactionRef] = useState('');
  const [confirmedExactAmount, setConfirmedExactAmount] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'phone' | 'ussd' | null>(null);
  const [myRequests, setMyRequests] = useState<EvcPaymentRequest[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isPro =
    isAdmin || (profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active');

  const monthlyUsd = pricing.monthlyPriceUsd ?? 3;
  const activeExpiryMs = revealData?.expiresAtMs ?? intent?.expiresAtMs ?? 0;
  const remainingSeconds =
    activeExpiryMs > 0 ? getRemainingCheckoutSeconds(activeExpiryMs, nowMs) : 0;
  const sessionExpired = Boolean(activeExpiryMs > 0 && remainingSeconds <= 0);
  const hasPendingRequest = myRequests.some((r) => r.status === 'pending');

  const loadFreshChallenge = () => {
    fetchEvcHumanChallenge()
      .then((ch) => {
        setChallenge(ch);
        setChallengeAnswer('');
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchBillingConfig()
      .then((cfg) => {
        if (cfg.evcMaskedMerchantNumber) setMaskedMerchant(cfg.evcMaskedMerchantNumber);
        if (cfg.whatsappSupportPhone) setWhatsappNumber(cfg.whatsappSupportPhone);
      })
      .catch(() => {});
    loadFreshChallenge();
    fetchMyEvcRequests()
      .then((list) => setMyRequests(list))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (vaultStage < 2 || !activeExpiryMs) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [vaultStage, activeExpiryMs]);

  const resetVaultFlow = () => {
    setVaultStage(1);
    setIntent(null);
    setRevealData(null);
    setTransactionRef('');
    setConfirmedExactAmount(false);
    setStatusMessage(null);
    loadFreshChallenge();
  };

  // Stage 1 -> Create verified Vault Intent & immediately unlock Stage 2 EVC payment details
  const handleStage1VerifyAndUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = learnerName.trim();
    if (cleanName.length < 2) {
      setStatusMessage({
        type: 'err',
        text: 'Enter your full name (at least 2 characters) so we can verify your membership.',
      });
      return;
    }
    onUpdateLearnerName?.(cleanName);
    const normalizedPhone = normalizeSomaliPhone(senderPhone);
    if (!normalizedPhone) {
      setStatusMessage({
        type: 'err',
        text: 'Enter a valid 12-digit EVC Plus mobile number (example: 0615551234).',
      });
      return;
    }
    if (isReservedPlatformPhone(normalizedPhone, OFFICIAL_EVC_MERCHANT_E164, whatsappNumber)) {
      setStatusMessage({
        type: 'err',
        text: 'Enter your own personal EVC Plus phone number, not the platform payment or WhatsApp number.',
      });
      return;
    }
    const parsedAnswer = Number(challengeAnswer.trim());
    if (!challenge || !challengeAnswer.trim() || Number.isNaN(parsedAnswer)) {
      setStatusMessage({
        type: 'err',
        text: 'Answer the quick security check question first.',
      });
      return;
    }

    setSubmitting(true);
    setStatusMessage(null);
    try {
      const created = await createEvcCheckoutIntent({
        senderPhone: normalizedPhone,
        challengeId: challenge.challengeId,
        challengeAnswer: parsedAnswer,
        issuedAtMs: challenge.issuedAtMs,
        challengeToken: challenge.challengeToken,
        companyWebsite: honeypotWebsite,
      });
      setIntent(created);
      setMaskedMerchant(created.maskedMerchantPhone);

      const revealed = await revealEvcMerchantFinalStep({
        intentId: created.intentId,
        intentToken: created.intentToken,
        acceptedSecurityCheck: true,
      });
      setRevealData(revealed);
      setNowMs(Date.now());
      setVaultStage(2);
    } catch (err) {
      loadFreshChallenge();
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Security verification could not complete.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (text: string, key: 'phone' | 'ussd') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intent || !revealData) return;
    if (sessionExpired) {
      setStatusMessage({
        type: 'err',
        text: 'This security vault expired. Click Restart Vault to get a fresh session.',
      });
      return;
    }
    if (!confirmedExactAmount) {
      setStatusMessage({
        type: 'err',
        text: `Tick the box confirming you sent exactly $${monthlyUsd.toFixed(2)} via EVC Plus.`,
      });
      return;
    }
    const cleanRef = normalizeTransactionRef(transactionRef);
    if (!isValidTransactionRef(cleanRef)) {
      setStatusMessage({
        type: 'err',
        text: 'Enter the real Hormuud EVC Plus SMS confirmation code (at least 6 characters with 4+ digits, no fake or repeated characters).',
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
        transactionRef: cleanRef,
        confirmedExactAmount: true,
        userName: learnerName.trim() || profile.fullName,
      });
      setMyRequests((prev) => [res.request, ...prev]);
      setSenderPhone('');
      setTransactionRef('');
      setConfirmedExactAmount(false);
      setIntent(null);
      setRevealData(null);
      setVaultStage(1);
      loadFreshChallenge();
      setStatusMessage({
        type: 'ok',
        text: res.message,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Receipt submission failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleInstantWaafiPay = async () => {
    const normalizedPhone = normalizeSomaliPhone(senderPhone);
    if (!normalizedPhone) {
      setStatusMessage({
        type: 'err',
        text: 'Enter your 12-digit EVC Plus mobile number before requesting WaafiPay push.',
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await verifyPurchaseOnServer({
        provider: 'waafipay_somali',
        plan: 'monthly',
        phoneNumber: normalizedPhone,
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
        text: 'Verified Pro status refreshed from server!',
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
        text: 'Subscription canceled. Free Beginner lessons remain permanently open.',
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

  const whatsappDisplay = formatWhatsAppDisplay(whatsappNumber);
  const whatsappGeneralUrl = buildWhatsAppSupportUrl(
    `Hello LinguaMaster Support, I need assistance with LinguaMaster Pro ($${monthlyUsd.toFixed(2)}/mo).`,
    whatsappNumber
  );
  const whatsappPaymentHelpUrl = buildWhatsAppSupportUrl(
    `Hello LinguaMaster Support, I want quick verification help for my $${monthlyUsd.toFixed(2)} EVC Plus payment (${intent?.paymentTag ? `Tag: ${intent.paymentTag}` : profile.fullName}).`,
    whatsappNumber
  );

  return (
    <div className="space-y-6">
      {/* Vibrant Single-Price Pro Hero Banner */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl border border-amber-300/35 bg-gradient-to-br from-[#0B1736] via-[#1D4ED8] to-[#0D9488] p-6 sm:p-9 text-white shadow-lg"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 w-80 h-80 rounded-full bg-amber-300/20 blur-3xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Crown className="w-4 h-4" />
              <span>LinguaMaster Pro · One Simple Monthly Pass</span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-4xl font-extrabold text-white text-balance leading-[1.12]">
              Full English Mastery for Just{' '}
              <span className="font-mono-nums text-amber-300">${monthlyUsd.toFixed(2)}</span>
              /month
            </h1>
            <p className="mt-2.5 text-sm sm:text-base font-medium text-blue-50/95 leading-relaxed">
              Unlock Intermediate &amp; Advanced courses immediately with EVC Plus Vault protection and 24/7 WhatsApp support.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-bold text-blue-100">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                Anti-Spam Protected Checkout
              </span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-300" />
                Number Hidden Until Verified
              </span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-emerald-300" />
                WhatsApp Help: {whatsappDisplay}
              </span>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl bg-[#070E23]/75 backdrop-blur-md border border-white/15 p-5 min-w-[250px]">
            <div className="text-xs uppercase tracking-wider text-amber-300 font-extrabold">
              Your Membership
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              {isPro ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                  <span className="font-display font-extrabold text-lg text-white">
                    {isAdmin ? 'Owner Free Pro' : 'Pro Active · $3.00/mo'}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-amber-300" />
                  <span className="font-display font-extrabold text-lg text-white">Free Beginner</span>
                </>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRestore}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Status</span>
              </button>
              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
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
                  className="whitespace-nowrap shrink-0 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white"
                >
                  Cancel Plan
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Owner Free Pro Active Notice */}
      {isAdmin && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-50/90 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Crown className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Owner Account Verified: Free Pro Active
              </h2>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                Verify incoming EVC Plus receipts and monitor spam protection directly in Owner Studio.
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

      {/* Main 2-Column Conversion & Security Vault Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Attractive Single Plan + Official WhatsApp Support Card */}
        <div className="lg:col-span-5 space-y-5">
          {/* Single Plan Offer Card ($3.00/mo) */}
          <div className="rounded-3xl border border-amber-400/45 bg-gradient-to-br from-blue-50/80 via-white to-amber-50/70 dark:from-[#122042] dark:via-[#0F172A] dark:to-[#1C1710] p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Single Simple Plan
                </div>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  LinguaMaster Pro
                </h2>
              </div>
              <div className="text-right">
                <div className="font-mono-nums text-3xl font-extrabold text-[#1D4ED8] dark:text-amber-300">
                  ${monthlyUsd.toFixed(2)}
                </div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  per month (30 days)
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200/80 dark:border-slate-800/90 pt-4 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Everything You Unlock Immediately
              </div>
              <ul className="space-y-2.5">
                {PRO_UNLOCKS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                    <Crown className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-200/80 dark:border-slate-800/90 pt-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Always Free on LinguaMaster
              </div>
              <ul className="space-y-2">
                {FREE_FOREVER.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Dedicated WhatsApp Customer Service Desk (+252 610 999 089) */}
          <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 dark:from-[#0C241E] dark:via-[#0F172A] dark:to-[#0C1D24] p-6 shadow-sm space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Official WhatsApp Support Desk
                </div>
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                  Need Help With Anything?
                </h3>
                <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  Message our WhatsApp desk for payment confirmation, Pro activation support, or lesson questions anytime.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-500/25 bg-white dark:bg-[#0B1222] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  WhatsApp Support Number
                </div>
                <div className="font-mono-nums text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {whatsappDisplay}
                </div>
              </div>
              <a
                href={whatsappGeneralUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>

        {/* Right Column: Hardened 3-Stage EVC Vault Checkout */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0F172A] p-6 sm:p-7 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-amber-400">
                <Fingerprint className="w-4 h-4" />
                <span>Smart EVC Security Vault</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                Easy 3-Step Pro Activation (${monthlyUsd.toFixed(2)})
              </h2>
            </div>

            {vaultStage > 1 && (
              <button
                type="button"
                onClick={resetVaultFlow}
                className="whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Restart Vault
              </button>
            )}
          </div>

          {/* Real-Time Security Status Bar */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-slate-50/90 dark:bg-[#0B1222] px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            {[
              { label: 'Verified Learner Session', ok: true },
              { label: 'Anti-Bot & Spam Lock', ok: Boolean(challenge) },
              { label: 'Hidden Destination', ok: true },
              { label: 'Single-Use Nonce', ok: Boolean(revealData) },
            ].map((shield) => (
              <div key={shield.label} className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className={`w-3.5 h-3.5 shrink-0 ${
                    shield.ok ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span>{shield.label}</span>
              </div>
            ))}
          </div>

          {/* Clean 3-Stage Stepper */}
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { num: 1, label: '1. Verify Identity' },
              { num: 2, label: '2. Send $3.00 EVC' },
              { num: 3, label: '3. Confirm Receipt' },
            ].map((s) => {
              const active = vaultStage === s.num;
              const passed = vaultStage > s.num;
              return (
                <div
                  key={s.num}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-extrabold flex items-center justify-between gap-1 ${
                    active
                      ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm'
                      : passed
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200/80 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#0B1222] text-slate-500'
                  }`}
                >
                  <span className="truncate">{s.label}</span>
                  {passed && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                </div>
              );
            })}
          </div>

          {/* STAGE 1: Learner Name + Sender Phone + Human Security Check */}
          {vaultStage === 1 && (
            <form onSubmit={handleStage1VerifyAndUnlock} className="space-y-4">

              {hasPendingRequest && (
                <div className="rounded-2xl border border-emerald-400/45 bg-emerald-50/90 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    You already have a payment waiting for verification below. Message WhatsApp for instant review.
                  </div>
                  <a
                    href={whatsappPaymentHelpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp {whatsappDisplay}</span>
                  </a>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-slate-50/80 dark:bg-[#0B1222] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                  <span className="text-[#1D4ED8] dark:text-sky-400 uppercase">
                    Monthly Pro Pass · ${monthlyUsd.toFixed(2)} USD
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    Pay Number Protected ({maskedMerchant})
                  </span>
                </div>

                {/* Invisible Bot Honeypot Trap */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="lm-company-website">Leave empty</label>
                  <input
                    id="lm-company-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypotWebsite}
                    onChange={(e) => setHoneypotWebsite(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label
                      htmlFor="evc-learner-name"
                      className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5"
                    >
                      Your Full Name
                    </label>
                    <input
                      id="evc-learner-name"
                      type="text"
                      required
                      minLength={2}
                      value={learnerName}
                      onChange={(e) => setLearnerName(e.target.value)}
                      placeholder="e.g., Amina Hassan"
                      className="w-full px-4 py-3 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="evc-sender-phone"
                      className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5"
                    >
                      Your EVC Phone Number
                    </label>
                    <input
                      id="evc-sender-phone"
                      type="tel"
                      required
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      placeholder="e.g., 0615551234"
                      className="w-full px-4 py-3 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-sm font-mono-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="evc-human-check"
                      className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5"
                    >
                      {challenge ? challenge.question : 'Security Check'}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="evc-human-check"
                        type="number"
                        inputMode="numeric"
                        required
                        value={challengeAnswer}
                        onChange={(e) => setChallengeAnswer(e.target.value)}
                        placeholder="Answer"
                        className="w-full px-4 py-3 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-sm font-mono-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={loadFreshChallenge}
                        aria-label="Refresh security question"
                        className="shrink-0 p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Step 2 reveals the EVC payment number and 1-tap dial code.
                  </span>
                  <button
                    type="submit"
                    disabled={submitting || hasPendingRequest}
                    className="whitespace-nowrap inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#0284C7] hover:brightness-110 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-sm"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>{submitting ? 'Unlocking Vault...' : 'Unlock EVC Payment Vault'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* STAGE 2: Easy Payment Unlock (Reveal Number + 1-Tap Dial + Copy) */}
          {vaultStage === 2 && intent && revealData && (
            <div className="rounded-2xl border border-blue-500/35 bg-gradient-to-br from-blue-50/90 to-teal-50/70 dark:from-[#0C1D3B] dark:to-[#0B1222] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-amber-300">
                      Vault Unlocked · Security Tag {revealData.paymentTag}
                    </div>
                    <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                      Send <span className="font-mono-nums text-emerald-600 dark:text-emerald-300">${revealData.amountUsd.toFixed(2)}</span> to{' '}
                      <span className="font-mono-nums">{revealData.merchantLocalNumber}</span>
                    </h3>
                    <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                      Tap dial below or copy the number, send exact ${revealData.amountUsd.toFixed(2)} from {intent.senderPhone}, then continue to Step 3.
                    </p>
                  </div>
                </div>

                <div
                  className={`font-mono-nums text-xs font-extrabold inline-flex items-center gap-1.5 ${
                    sessionExpired ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{sessionExpired ? 'Expired' : formatCountdownClock(remainingSeconds)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#0F172A] p-4 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      EVC Plus Number
                    </div>
                    <div className="mt-1 font-mono-nums text-lg font-extrabold text-slate-900 dark:text-white">
                      {revealData.merchantLocalNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(revealData.merchantLocalNumber, 'phone')}
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-900 dark:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedKey === 'phone' ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>

                <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-white dark:bg-[#0F172A] p-4 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Quick USSD Code
                    </div>
                    <div className="mt-1 font-mono-nums text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                      {revealData.ussdCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(revealData.ussdCode, 'ussd')}
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedKey === 'ussd' ? 'Copied!' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <a
                  href={`tel:${encodeURIComponent(revealData.ussdCode)}`}
                  className="whitespace-nowrap inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Dial {revealData.ussdCode} on Phone</span>
                </a>

                <button
                  type="button"
                  disabled={sessionExpired}
                  onClick={() => setVaultStage(3)}
                  className="whitespace-nowrap inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-display font-extrabold text-xs sm:text-sm shadow-sm"
                >
                  <span>I Sent ${revealData.amountUsd.toFixed(2)} · Enter SMS Code</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 3: Anti-Fake Receipt Verification */}
          {vaultStage === 3 && intent && revealData && (
            <form
              onSubmit={handleSubmitReceipt}
              className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-50/90 to-teal-50/60 dark:from-[#0C261F] dark:to-[#0B1222] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Final Verification · Security Tag {revealData.paymentTag}
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                    Submit Your Hormuud EVC Plus SMS Confirmation Code
                  </h3>
                </div>
                <div
                  className={`font-mono-nums text-xs font-extrabold inline-flex items-center gap-1.5 ${
                    sessionExpired ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{sessionExpired ? 'Session Expired' : formatCountdownClock(remainingSeconds)}</span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="evc-tx-ref"
                  className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  Official EVC Plus SMS Transaction ID / Code
                </label>
                <input
                  id="evc-tx-ref"
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="Enter exact code from Hormuud SMS (e.g., EVC9942018)"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-sm font-mono-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <p className="mt-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Fake or repeated test codes trigger automatic 24-hour anti-spam lockout on your account and phone.
                </p>
              </div>

              <label className="flex items-start gap-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedExactAmount}
                  onChange={(e) => setConfirmedExactAmount(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-emerald-600"
                />
                <span>
                  I confirm I sent exactly ${revealData.amountUsd.toFixed(2)} USD from {intent.senderPhone} to {revealData.merchantLocalNumber} via EVC Plus.
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setVaultStage(2)}
                  className="text-xs font-extrabold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Back to Payment Number
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={whatsappPaymentHelpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold hover:bg-emerald-500/10"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Receipt Help</span>
                  </a>
                  <button
                    type="submit"
                    disabled={submitting || sessionExpired || !confirmedExactAmount}
                    className="whitespace-nowrap inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-display font-extrabold text-xs sm:text-sm shadow-sm"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{submitting ? 'Verifying Receipt...' : 'Submit Paid Receipt'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {providers.waafipay_somali && (
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Instant WaafiPay API push is available on this server.
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={handleInstantWaafiPay}
                className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold"
              >
                Instant WaafiPay Push (${monthlyUsd.toFixed(2)})
              </button>
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className={`rounded-xl border p-3.5 text-sm font-bold ${
                statusMessage.type === 'ok'
                  ? 'border-emerald-400/45 bg-emerald-50/90 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                  : 'border-rose-400/45 bg-rose-50/90 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* User's Submitted EVC Verification Requests */}
          {myRequests.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Your Verification History
              </div>
              {myRequests.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1222] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      Pro Monthly (${reqItem.amountUsd.toFixed(2)})
                    </span>{' '}
                    {reqItem.paymentTag && (
                      <>
                        · <span className="font-mono-nums font-bold text-[#1D4ED8] dark:text-sky-400">{reqItem.paymentTag}</span>{' '}
                      </>
                    )}
                    · From <span className="font-mono-nums font-bold">{reqItem.senderPhone}</span> · Ref:{' '}
                    <span className="font-mono-nums font-bold">{reqItem.transactionRef}</span>
                  </div>
                  <div className="flex items-center gap-2 font-extrabold uppercase">
                    {reqItem.status === 'pending' ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Clock className="w-3.5 h-3.5" />
                          Pending Review
                        </span>
                        <a
                          href={whatsappPaymentHelpUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-600 dark:text-emerald-400 underline"
                        >
                          WhatsApp
                        </a>
                      </>
                    ) : reqItem.status === 'approved' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approved · Active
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
