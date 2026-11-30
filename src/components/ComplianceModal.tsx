import React, { useState } from 'react';
import { ShieldCheck, Trash2, X } from 'lucide-react';

interface ComplianceModalProps {
  mode: 'privacy' | 'terms' | 'delete';
  onClose: () => void;
  onConfirmDeleteAccount?: () => Promise<void>;
}

export const ComplianceModal: React.FC<ComplianceModalProps> = ({
  mode,
  onClose,
  onConfirmDeleteAccount,
}) => {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!onConfirmDeleteAccount || confirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      await onConfirmDeleteAccount();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="max-w-xl w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
            {mode === 'delete' ? (
              <Trash2 className="w-5 h-5 text-red-500" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-blue-500" />
            )}
            <span>
              {mode === 'privacy'
                ? 'LinguaMaster Privacy Policy'
                : mode === 'terms'
                ? 'Terms of Service & Billing Policy'
                : 'Delete Account & Personal Data'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'privacy' && (
          <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong>1. Data We Collect:</strong> LinguaMaster stores your student name, learning levels, quiz scores, vocabulary mastery, study calendar, and AI conversation practice solely to power your personalized learning journey.
            </p>
            <p>
              <strong>2. PII Isolation:</strong> Your email address is never displayed publicly on community forums, leaderboards, Language Rooms, or QR certificate verification pages.
            </p>
            <p>
              <strong>3. Control &amp; Portability:</strong> You may export a full JSON archive of your study data or permanently delete your account and cloud records at any time from Profile &amp; Settings.
            </p>
          </div>
        )}

        {mode === 'terms' && (
          <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong>1. Educational Platform &amp; Credentials:</strong> Digital CEFR certificates issued by LinguaMaster Online Academy verify completion of platform assessments and are not accredited university degrees.
            </p>
            <p>
              <strong>2. Pro Subscriptions &amp; Fair Use:</strong> Pro access activates strictly after backend transaction verification via Apple IAP, Google Play, Stripe, RevenueCat, or WaafiPay Somali Mobile Money. AI tutoring includes generous daily fair-use thresholds configured to ensure reliable service.
            </p>
            <p>
              <strong>3. Community Conduct:</strong> Harassment, spam, or abusive messages in Community Forums or Live Language Rooms may be reported, hidden, and result in moderation removal.
            </p>
          </div>
        )}

        {mode === 'delete' && (
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
            <p>
              Deleting your account permanently removes your local study cache, cloud Firestore profile, lesson progress, vocabulary mastery, calendar events, and conversation history.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Type DELETE to confirm permanent account removal
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="mt-2 w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Keep Account
              </button>
              <button
                type="button"
                disabled={deleting || confirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={handleDelete}
                className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold"
              >
                {deleting ? 'Deleting Data...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
