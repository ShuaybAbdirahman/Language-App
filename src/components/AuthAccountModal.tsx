import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Crown,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  X,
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

interface AuthAccountModalProps {
  open: boolean;
  firebaseUser: User | null;
  isAdmin: boolean;
  onClose: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAuthSessionChanged: () => Promise<void> | void;
  onOpenAdmin?: () => void;
}

export const AuthAccountModal: React.FC<AuthAccountModalProps> = ({
  open,
  firebaseUser,
  isAdmin,
  onClose,
  onSignInGoogle,
  onSignOut,
  onAuthSessionChanged,
  onOpenAdmin,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!email.trim() || password.length < 6) {
      setStatus({ type: 'err', text: 'Enter your email and password (6+ characters).' });
      return;
    }
    setBusy(true);
    try {
      if (authMode === 'register') {
        await registerWithEmail(email, password, fullName || undefined);
        setStatus({
          type: 'ok',
          text: 'Account created! Check your inbox for the verification link.',
        });
      } else {
        const user = await signInWithEmail(email, password);
        const ownerVerified = user.email?.trim().toLowerCase() === OWNER_EMAIL && user.emailVerified;
        setStatus({
          type: 'ok',
          text: ownerVerified
            ? 'Verified Owner signed in: Free Pro and Owner Studio unlocked.'
            : user.emailVerified
            ? `Signed in as ${user.email}`
            : 'Signed in. Please verify your email link to activate account sync.',
        });
      }
      await onAuthSessionChanged();
    } catch (err) {
      setStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await onSignInGoogle();
      await onAuthSessionChanged();
      setStatus({ type: 'ok', text: 'Signed in with Google.' });
    } catch (err) {
      setStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await resendVerificationEmail();
      setStatus({ type: 'ok', text: 'Verification link sent to your inbox.' });
    } catch (err) {
      setStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const refreshed = await refreshAuthUser();
      await onAuthSessionChanged();
      setStatus(
        refreshed?.emailVerified
          ? { type: 'ok', text: 'Email verified and session active.' }
          : { type: 'err', text: 'Click the verification link in your email first.' }
      );
    } catch (err) {
      setStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await sendResetPassword(email);
      setStatus({ type: 'ok', text: `Password reset link sent to ${email.trim()}.` });
    } catch (err) {
      setStatus({ type: 'err', text: formatFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center shadow-sm">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h2 id="auth-modal-title" className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {firebaseUser ? 'Your Account' : 'Sign In or Owner Access'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sign in dialog"
                className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {firebaseUser ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    {isAdmin ? (
                      <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                    <span className="truncate">{firebaseUser.email || firebaseUser.displayName}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isAdmin
                      ? 'Owner Free Pro active with full publishing permissions.'
                      : firebaseUser.emailVerified
                      ? 'Email verified and ready for LinguaMaster Pro checkout.'
                      : 'Verify your email link to activate full sync.'}
                  </p>
                </div>

                {!firebaseUser.emailVerified && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResend}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap"
                    >
                      Resend Link
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRefresh}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  {isAdmin && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAdmin();
                        onClose();
                      }}
                      className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Owner Studio</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await onSignOut();
                      onClose();
                    }}
                    className="flex-1 min-h-[42px] px-4 rounded-xl border-2 border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm shadow-sm whitespace-nowrap"
                >
                  Continue with Google
                </button>

                <div className="flex items-center justify-between text-xs font-extrabold text-slate-500 pt-1">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <MailCheck className="w-4 h-4 text-blue-500" />
                    Email &amp; Password
                  </span>
                  <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
                    <button
                      type="button"
                      onClick={() => setAuthMode('signin')}
                      className={`px-2.5 py-1 rounded-md text-xs font-extrabold whitespace-nowrap ${
                        authMode === 'signin'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode('register')}
                      className={`px-2.5 py-1 rounded-md text-xs font-extrabold whitespace-nowrap ${
                        authMode === 'register'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Register
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                  {authMode === 'register' && (
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (6+ characters)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleReset}
                      className="text-xs font-extrabold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Reset Password
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold whitespace-nowrap disabled:opacity-50"
                    >
                      {busy
                        ? 'Signing In...'
                        : authMode === 'register'
                        ? 'Create Account'
                        : 'Sign In'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {status && (
              <p
                role="status"
                className={`text-xs font-bold ${
                  status.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {status.text}
              </p>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
