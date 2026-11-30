import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  Crown,
  KeyRound,
  MailCheck,
  RefreshCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PLACEMENT_QUESTIONS } from '../data/placementQuestions';
import { speakText } from '../services/audioService';
import {
  formatFirebaseAuthError,
  OWNER_EMAIL,
  refreshAuthUser,
  registerWithEmail,
  resendVerificationEmail,
  sendResetPassword,
  signInWithEmail,
} from '../services/firebase';
import type {
  AssessmentReport,
  ExplanationLanguage,
  PlacementAnswer,
  PlacementSkill,
  StudentProfile,
  TargetLanguage,
} from '../types/lingua';
import {
  CEFR_LABELS,
  evaluatePlacementTest,
  selectNextAdaptiveQuestion,
} from '../utils/assessmentEngine';
import { AnimatedProgressRing, GeometricAcademyArt } from './AbstractVisuals';

interface OnboardingFlowProps {
  initialProfile?: StudentProfile | null;
  onComplete: (profile: StudentProfile, report: AssessmentReport) => void;
  onSignInGoogle?: () => Promise<void>;
  authEmail?: string;
  emailVerified?: boolean;
  onAuthSessionChanged?: () => Promise<void> | void;
}

const GOAL_OPTIONS = [
  'Daily Conversation & Fluency',
  'Job & Business Interviews',
  'Travel & Global Culture',
  'Career & Workplace Writing',
  'Arabic الفصحى & Reading',
  'School & Exam Readiness',
];

const SKILL_TITLES: Record<PlacementSkill, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  reading: 'Reading Comprehension',
  sentence: 'Sentence Construction',
  listening: 'Listening Comprehension',
  communication: 'Communication',
};

const TOTAL_PLACEMENT_QUESTIONS = 8;

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  initialProfile,
  onComplete,
  onSignInGoogle,
  authEmail,
  emailVerified,
  onAuthSessionChanged,
}) => {
  const [step, setStep] = useState<'welcome' | 'test' | 'report'>(
    initialProfile?.fullName ? 'test' : 'welcome'
  );
  const [fullName, setFullName] = useState(initialProfile?.fullName ?? '');
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>(
    initialProfile?.targetLanguage ?? 'english'
  );
  const [explanationLanguage, setExplanationLanguage] = useState<ExplanationLanguage>(
    initialProfile?.explanationLanguage ?? 'somali'
  );
  const [goals, setGoals] = useState<string[]>(
    initialProfile?.goals?.length ? initialProfile.goals : ['Daily Conversation & Fluency']
  );
  const [formError, setFormError] = useState('');

  // Email & Password sign-in / owner login state
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Adaptive Test State
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [report, setReport] = useState<AssessmentReport | null>(null);

  const currentQuestion = useMemo(() => {
    if (answers.length >= TOTAL_PLACEMENT_QUESTIONS) return null;
    return selectNextAdaptiveQuestion(PLACEMENT_QUESTIONS, answers, targetLanguage);
  }, [answers, targetLanguage]);

  const toggleGoal = (goal: string) => {
    setGoals((prev) =>
      prev.includes(goal)
        ? prev.length > 1
          ? prev.filter((g) => g !== goal)
          : prev
        : [...prev, goal].slice(0, 6)
    );
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthStatus(null);
    if (!loginEmail.trim() || loginPassword.length < 6) {
      setAuthStatus({ type: 'err', text: 'Enter your email and a password (6+ characters).' });
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        const user = await registerWithEmail(loginEmail, loginPassword, fullName || undefined);
        if (!fullName.trim() && user.displayName) setFullName(user.displayName);
        setAuthStatus({
          type: 'ok',
          text: 'Account created! We sent a verification link to your inbox. Verify your email, then click Refresh Session.',
        });
      } else {
        const user = await signInWithEmail(loginEmail, loginPassword);
        if (!fullName.trim()) {
          setFullName(user.displayName || user.email?.split('@')[0] || 'Owner');
        }
        const isOwnerAccount =
          user.email?.trim().toLowerCase() === OWNER_EMAIL && user.emailVerified;
        if (!user.emailVerified) {
          setAuthStatus({
            type: 'ok',
            text: 'Signed in, but your email is not verified yet. Check your inbox or resend verification below.',
          });
        } else if (isOwnerAccount) {
          setAuthStatus({
            type: 'ok',
            text: 'Verified Owner signed in — Free Pro access & Owner Studio unlocked automatically!',
          });
        } else {
          setAuthStatus({ type: 'ok', text: `Signed in as ${user.email}` });
        }
      }
      await onAuthSessionChanged?.();
    } catch (err) {
      setAuthStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthBusy(true);
    setAuthStatus(null);
    try {
      await resendVerificationEmail();
      setAuthStatus({ type: 'ok', text: 'Verification email sent! Check your inbox and spam folder.' });
    } catch (err) {
      setAuthStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshVerified = async () => {
    setAuthBusy(true);
    setAuthStatus(null);
    try {
      const updated = await refreshAuthUser();
      await onAuthSessionChanged?.();
      if (updated?.emailVerified) {
        setAuthStatus({ type: 'ok', text: 'Email verified! Your session is now active.' });
      } else {
        setAuthStatus({ type: 'err', text: 'Email still unverified. Click the link in your email first.' });
      }
    } catch (err) {
      setAuthStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthBusy(true);
    setAuthStatus(null);
    try {
      await sendResetPassword(loginEmail);
      setAuthStatus({ type: 'ok', text: `Password reset link sent to ${loginEmail.trim()}.` });
    } catch (err) {
      setAuthStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStartTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      setFormError('Please enter your name (at least 2 characters) to begin your personalized path.');
      return;
    }
    setFormError('');
    setStep('test');
  };

  const handleNextQuestion = () => {
    if (!currentQuestion || selectedOption === null) return;
    const updatedAnswers = [
      ...answers,
      { questionId: currentQuestion.id, selectedIndex: selectedOption },
    ];
    setAnswers(updatedAnswers);
    setSelectedOption(null);

    if (updatedAnswers.length >= TOTAL_PLACEMENT_QUESTIONS) {
      const generated = evaluatePlacementTest(
        PLACEMENT_QUESTIONS,
        updatedAnswers,
        targetLanguage
      );
      setReport(generated);
      setStep('report');
    }
  };

  const handleFinishOnboarding = () => {
    if (!report) return;
    const isVerifiedOwner =
      Boolean(authEmail) &&
      authEmail?.trim().toLowerCase() === OWNER_EMAIL &&
      Boolean(emailVerified);

    const newProfile: StudentProfile = {
      uid: initialProfile?.uid ?? 'local_learner',
      fullName: fullName.trim(),
      email: authEmail ?? initialProfile?.email ?? '',
      targetLanguage,
      explanationLanguage,
      goals,
      englishLevel: targetLanguage === 'english' ? report.calculatedLevel : initialProfile?.englishLevel ?? 'A1',
      arabicLevel: targetLanguage === 'arabic' ? report.calculatedLevel : initialProfile?.arabicLevel ?? 'A1',
      streakDays: initialProfile?.streakDays ?? 1,
      totalStudyMinutes: initialProfile?.totalStudyMinutes ?? 12,
      lessonsCompletedCount: initialProfile?.lessonsCompletedCount ?? 0,
      vocabularyLearnedCount: initialProfile?.vocabularyLearnedCount ?? 0,
      averageTestScore: report.overallScore,
      weeklyMinutes: initialProfile?.weeklyMinutes ?? [12, 0, 0, 0, 0, 0, 0],
      placementCompleted: true,
      theme: initialProfile?.theme ?? 'dark',
      subscriptionTier: isVerifiedOwner ? 'pro' : initialProfile?.subscriptionTier ?? 'free',
      subscriptionPlan: isVerifiedOwner ? 'lifetime' : initialProfile?.subscriptionPlan ?? 'free',
      subscriptionStatus: 'active',
      xpPoints: (initialProfile?.xpPoints ?? 0) + 50,
      badges: initialProfile?.badges ?? [],
      blockedUserIds: initialProfile?.blockedUserIds ?? [],
    };
    onComplete(newProfile, report);
  };

  const handlePlayListening = async (script: string) => {
    setIsPlayingAudio(true);
    try {
      await speakText(script, targetLanguage);
    } finally {
      setIsPlayingAudio(false);
    }
  };

  const progressPct = Math.round((answers.length / TOTAL_PLACEMENT_QUESTIONS) * 100);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-emerald-50/30 dark:from-[#0B1120] dark:via-[#111936] dark:to-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto">
        <AnimatePresence mode="wait">
          {step === 'welcome' && (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              {/* Hero Left Column */}
              <div className="lg:col-span-5 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-500 flex items-center justify-center text-white font-display font-extrabold text-xl shadow-lg">
                    L
                  </div>
                  <div>
                    <p className="font-display font-extrabold text-xl tracking-tight text-slate-900 dark:text-white">
                      LinguaMaster
                    </p>
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Built for Everyone · English &amp; Arabic
                    </p>
                  </div>
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                  Master English &amp; Arabic — Step by Step for Everyone
                </h1>

                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  For work, daily life, travel, or study: discover your real CEFR level, explore interactive roadmaps from A1 to C2, and practice with live AI partners &amp; clear Somali explanations.
                </p>

                <GeometricAcademyArt />

                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-900/70 p-3 shadow-sm">
                    <div className="font-mono-nums text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                      A1 → C2
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">Live Roadmaps</div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-slate-900/70 p-3 shadow-sm">
                    <div className="font-mono-nums text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                      Free + $5
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">EVC Plus Pro</div>
                  </div>
                  <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-white dark:bg-slate-900/70 p-3 shadow-sm">
                    <div className="font-mono-nums text-base font-extrabold text-amber-600 dark:text-amber-400">
                      1-to-1 AI
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">Somali Tips</div>
                  </div>
                </div>
              </div>

              {/* Onboarding & Login Card Right Column */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      Personalize Your Learning Path
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Open for everyone — learners, workers, travelers, and students.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmailAuth((v) => !v)}
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-extrabold shadow-sm"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{showEmailAuth ? 'Hide Email Login' : 'Email / Owner Login'}</span>
                    </button>

                    {onSignInGoogle && !authEmail && (
                      <button
                        type="button"
                        onClick={onSignInGoogle}
                        className="whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                      >
                        Google Sign In
                      </button>
                    )}
                  </div>
                </div>

                {authEmail && (
                  <div
                    className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      emailVerified
                        ? 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/25'
                        : 'border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {authEmail.toLowerCase() === OWNER_EMAIL && emailVerified ? (
                          <>
                            <Crown className="w-4 h-4 text-amber-500" />
                            <span>Owner Signed In ({authEmail}) — Free Pro Active!</span>
                          </>
                        ) : (
                          <span>Signed in as {authEmail}</span>
                        )}
                      </div>
                      {!emailVerified && (
                        <p className="text-amber-700 dark:text-amber-300 mt-0.5">
                          Please verify your email link to enable Owner/Cloud Pro access.
                        </p>
                      )}
                    </div>
                    {!emailVerified && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleResendVerification}
                          disabled={authBusy}
                          className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold"
                        >
                          Resend Link
                        </button>
                        <button
                          type="button"
                          onClick={handleRefreshVerified}
                          disabled={authBusy}
                          className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Refresh</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {showEmailAuth && (
                  <form
                    onSubmit={handleEmailAuthSubmit}
                    className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-slate-950/75 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                        <MailCheck className="w-4 h-4" />
                        <span>Email &amp; Password Sign In (Owner Free Pro Supported)</span>
                      </div>
                      <div className="flex rounded-lg bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setAuthMode('signin')}
                          className={`whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-bold ${
                            authMode === 'signin'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthMode('register')}
                          className={`whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-bold ${
                            authMode === 'register'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Create Account
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Email (e.g., engshuaybabdirahman@gmail.com)"
                        className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Password (6+ characters)"
                        className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handlePasswordReset}
                        disabled={authBusy}
                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Forgot Password? Send Reset Email
                      </button>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-extrabold shadow-sm disabled:opacity-60"
                      >
                        {authBusy
                          ? 'Authenticating...'
                          : authMode === 'register'
                          ? 'Create & Verify Account'
                          : 'Sign In Now'}
                      </button>
                    </div>

                    {authStatus && (
                      <p
                        className={`text-xs font-semibold ${
                          authStatus.type === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {authStatus.text}
                      </p>
                    )}
                  </form>
                )}

                <form onSubmit={handleStartTest} className="space-y-5">
                  <div>
                    <label htmlFor="learner-name" className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                      Your Full Name
                    </label>
                    <input
                      id="learner-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Amina Hassan Mohamed"
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                      Primary Language to Master First
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setTargetLanguage('english')}
                        className={`p-4 rounded-xl border text-left transition ${
                          targetLanguage === 'english'
                            ? 'border-indigo-500 bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/60 dark:to-blue-950/40 ring-2 ring-indigo-500/40'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-indigo-400'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display font-extrabold text-slate-900 dark:text-white">
                            English
                          </span>
                          <span className="text-xs font-mono-nums font-bold text-indigo-600 dark:text-indigo-400">
                            US · Everyday &amp; Pro
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          Speaking, practical grammar, vocabulary, writing &amp; interviews.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTargetLanguage('arabic')}
                        className={`p-4 rounded-xl border text-left transition ${
                          targetLanguage === 'arabic'
                            ? 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/40 ring-2 ring-emerald-500/40'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-emerald-400'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display font-extrabold text-slate-900 dark:text-white">
                            Arabic · العَرَبِيَّةُ
                          </span>
                          <span className="text-xs font-mono-nums font-bold text-emerald-600 dark:text-emerald-400">
                            الفُصْحَى
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          Modern Standard Arabic, tashkeel, conversation, roots &amp; reading.
                        </p>
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                      Preferred Explanation Language
                    </span>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setExplanationLanguage('somali')}
                        className={`px-4 py-2.5 rounded-xl border text-sm font-bold transition ${
                          explanationLanguage === 'somali'
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/40'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Af-Soomaali (Somali)
                      </button>
                      <button
                        type="button"
                        onClick={() => setExplanationLanguage('english')}
                        className={`px-4 py-2.5 rounded-xl border text-sm font-bold transition ${
                          explanationLanguage === 'english'
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/40'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        English Only
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                      Your Learning Goals
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {GOAL_OPTIONS.map((goal) => {
                        const active = goals.includes(goal);
                        return (
                          <button
                            key={goal}
                            type="button"
                            onClick={() => toggleGoal(goal)}
                            className={`whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                              active
                                ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                            }`}
                          >
                            {goal}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {formError && (
                    <p className="text-sm text-rose-600 dark:text-rose-400 font-semibold">{formError}</p>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 hover:from-indigo-500 hover:via-violet-500 hover:to-blue-500 text-white font-display font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition"
                  >
                    <span>Begin Adaptive Placement Test (8 Questions)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </motion.div>
          )}

          {step === 'test' && currentQuestion && (
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.22 }}
              className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-2.5">
                  <Compass className="w-5 h-5 text-indigo-500" />
                  <span className="font-display font-extrabold text-sm text-slate-900 dark:text-white">
                    Adaptive CEFR Placement · {targetLanguage === 'arabic' ? 'Arabic الفصحى' : 'English'}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono-nums font-bold text-slate-500 dark:text-slate-400">
                  <span className="text-indigo-600 dark:text-indigo-400">
                    {SKILL_TITLES[currentQuestion.skill]} · Target {currentQuestion.level}
                  </span>
                  <span>
                    {answers.length + 1} / {TOTAL_PLACEMENT_QUESTIONS}
                  </span>
                </div>
              </div>

              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-7">
                <motion.div
                  className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500"
                  initial={{ width: `${progressPct}%` }}
                  animate={{ width: `${Math.max(12, Math.round(((answers.length + 1) / TOTAL_PLACEMENT_QUESTIONS) * 100))}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>

              {currentQuestion.passage && (
                <div
                  dir={targetLanguage === 'arabic' ? 'rtl' : 'ltr'}
                  className={`mb-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-200 ${
                    targetLanguage === 'arabic' ? 'font-arabic text-right' : ''
                  }`}
                >
                  {currentQuestion.passage}
                </div>
              )}

              {currentQuestion.audioScript && (
                <div className="mb-5 p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Listening Comprehension Track
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">
                      Press Play to listen, then choose the best answer below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePlayListening(currentQuestion.audioScript!)}
                    disabled={isPlayingAudio}
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-sm disabled:opacity-60"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{isPlayingAudio ? 'Speaking...' : 'Play Audio'}</span>
                  </button>
                </div>
              )}

              <h2
                dir={targetLanguage === 'arabic' ? 'rtl' : 'ltr'}
                className={`font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mb-6 ${
                  targetLanguage === 'arabic' ? 'font-arabic text-right' : ''
                }`}
              >
                {currentQuestion.prompt}
              </h2>

              <div className="space-y-3">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedOption === idx;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setSelectedOption(idx)}
                      dir={targetLanguage === 'arabic' ? 'rtl' : 'ltr'}
                      className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-4 transition ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 ring-2 ring-indigo-500/40'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-indigo-400'
                      } ${targetLanguage === 'arabic' ? 'font-arabic text-right' : ''}`}
                    >
                      <span className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">
                        {option}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-400 dark:border-slate-600'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-7 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setStep('welcome');
                    setAnswers([]);
                    setSelectedOption(null);
                  }}
                  className="text-sm font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Back to Setup
                </button>
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={handleNextQuestion}
                  className="whitespace-nowrap shrink-0 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 text-white font-display font-extrabold text-sm inline-flex items-center gap-2 shadow-md"
                >
                  <span>
                    {answers.length + 1 === TOTAL_PLACEMENT_QUESTIONS
                      ? 'Calculate My CEFR Level'
                      : 'Next Question'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 'report' && report && (
            <motion.div
              key="report"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.28 }}
              className="max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    <Award className="w-4 h-4" />
                    <span>Verified CEFR Placement Assessment</span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {fullName}, your starting level is {report.calculatedLevel} ({CEFR_LABELS[report.calculatedLevel]})
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 max-w-2xl">
                    {report.recommendationText}
                  </p>
                </div>

                <AnimatedProgressRing
                  percent={report.overallScore}
                  label={`CEFR ${report.calculatedLevel}`}
                  accentColor="#4F46E5"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: 'Grammar', score: report.grammarScore },
                  { label: 'Vocabulary', score: report.vocabularyScore },
                  { label: 'Reading', score: report.readingScore },
                  { label: 'Sentence Order', score: report.sentenceScore },
                  { label: 'Listening', score: report.listeningScore },
                  { label: 'Communication', score: report.communicationScore },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4"
                  >
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {item.label}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
                        {item.score}%
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          item.score >= 70
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.score >= 70 ? 'Strong' : 'Priority'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Recommended Starting Roadmap: {report.calculatedLevel}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                    Priority skill focus: <span className="font-bold">{report.weakAreas.join(', ')}</span>. Your first interactive A1 foundation stage is ready now.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleFinishOnboarding}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-600 hover:from-indigo-500 hover:via-violet-500 hover:to-emerald-500 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
                >
                  <BookOpenCheck className="w-4 h-4" />
                  <span>Enter My LinguaMaster Workspace</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
