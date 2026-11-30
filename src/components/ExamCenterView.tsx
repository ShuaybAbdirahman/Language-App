import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  CheckCircle2,
  Crown,
  Download,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { EXAM_CATALOG } from '../data/platformData';
import { lookupCertificateOnServer } from '../services/billingService';
import { lookupCertificateFromFirestore } from '../services/storageService';
import type { CertificateRecord, PlatformExamDefinition, StudentProfile } from '../types/lingua';
import { canAccessExam } from '../utils/subscriptionEngine';

interface ExamCenterViewProps {
  profile: StudentProfile;
  certificates: CertificateRecord[];
  initialVerifyId?: string | null;
  onIssueCertificate: (cert: CertificateRecord) => void;
  onOpenUpgrade: () => void;
}

export const CertificateCard: React.FC<{ cert: CertificateRecord }> = ({ cert }) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    const verifyLink = `${window.location.origin}/?verify=${encodeURIComponent(cert.certId)}`;
    QRCode.toDataURL(verifyLink, {
      width: 140,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [cert.certId]);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#1E1B4B] to-slate-900 text-white p-6 sm:p-8 border border-amber-400/40 shadow-xl print:bg-white print:text-slate-900">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
            LinguaMaster Online Academy · Certificate of Achievement
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {cert.studentName}
          </h3>
          <p className="text-sm text-slate-200">
            Successfully passed the{' '}
            <strong className="text-white">
              {cert.language === 'arabic' ? 'Modern Standard Arabic' : 'Academic English'} · CEFR {cert.cefrLevel}
            </strong>{' '}
            examination with a score of{' '}
            <strong className="font-mono-nums text-amber-300">{cert.finalScore}%</strong>.
          </p>
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
            <div>
              Certificate ID: <span className="font-mono font-bold text-white">{cert.certId}</span>
            </div>
            <div>
              Issued: <span className="font-mono-nums">{new Date(cert.issuedAtIso).toLocaleDateString()}</span>
            </div>
            <div>
              Issuer: <span className="text-white">{cert.issuer}</span>
            </div>
            <div>
              Status:{' '}
              <span className={cert.revoked ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                {cert.revoked ? 'REVOKED' : 'VERIFIED VALID'}
              </span>
            </div>
          </div>
          <p className="pt-2 text-[11px] text-slate-400 leading-relaxed">
            Credential Notice: Issued by LinguaMaster Online Academy for non-accredited online CEFR proficiency verification. Not an accredited university degree.
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-center gap-2 bg-white rounded-2xl p-3 text-slate-900">
          {qrUrl ? (
            <img src={qrUrl} alt={`QR verification code for ${cert.certId}`} className="w-28 h-28" />
          ) : (
            <div className="w-28 h-28 bg-slate-100 rounded-xl" />
          )}
          <span className="text-[10px] font-bold tracking-wider uppercase text-slate-700">
            Scan to Verify
          </span>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          <span>Print / Save PDF Certificate</span>
        </button>
      </div>
    </div>
  );
};

export const ExamCenterView: React.FC<ExamCenterViewProps> = ({
  profile,
  certificates,
  initialVerifyId,
  onIssueCertificate,
  onOpenUpgrade,
}) => {
  const [activeExam, setActiveExam] = useState<PlatformExamDefinition | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedScore, setSubmittedScore] = useState<number | null>(null);
  const [issuedCert, setIssuedCert] = useState<CertificateRecord | null>(null);

  const [verifyQuery, setVerifyQuery] = useState(initialVerifyId ?? '');
  const [verifyResult, setVerifyResult] = useState<CertificateRecord | 'not_found' | null>(null);
  const [verifying, setVerifying] = useState(false);

  const tier = profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active' ? 'pro' : 'free';

  useEffect(() => {
    if (initialVerifyId) {
      handleVerifyLookup(initialVerifyId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVerifyId]);

  const handleVerifyLookup = async (idToLookup: string) => {
    const clean = idToLookup.trim();
    if (!clean) return;
    setVerifying(true);
    setVerifyResult(null);
    const localHit = certificates.find((c) => c.certId === clean);
    if (localHit) {
      setVerifyResult(localHit);
      setVerifying(false);
      return;
    }
    const serverHit = await lookupCertificateOnServer(clean);
    if (serverHit) {
      setVerifyResult(serverHit);
      setVerifying(false);
      return;
    }
    try {
      const fsHit = await lookupCertificateFromFirestore(clean);
      setVerifyResult(fsHit ?? 'not_found');
    } catch {
      setVerifyResult('not_found');
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmitExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    let correct = 0;
    for (const q of activeExam.questions) {
      if (answers[q.id] === q.correctIndex) correct++;
    }
    const pct = Math.round((correct / Math.max(1, activeExam.questions.length)) * 100);
    setSubmittedScore(pct);

    if (pct >= activeExam.passingScore) {
      const cert: CertificateRecord = {
        certId: `CERT-${activeExam.language.toUpperCase()}-${activeExam.cefrLevel}-${Date.now().toString(36).toUpperCase()}`,
        userId: profile.uid,
        studentName: profile.fullName,
        language: activeExam.language,
        cefrLevel: activeExam.cefrLevel,
        finalScore: pct,
        issuer: 'LinguaMaster Online Academy',
        accredited: false,
        revoked: false,
        issuedAtIso: new Date().toISOString(),
      };
      setIssuedCert(cert);
      onIssueCertificate(cert);
    } else {
      setIssuedCert(null);
    }
  };

  if (activeExam) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {activeExam.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeExam.somaliTitle} · Passing Grade: {activeExam.passingScore}%
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveExam(null);
              setSubmittedScore(null);
              setIssuedCert(null);
              setAnswers({});
            }}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            Back to Exam Center
          </button>
        </div>

        {submittedScore !== null ? (
          <div className="space-y-6">
            <div
              className={`rounded-3xl p-6 border ${
                submittedScore >= activeExam.passingScore
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-100'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-100'
              }`}
            >
              <div className="flex items-center gap-3">
                {submittedScore >= activeExam.passingScore ? (
                  <CheckCircle2 className="w-7 h-7 text-emerald-500" />
                ) : (
                  <XCircle className="w-7 h-7 text-amber-500" />
                )}
                <div>
                  <div className="text-lg font-extrabold font-mono-nums">
                    Final Exam Score: {submittedScore}%
                  </div>
                  <p className="text-xs mt-0.5">
                    {submittedScore >= activeExam.passingScore
                      ? 'Congratulations! You passed and earned a verifiable LinguaMaster Digital Certificate.'
                      : `You need ${activeExam.passingScore}% to pass. Review the explanations below and try again.`}
                  </p>
                </div>
              </div>
            </div>

            {issuedCert && <CertificateCard cert={issuedCert} />}

            <div className="space-y-3">
              {activeExam.questions.map((q) => {
                const chosen = answers[q.id];
                const isCorrect = chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-sm"
                  >
                    <div
                      dir={activeExam.language === 'arabic' ? 'rtl' : 'ltr'}
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      {q.question}
                    </div>
                    <div className={`mt-1 text-xs font-semibold ${isCorrect ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {isCorrect ? 'Correct' : `Correct Answer: ${q.options[q.correctIndex]}`}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {profile.explanationLanguage === 'somali' ? q.explanationSomali : q.explanationEnglish}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitExam} className="space-y-5">
            {activeExam.questions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
              >
                <div className="text-xs font-bold text-blue-600 dark:text-blue-400">
                  Question {idx + 1} of {activeExam.questions.length}
                </div>
                <p
                  dir={activeExam.language === 'arabic' ? 'rtl' : 'ltr'}
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  {q.question}
                </p>
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => {
                    const checked = answers[q.id] === oIdx;
                    return (
                      <label
                        key={opt}
                        className={`flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer text-sm ${
                          checked
                            ? 'bg-blue-600/10 border-blue-500 text-slate-900 dark:text-white font-semibold'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={checked}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className="accent-blue-600"
                        />
                        <span dir={activeExam.language === 'arabic' ? 'rtl' : 'ltr'}>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
            <button
              type="submit"
              disabled={Object.keys(answers).length < activeExam.questions.length}
              className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold"
            >
              Submit Examination &amp; Generate Score
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
          Examination &amp; Digital Certification Center
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Pass CEFR exams (70%+) to earn QR-verifiable digital certificates from LinguaMaster Online Academy.
        </p>
      </div>

      {/* Exam Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {EXAM_CATALOG.map((exam) => {
          const allowed = canAccessExam(exam, tier);
          return (
            <div
              key={exam.id}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-blue-600 dark:text-blue-400 uppercase">
                    {exam.language} · {exam.cefrLevel} · {exam.category.replace('_', ' ')}
                  </span>
                  {exam.proOnly && (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Crown className="w-3.5 h-3.5" />
                      <span>PRO</span>
                    </span>
                  )}
                </div>
                <h3 className="mt-2 text-base font-extrabold text-slate-900 dark:text-white">
                  {exam.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{exam.somaliTitle}</p>
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">
                  {exam.questions.length} Qs · {exam.durationMinutes} min
                </span>
                <button
                  type="button"
                  onClick={() => (allowed ? setActiveExam(exam) : onOpenUpgrade())}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    allowed
                      ? 'bg-blue-600 hover:bg-blue-500 text-white'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {allowed ? <Award className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  <span>{allowed ? 'Start Exam' : 'Pro Required'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Earned Certificates */}
      <section className="space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Your Earned Certificates ({certificates.length})
        </h3>
        {certificates.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500 dark:text-slate-400">
            Pass any CEFR examination above with 70% or higher to issue your QR-verified certificate.
          </div>
        ) : (
          <div className="space-y-5">
            {certificates.map((c) => (
              <CertificateCard key={c.certId} cert={c} />
            ))}
          </div>
        )}
      </section>

      {/* Public Certificate Verification Lookup */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Public Certificate Verification Lookup
          </h3>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleVerifyLookup(verifyQuery);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={verifyQuery}
            onChange={(e) => setVerifyQuery(e.target.value)}
            placeholder="Enter Certificate ID (e.g., CERT-LM-A1-DEMO)"
            className="flex-1 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
          />
          <button
            type="submit"
            disabled={verifying}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" />
            <span>{verifying ? 'Checking...' : 'Verify ID'}</span>
          </button>
        </form>

        {verifyResult === 'not_found' && (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-xs font-semibold text-red-600 dark:text-red-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <span>No matching certificate found in LinguaMaster records.</span>
          </div>
        )}
        {verifyResult && verifyResult !== 'not_found' && <CertificateCard cert={verifyResult} />}
      </section>
    </div>
  );
};
