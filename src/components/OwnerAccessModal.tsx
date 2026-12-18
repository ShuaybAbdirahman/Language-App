import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import {
  claimOwnerPasscode,
  clearOwnerSessionToken,
  fetchOwnerAuthStatus,
  loginOwnerPasscode,
  type OwnerAuthStatusResponse,
} from '../services/billingService';

interface OwnerAccessModalProps {
  open: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onUnlocked: () => Promise<void> | void;
  onLocked: () => void;
  onOpenAdmin?: () => void;
}

export const OwnerAccessModal: React.FC<OwnerAccessModalProps> = ({
  open,
  isAdmin,
  onClose,
  onUnlocked,
  onLocked,
  onOpenAdmin,
}) => {
  const [status, setStatus] = useState<OwnerAuthStatusResponse | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setInfo('');
    setPasscode('');
    setConfirmPasscode('');
    fetchOwnerAuthStatus()
      .then((res) => setStatus(res))
      .catch(() => setStatus({ envConfigured: false, claimed: false, readyForLogin: false }));
  }, [open]);

  if (!open) return null;

  const needsInitialClaim = Boolean(status && !status.envConfigured && !status.claimed);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanPass = passcode.trim();
    if (needsInitialClaim) {
      if (cleanPass.length < 8) {
        setError('Use at least 8 characters for your Owner passcode.');
        return;
      }
      if (cleanPass !== confirmPasscode.trim()) {
        setError('Passcodes do not match.');
        return;
      }
    } else if (!cleanPass) {
      setError('Enter your Owner passcode.');
      return;
    }

    setBusy(true);
    try {
      if (needsInitialClaim) {
        await claimOwnerPasscode(cleanPass);
        setInfo('Owner passcode saved securely on server. Owner Studio is unlocked.');
      } else {
        await loginOwnerPasscode(cleanPass);
        setInfo('Owner Studio unlocked.');
      }
      setPasscode('');
      setConfirmPasscode('');
      await onUnlocked();
      onClose();
      onOpenAdmin?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify Owner passcode.');
    } finally {
      setBusy(false);
    }
  };

  const handleLock = () => {
    clearOwnerSessionToken();
    onLocked();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#0D9488] text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="owner-modal-title"
                className="font-display text-lg font-extrabold text-slate-900 dark:text-white"
              >
                Owner Studio Access
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Passcode access for EVC Plus verification and lesson publishing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Owner Studio modal"
            className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isAdmin ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex items-center gap-3 text-sm font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Owner Studio session is active in memory.</span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open Owner Studio</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLock}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1222] p-4 space-y-3">
              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                {needsInitialClaim
                  ? 'First-Time Setup: Set Your Owner Passcode'
                  : 'Enter Owner Passcode'}
              </div>

              <div>
                <label
                  htmlFor="owner-passcode-input"
                  className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1"
                >
                  Owner Passcode
                </label>
                <input
                  id="owner-passcode-input"
                  type="password"
                  required
                  minLength={needsInitialClaim ? 8 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={needsInitialClaim ? 'Choose passcode (min 8 chars)' : 'Enter Owner passcode'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {needsInitialClaim && (
                <div>
                  <label
                    htmlFor="owner-passcode-confirm"
                    className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Confirm Passcode
                  </label>
                  <input
                    id="owner-passcode-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Repeat passcode"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            {info && (
              <div
                role="status"
                className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#0284C7] hover:brightness-110 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {busy
                  ? 'Verifying...'
                  : needsInitialClaim
                  ? 'Save Passcode & Open Owner Studio'
                  : 'Unlock Owner Studio'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
