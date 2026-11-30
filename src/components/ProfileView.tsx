import React, { useState } from 'react';
import {
  Bell,
  Cloud,
  Crown,
  Download,
  DownloadCloud,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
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
  ExplanationLanguage,
  LessonModule,
  NotificationPreferences,
  StudentProfile,
  TargetLanguage,
  ThemeMode,
} from '../types/lingua';
import { CEFR_LABELS } from '../utils/assessmentEngine';
import { getEffectiveTier } from '../utils/subscriptionEngine';
import { ComplianceModal } from './ComplianceModal';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  profile: StudentProfile;
  firebaseUser: User | null;
  offlineLessons: Record<string, LessonModule>;
  syncing: boolean;
  isAdmin: boolean;
  onUpdatePreferences: (patch: Partial<StudentProfile>) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAuthSessionChanged?: () => Promise<void> | void;
  onRetakePlacement: () => void;
  onOpenOfflineLesson: (lessonId: string) => void;
  onRemoveOfflineLesson: (lesson: LessonModule) => void;
  onOpenUpgrade: () => void;
  onOpenAdmin?: () => void;
  onExportData: () => void;
  onDeleteAccount: () => Promise<void>;
  onUnblockUser?: (uid: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  firebaseUser,
  offlineLessons,
  syncing,
  isAdmin,
  onUpdatePreferences,
  onSignInGoogle,
  onSignOut,
  onAuthSessionChanged,
  onRetakePlacement,
  onOpenOfflineLesson,
  onRemoveOfflineLesson,
  onOpenUpgrade,
  onOpenAdmin,
  onExportData,
  onDeleteAccount,
  onUnblockUser,
}) => {
  const [modalMode, setModalMode] = useState<'privacy' | 'terms' | 'delete' | null>(null);
  const [notifFeedback, setNotifFeedback] = useState('');

  // Email & Password / Owner Sign-In state
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const savedOfflineList = Object.values(offlineLessons);
  const effectiveTier = getEffectiveTier(profile);
  const isVerifiedOwner =
    Boolean(firebaseUser?.email) &&
    firebaseUser!.email!.trim().toLowerCase() === OWNER_EMAIL &&
    firebaseUser!.emailVerified === true;

  const notifPrefs: NotificationPreferences = profile.notificationPrefs ?? {
    dailyLessonReminder: true,
    vocabularyChallenge: true,
    examAlerts: true,
    weeklyProgressReport: true,
    streakWarning: true,
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFeedback(null);
    if (!emailInput.trim() || passwordInput.length < 6) {
      setAuthFeedback({ type: 'err', text: 'Enter a valid email and password (minimum 6 characters).' });
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        await registerWithEmail(emailInput, passwordInput, profile.fullName);
        setAuthFeedback({
          type: 'ok',
          text: 'Account created! Verification email sent — verify your email then click Refresh Status.',
        });
      } else {
        const u = await signInWithEmail(emailInput, passwordInput);
        if (u.email?.toLowerCase() === OWNER_EMAIL && u.emailVerified) {
          setAuthFeedback({
            type: 'ok',
            text: 'Owner authenticated! Free Pro access and Owner Studio are unlocked.',
          });
        } else if (!u.emailVerified) {
          setAuthFeedback({
            type: 'ok',
            text: 'Signed in, but your email needs verification before Owner/Cloud Pro features activate.',
          });
        } else {
          setAuthFeedback({ type: 'ok', text: `Signed in as ${u.email}` });
        }
      }
      await onAuthSessionChanged?.();
    } catch (err) {
      setAuthFeedback({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerify = async () => {
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      await resendVerificationEmail();
      setAuthFeedback({ type: 'ok', text: 'Verification link sent! Open it, then click Refresh Status.' });
    } catch (err) {
      setAuthFeedback({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshSession = async () => {
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      const refreshed = await refreshAuthUser();
      await onAuthSessionChanged?.();
      if (refreshed?.emailVerified) {
        setAuthFeedback({ type: 'ok', text: 'Email verified and session refreshed!' });
      } else {
        setAuthFeedback({ type: 'err', text: 'Still pending verification — check your inbox link first.' });
      }
    } catch (err) {
      setAuthFeedback({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      await sendResetPassword(emailInput || firebaseUser?.email || '');
      setAuthFeedback({ type: 'ok', text: 'Password reset link emailed.' });
    } catch (err) {
      setAuthFeedback({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleNotifPref = (key: keyof NotificationPreferences) => {
    onUpdatePreferences({
      notificationPrefs: {
        ...notifPrefs,
        [key]: !notifPrefs[key],
      },
    });
  };

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifFeedback('Study reminder preferences saved in your LinguaMaster account.');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotifFeedback(
        result === 'granted'
          ? 'Browser study alerts enabled.'
          : 'Reminder preferences saved (browser permission remains muted).'
      );
    } catch {
      setNotifFeedback('Reminder preferences saved.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-500 text-white flex items-center justify-center font-display font-extrabold text-xl shadow-md">
              {profile.fullName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  {profile.fullName}
                </h2>
                {isVerifiedOwner ? (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    <Crown className="w-3.5 h-3.5" />
                    Owner Free Pro
                  </span>
                ) : effectiveTier === 'pro' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    <Crown className="w-3.5 h-3.5" />
                    Pro Active
                  </span>
                ) : (
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Free Plan
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {firebaseUser?.email
                  ? `Cloud Synced · ${firebaseUser.email}${firebaseUser.emailVerified ? ' ✓' : ' (Unverified)'}`
                  : 'Local Workspace · Sign in below for Cloud Sync & EVC Pro'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton />
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-slate-900 to-indigo-950 hover:from-slate-800 hover:to-indigo-900 text-white text-sm font-bold shadow-sm"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Owner Studio</span>
              </button>
            )}
            {effectiveTier === 'free' && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-sm font-extrabold shadow-sm"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade · $5/mo</span>
              </button>
            )}
            {firebaseUser ? (
              <button
                type="button"
                onClick={onSignOut}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In with Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Email & Password + Owner Free Pro Sign-In Card */}
        {!firebaseUser ? (
          <form
            onSubmit={handleEmailAuth}
            className="mt-6 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-slate-950/75 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Sign In with Email &amp; Password (Owner gets Free Pro automatically)
                </span>
              </div>
              <div className="flex rounded-xl bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`whitespace-nowrap px-3 py-1 rounded-lg text-xs font-bold ${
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
                  className={`whitespace-nowrap px-3 py-1 rounded-lg text-xs font-bold ${
                    authMode === 'register'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Register
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Email address (e.g. engshuaybabdirahman@gmail.com)"
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password (6+ characters)"
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={authBusy}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Forgot password? Reset by email
              </button>
              <button
                type="submit"
                disabled={authBusy}
                className="whitespace-nowrap shrink-0 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-extrabold shadow-sm disabled:opacity-60"
              >
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'register'
                  ? 'Create & Verify Account'
                  : 'Sign In with Email'}
              </button>
            </div>

            {authFeedback && (
              <p
                className={`text-xs font-bold ${
                  authFeedback.type === 'ok'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {authFeedback.text}
              </p>
            )}
          </form>
        ) : !firebaseUser.emailVerified ? (
          <div className="mt-5 rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <MailCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Verify {firebaseUser.email} to unlock Owner Studio &amp; Cloud Pro
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Open the verification link sent to your inbox, then click Refresh Status.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResendVerify}
                disabled={authBusy}
                className="whitespace-nowrap px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={handleRefreshSession}
                disabled={authBusy}
                className="whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Status</span>
              </button>
            </div>
          </div>
        ) : null}

        {authFeedback && firebaseUser && (
          <p
            className={`mt-3 text-xs font-bold ${
              authFeedback.type === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {authFeedback.text}
          </p>
        )}

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-slate-950/60 p-4">
            <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">English CEFR</div>
            <div className="mt-1 font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {profile.englishLevel} · {CEFR_LABELS[profile.englishLevel]}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-slate-950/60 p-4">
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Arabic CEFR</div>
            <div className="mt-1 font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {profile.arabicLevel} · {CEFR_LABELS[profile.arabicLevel]}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-slate-950/60 p-4">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">Total XP &amp; Streak</div>
            <div className="mt-1 font-mono-nums text-lg font-extrabold text-slate-900 dark:text-white">
              {profile.xpPoints.toLocaleString()} XP · {profile.streakDays}d
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cloud Sync</div>
            <div className="mt-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Cloud className="w-4 h-4 text-indigo-500" />
              <span>{syncing ? 'Saving...' : firebaseUser ? 'Active' : 'Local Mode'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Preferences Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-5 shadow-sm">
          <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
            Learning &amp; Appearance Preferences
          </h3>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Default Study Language
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['english', 'arabic'] as TargetLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onUpdatePreferences({ targetLanguage: lang })}
                  className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition ${
                    profile.targetLanguage === lang
                      ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang === 'english' ? 'English' : 'Arabic (العربية)'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Explanation Language
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['somali', 'english'] as ExplanationLanguage[]).map((exp) => (
                <button
                  key={exp}
                  type="button"
                  onClick={() => onUpdatePreferences({ explanationLanguage: exp })}
                  className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition ${
                    profile.explanationLanguage === exp
                      ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {exp === 'somali' ? 'Somali (Af-Soomaali)' : 'English'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Theme Mode
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['dark', 'light'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdatePreferences({ theme: mode })}
                  className={`py-2.5 px-4 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                    profile.theme === mode
                      ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mode === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  <span>{mode === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Placement Assessment
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Recalculate your English or Arabic CEFR starting level.
              </div>
            </div>
            <button
              type="button"
              onClick={onRetakePlacement}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retake Test</span>
            </button>
          </div>
        </div>

        {/* Notifications & Offline Downloads */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-500" />
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Smart Study Reminders
                </h3>
              </div>
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Allow Alerts
              </button>
            </div>
            <div className="space-y-2.5">
              {(
                [
                  { key: 'dailyLessonReminder', label: 'Daily Lesson & Flashcard Reminder' },
                  { key: 'vocabularyChallenge', label: 'Word of the Day & Lexicon Challenge' },
                  { key: 'examAlerts', label: 'Weekly Quiz & Certificate Alerts' },
                  { key: 'streakWarning', label: 'Study Streak Protection Alert' },
                  { key: 'weeklyProgressReport', label: 'Weekly Progress Digest' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs[item.key]}
                    onChange={() => handleToggleNotifPref(item.key)}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                </label>
              ))}
            </div>
            {notifFeedback && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {notifFeedback}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <DownloadCloud className="w-4 h-4 text-emerald-500" />
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Offline Saved Lessons ({savedOfflineList.length})
              </h3>
            </div>
            {savedOfflineList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open any lesson inside the Academy and click Save Offline to study anywhere without internet.
              </p>
            ) : (
              <div className="space-y-2">
                {savedOfflineList.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenOfflineLesson(lesson.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {lesson.language === 'arabic' ? 'Arabic' : 'English'} · {lesson.cefrLevel}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {lesson.title}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveOfflineLesson(lesson)}
                      className="text-xs font-bold text-rose-600 hover:text-rose-500 px-2 py-1"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Blocked Users & Account Privacy */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Privacy, Data &amp; Safety Controls
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Export your complete history, inspect privacy &amp; terms, or permanently erase your account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onExportData}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setModalMode('privacy')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </button>
            <button
              type="button"
              onClick={() => setModalMode('terms')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Terms</span>
            </button>
            <button
              type="button"
              onClick={() => setModalMode('delete')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-500/40 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          </div>
        </div>

        {(profile.blockedUserIds ?? []).length > 0 && onUnblockUser && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Blocked Community Users</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.blockedUserIds.map((uid) => (
                <button
                  key={uid}
                  type="button"
                  onClick={() => onUnblockUser(uid)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Unblock {uid.slice(0, 12)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {modalMode && (
        <ComplianceModal
          mode={modalMode}
          onClose={() => setModalMode(null)}
          onConfirmDeleteAccount={onDeleteAccount}
        />
      )}
    </div>
  );
};
