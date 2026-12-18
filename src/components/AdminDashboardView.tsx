import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookPlus,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  Edit3,
  Megaphone,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  adminAssignRole,
  adminGrantSubscription,
  adminRefundTransaction,
  adminToggleCertificateRevoke,
  deleteAdminCatalogLesson,
  fetchAdminOverview,
  resolveEvcPaymentRequest,
  saveAdminCatalogLesson,
  updateAdminPricingConfig,
  type AdminOverviewResponse,
} from '../services/billingService';
import {
  fetchSafetyReportsForModerator,
  moderateCommunityPostInFirestore,
  moderateSafetyReportInFirestore,
  publishAnnouncementInFirestore,
  saveCatalogLessonInFirestore,
  savePricingConfigInFirestore,
} from '../services/storageService';
import type {
  AdminRole,
  CatalogLessonRecord,
  CefrLevel,
  PlatformAnnouncement,
  PlatformPricingConfig,
  SafetyReport,
} from '../types/lingua';

interface AdminDashboardViewProps {
  adminEmail: string;
  onPricingUpdated: (pricing: PlatformPricingConfig) => void;
  onAnnouncementPublished: (ann: PlatformAnnouncement) => void;
  onCatalogUpdated?: () => Promise<void> | void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  adminEmail,
  onPricingUpdated,
  onAnnouncementPublished,
  onCatalogUpdated,
}) => {
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [safetyReports, setSafetyReports] = useState<SafetyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Pricing form ($3.00 monthly Pro default)
  const [monthlyPrice, setMonthlyPrice] = useState('3.00');
  const [annualPrice, setAnnualPrice] = useState('36.00');
  const [lifetimePrice, setLifetimePrice] = useState('120.00');
  const [freeQuota, setFreeQuota] = useState('10');
  const [proQuota, setProQuota] = useState('250');

  // Grant subscription form
  const [grantUid, setGrantUid] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantPlan, setGrantPlan] = useState<'monthly' | 'annual' | 'lifetime'>('monthly');
  const [grantAmount, setGrantAmount] = useState('3.00');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState<'course' | 'exam' | 'community' | 'billing'>('course');

  // Streamlined English Lesson & Roadmap Publisher
  const [editingLessonId, setEditingLessonId] = useState('');
  const [catLevel, setCatLevel] = useState<CefrLevel>('A2');
  const [catStageOrder, setCatStageOrder] = useState('2');
  const [catDuration, setCatDuration] = useState('15');
  const [catProOnly, setCatProOnly] = useState(true);
  const [catTitle, setCatTitle] = useState('');
  const [catSubtitle, setCatSubtitle] = useState('');
  const [catGrammarTopic, setCatGrammarTopic] = useState('');
  const [catSummary, setCatSummary] = useState('');
  const [catExample, setCatExample] = useState('');
  const [catExampleSomali, setCatExampleSomali] = useState('');
  const [catVocabWord, setCatVocabWord] = useState('');
  const [catVocabMeaning, setCatVocabMeaning] = useState('');
  const [catQuizPrompt, setCatQuizPrompt] = useState('');
  const [catQuizCorrect, setCatQuizCorrect] = useState('');
  const [catQuizWrong, setCatQuizWrong] = useState('');

  // Role manager
  const [roleUid, setRoleUid] = useState('');
  const [roleEmail, setRoleEmail] = useState('');
  const [roleType, setRoleType] = useState<AdminRole>('moderator');

  const refreshData = async () => {
    setLoading(true);
    setError('');
    try {
      const [data, reports] = await Promise.all([
        fetchAdminOverview(),
        fetchSafetyReportsForModerator().catch(() => []),
      ]);
      setOverview(data);
      setSafetyReports(reports);
      setMonthlyPrice(String(data.pricing.monthlyPriceUsd));
      setAnnualPrice(String(data.pricing.annualPriceUsd));
      setLifetimePrice(String(data.pricing.lifetimePriceUsd));
      setFreeQuota(String(data.pricing.freeDailyAiLimit));
      setProQuota(String(data.pricing.proDailyAiLimit));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Owner Studio.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const handleResolveEvc = async (requestId: string, decision: 'approved' | 'rejected') => {
    setActionMsg('');
    try {
      await resolveEvcPaymentRequest({ requestId, decision });
      setActionMsg(
        decision === 'approved'
          ? 'EVC Plus payment approved: Pro membership activated & revenue recorded!'
          : 'EVC Plus request marked as rejected.'
      );
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve EVC Plus request.');
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg('');
    try {
      const updated = await updateAdminPricingConfig({
        monthlyPriceUsd: Number(monthlyPrice),
        annualPriceUsd: Number(annualPrice),
        lifetimePriceUsd: Number(lifetimePrice),
        freeDailyAiLimit: Number(freeQuota),
        proDailyAiLimit: Number(proQuota),
      });
      await savePricingConfigInFirestore(updated).catch(() => {});
      onPricingUpdated(updated);
      setActionMsg('Platform pricing & AI quota limits saved and synced.');
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update pricing.');
    }
  };

  const handleGrantPro = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg('');
    try {
      await adminGrantSubscription({
        targetUid: grantUid.trim(),
        targetEmail: grantEmail.trim(),
        tier: 'pro',
        plan: grantPlan,
        status: 'active',
        recordPaymentUsd: Number(grantAmount) || 0,
      });
      setGrantUid('');
      setGrantEmail('');
      setActionMsg('Pro entitlement granted.');
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not grant Pro.');
    }
  };

  const handleRefund = async (txId: string) => {
    setActionMsg('');
    try {
      await adminRefundTransaction(txId);
      setActionMsg(`Transaction ${txId} refunded and user Pro revoked.`);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    const ann: PlatformAnnouncement = {
      announcementId: `ann_${Date.now()}`,
      title: annTitle.trim(),
      body: annBody.trim(),
      category: annCategory,
      active: true,
      authorEmail: adminEmail,
      createdAtIso: new Date().toISOString(),
    };
    try {
      await publishAnnouncementInFirestore(ann);
    } catch {
      // local fallback callback still fires
    }
    onAnnouncementPublished(ann);
    setAnnTitle('');
    setAnnBody('');
    setActionMsg('Announcement published to all learners.');
  };

  const resetLessonForm = () => {
    setEditingLessonId('');
    setCatLevel('A2');
    setCatStageOrder('2');
    setCatDuration('15');
    setCatProOnly(true);
    setCatTitle('');
    setCatSubtitle('');
    setCatGrammarTopic('');
    setCatSummary('');
    setCatExample('');
    setCatExampleSomali('');
    setCatVocabWord('');
    setCatVocabMeaning('');
    setCatQuizPrompt('');
    setCatQuizCorrect('');
    setCatQuizWrong('');
  };

  const handleLoadLessonForEdit = (lesson: CatalogLessonRecord) => {
    setEditingLessonId(lesson.lessonId);
    setCatLevel(lesson.cefrLevel);
    setCatStageOrder(String(lesson.stageOrder ?? 2));
    setCatDuration(String(lesson.durationMinutes ?? 15));
    setCatProOnly(typeof lesson.proOnly === 'boolean' ? lesson.proOnly : lesson.cefrLevel !== 'A1');
    setCatTitle(lesson.title);
    setCatSubtitle(lesson.subtitle);
    setCatGrammarTopic(lesson.grammarTopic);
    setCatSummary(lesson.grammarSummary);
    setCatExample(lesson.exampleSentence ?? '');
    setCatExampleSomali(lesson.somaliTranslation ?? '');
    setCatVocabWord(lesson.vocabularyItems?.[0]?.word ?? '');
    setCatVocabMeaning(lesson.vocabularyItems?.[0]?.somaliMeaning ?? '');
    setCatQuizPrompt(lesson.quizQuestions?.[0]?.question ?? '');
    setCatQuizCorrect(lesson.quizQuestions?.[0]?.options?.[0] ?? '');
    setCatQuizWrong(lesson.quizQuestions?.[0]?.options?.[1] ?? '');
  };

  const handlePublishCatalogLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catTitle.trim() || !catSummary.trim()) {
      setError('Enter a lesson title and grammar pattern summary.');
      return;
    }
    const lessonId =
      editingLessonId ||
      `owner_en_${catLevel.toLowerCase()}_${Date.now().toString().slice(-6)}`;

    const vocabularyItems =
      catVocabWord.trim() && catVocabMeaning.trim()
        ? [
            {
              word: catVocabWord.trim(),
              partOfSpeech: 'key term',
              phonetic: catVocabWord.trim(),
              somaliMeaning: catVocabMeaning.trim(),
              exampleSentence: catExample.trim() || catVocabWord.trim(),
            },
          ]
        : [];

    const quizQuestions =
      catQuizPrompt.trim() && catQuizCorrect.trim()
        ? [
            {
              id: `${lessonId}_q1`,
              question: catQuizPrompt.trim(),
              options: [
                catQuizCorrect.trim(),
                catQuizWrong.trim() || 'Option B (Review lesson notes)',
                'None of the above',
              ],
              correctIndex: 0,
            },
          ]
        : [];

    const lesson: CatalogLessonRecord = {
      lessonId,
      language: 'english',
      cefrLevel: catLevel,
      stageOrder: Math.max(1, Number(catStageOrder) || 2),
      durationMinutes: Math.max(5, Number(catDuration) || 15),
      proOnly: catProOnly,
      title: catTitle.trim(),
      subtitle: catSubtitle.trim() || `English · Level ${catLevel}`,
      grammarTopic: catGrammarTopic.trim() || 'Core Lesson Pattern',
      grammarSummary: catSummary.trim(),
      exampleSentence: catExample.trim(),
      somaliTranslation: catExampleSomali.trim(),
      vocabularyItems,
      quizQuestions,
      active: true,
      updatedAtIso: new Date().toISOString(),
    };

    try {
      await saveAdminCatalogLesson(lesson);
      await saveCatalogLessonInFirestore(lesson).catch(() => {});
      await onCatalogUpdated?.();
      resetLessonForm();
      setActionMsg(`Lesson "${lesson.title}" published live to Academy & Roadmaps!`);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish lesson.');
    }
  };

  const handleToggleLessonActive = async (lesson: CatalogLessonRecord) => {
    try {
      await saveAdminCatalogLesson({ ...lesson, active: !lesson.active });
      await onCatalogUpdated?.();
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not toggle lesson status.');
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    try {
      await deleteAdminCatalogLesson(lessonId);
      await onCatalogUpdated?.();
      setActionMsg('Lesson removed from live catalog & roadmaps.');
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete lesson.');
    }
  };

  const handleModerateReport = async (report: SafetyReport, action: 'resolve_hide' | 'dismiss') => {
    try {
      if (action === 'resolve_hide' && report.targetType === 'post') {
        await moderateCommunityPostInFirestore(report.targetId, true);
      }
      await moderateSafetyReportInFirestore(report.reportId, action === 'dismiss' ? 'dismissed' : 'resolved');
      setActionMsg(`Safety report ${action === 'dismiss' ? 'dismissed' : 'resolved & content hidden'}.`);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation failed.');
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleUid.trim() || !roleEmail.trim()) return;
    try {
      await adminAssignRole({
        uid: roleUid.trim(),
        email: roleEmail.trim(),
        role: roleType,
        active: true,
      });
      setRoleUid('');
      setRoleEmail('');
      setActionMsg('Staff admin role saved.');
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign role.');
    }
  };

  const pendingEvcCount =
    overview?.evcRequests?.filter((r) => r.status === 'pending').length ?? 0;
  const evcMerchantDisplay = overview?.evcMerchantNumber || '+252 61 ••• •480';

  if (loading && !overview) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm font-semibold text-slate-500">
        Loading Owner Studio...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-blue-400/40 bg-gradient-to-r from-blue-900 via-slate-900 to-red-900 p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
            Owner Free Pro &amp; Management Console
          </div>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
            Owner Studio · {adminEmail}
          </h2>
          <p className="text-xs sm:text-sm font-medium text-slate-200 mt-1">
            Publish English Academy lessons, verify EVC Plus ({evcMerchantDisplay}) requests, support learners via WhatsApp (+252 610 999 089), and manage $3.00/mo Pro pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshData}
          className="whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-sm"
        >
          Refresh Studio
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-300 font-bold">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Pending EVC Plus Verification Queue */}
      <div className="rounded-2xl border-2 border-emerald-400/40 bg-white dark:bg-slate-900/85 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              EVC Plus ({evcMerchantDisplay}) Verification Queue ({pendingEvcCount} pending)
            </h3>
          </div>
          <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
            Pro activates only after you verify EVC SMS &amp; approve
          </span>
        </div>

        {(overview?.evcRequests ?? []).length === 0 ? (
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            No EVC Plus payment requests submitted yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {overview!.evcRequests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {reqItem.userName} ({reqItem.userEmail || reqItem.userId.slice(0, 10)})
                    </span>
                    <span className="font-mono-nums text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                      ${reqItem.amountUsd.toFixed(2)} · {reqItem.plan.toUpperCase()}
                    </span>
                    {reqItem.paymentTag && (
                      <span className="font-mono text-[11px] font-extrabold text-blue-700 dark:text-sky-300 bg-blue-500/10 px-2 py-0.5 rounded-md">
                        {reqItem.paymentTag}
                      </span>
                    )}
                    {reqItem.riskLevel && (
                      <span
                        className={`text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                          reqItem.riskLevel === 'flagged'
                            ? 'bg-red-500/15 text-red-600 dark:text-rose-400'
                            : reqItem.riskLevel === 'review'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {reqItem.riskLevel}
                        {reqItem.priorRejections ? ` (${reqItem.priorRejections} prior fails)` : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Sender: <span className="font-mono-nums font-bold">{reqItem.senderPhone}</span> · SMS Ref:{' '}
                    <span className="font-mono-nums font-bold">{reqItem.transactionRef}</span> · Status:{' '}
                    <span className="font-bold uppercase">{reqItem.status}</span>
                  </div>
                </div>

                {reqItem.status === 'pending' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResolveEvc(reqItem.id, 'approved')}
                      className="whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Activate Pro</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveEvc(reqItem.id, 'rejected')}
                      className="whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                ) : (
                  <span
                    className={`text-xs font-extrabold uppercase ${
                      reqItem.status === 'approved' ? 'text-emerald-600' : 'text-red-500'
                    }`}
                  >
                    {reqItem.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Owner English Lesson & Roadmap Publisher */}
      <div className="rounded-2xl border-2 border-blue-400/35 bg-white dark:bg-slate-900/85 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookPlus className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Owner English Lesson &amp; Roadmap Publisher
            </h3>
          </div>
          {editingLessonId && (
            <button
              type="button"
              onClick={resetLessonForm}
              className="text-xs font-extrabold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handlePublishCatalogLesson} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">CEFR Level</label>
              <select
                value={catLevel}
                onChange={(e) => setCatLevel(e.target.value as CefrLevel)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
              >
                {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">Stage Order</label>
              <input
                type="number"
                min={1}
                value={catStageOrder}
                onChange={(e) => setCatStageOrder(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">Minutes</label>
              <input
                type="number"
                min={5}
                value={catDuration}
                onChange={(e) => setCatDuration(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">Access</label>
              <select
                value={catProOnly ? 'pro' : 'free'}
                onChange={(e) => setCatProOnly(e.target.value === 'pro')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
              >
                <option value="free">Free for Everyone</option>
                <option value="pro">Pro ($3.00/mo)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={catTitle}
              onChange={(e) => setCatTitle(e.target.value)}
              placeholder="Lesson Title (e.g., Confident Past Stories)"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
            <input
              type="text"
              value={catSubtitle}
              onChange={(e) => setCatSubtitle(e.target.value)}
              placeholder="Short Subtitle"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
            <input
              type="text"
              value={catGrammarTopic}
              onChange={(e) => setCatGrammarTopic(e.target.value)}
              placeholder="Grammar Focus (e.g., Past Simple)"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>

          <textarea
            rows={3}
            value={catSummary}
            onChange={(e) => setCatSummary(e.target.value)}
            placeholder="Lesson Pattern & Key Teaching Summary..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={catExample}
              onChange={(e) => setCatExample(e.target.value)}
              placeholder="Example Sentence (English)"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
            <input
              type="text"
              value={catExampleSomali}
              onChange={(e) => setCatExampleSomali(e.target.value)}
              placeholder="Simple Phrase Meaning"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input
              type="text"
              value={catVocabWord}
              onChange={(e) => setCatVocabWord(e.target.value)}
              placeholder="Key Word (Optional)"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
            />
            <input
              type="text"
              value={catVocabMeaning}
              onChange={(e) => setCatVocabMeaning(e.target.value)}
              placeholder="Simple Word Meaning"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
            />
            <input
              type="text"
              value={catQuizPrompt}
              onChange={(e) => setCatQuizPrompt(e.target.value)}
              placeholder="Quiz Question (Optional)"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
            />
            <input
              type="text"
              value={catQuizCorrect}
              onChange={(e) => setCatQuizCorrect(e.target.value)}
              placeholder="Correct Answer"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
            />
            <input
              type="text"
              value={catQuizWrong}
              onChange={(e) => setCatQuizWrong(e.target.value)}
              placeholder="Wrong Distractor"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
            />
          </div>

          <button
            type="submit"
            className="whitespace-nowrap px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-110 text-white text-sm font-extrabold shadow-md"
          >
            {editingLessonId ? 'Update Published Lesson' : 'Publish Lesson to Academy & Roadmaps'}
          </button>
        </form>

        {/* Live Owner-Published Lessons Table */}
        {(overview?.catalogLessons ?? []).length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Your Published Lessons ({overview!.catalogLessons.length})
            </div>
            {overview!.catalogLessons.map((lesson) => (
              <div
                key={lesson.lessonId}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-extrabold uppercase text-blue-600 dark:text-sky-400">
                    English · {lesson.cefrLevel} · Stage {lesson.stageOrder ?? 2} ·{' '}
                    {lesson.proOnly ? 'Pro' : 'Free'} · {lesson.active ? 'Published' : 'Paused'}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {lesson.title}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLoadLessonForEdit(lesson)}
                    className="whitespace-nowrap inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleLessonActive(lesson)}
                    className="whitespace-nowrap px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                  >
                    {lesson.active ? 'Pause' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteLesson(lesson.lessonId)}
                    className="whitespace-nowrap inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Revenue & Usage KPI Cards */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Verified Revenue</span>
              <DollarSign className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="mt-2 font-mono-nums text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              ${overview.analytics.grossSucceededRevenueUsd.toFixed(2)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Net: ${overview.analytics.estimatedNetProfitUsd.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>MRR / ARR</span>
              <CreditCard className="w-4 h-4 text-blue-500" />
            </div>
            <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
              ${overview.analytics.monthlyRecurringRevenueUsd.toFixed(2)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              ARR: ${overview.analytics.annualRunRateUsd.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Pro vs Free</span>
              <Users className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
              {overview.activeProSubscribers} / {overview.totalRegisteredUsers}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Conversion: {overview.analytics.conversionRatePct}%
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Refunded / Failed</span>
              <RotateCcw className="w-4 h-4 text-red-500" />
            </div>
            <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
              ${overview.analytics.refundedVolumeUsd.toFixed(2)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Churn: {overview.analytics.churnRatePct}%
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>AI Token Cost</span>
              <Activity className="w-4 h-4 text-blue-500" />
            </div>
            <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
              ${overview.analytics.totalAiCostUsd.toFixed(4)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {overview.aiUsageLogs.length} recent turns
            </div>
          </div>
        </div>
      )}

      {/* Configurable Pricing + Manual Grant */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSavePricing}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-500" />
            <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Configurable Pricing ($3.00/mo Pro) &amp; Quotas
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Monthly ($)</label>
              <input
                type="number"
                step="0.01"
                value={monthlyPrice}
                onChange={(e) => setMonthlyPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Yearly ($)</label>
              <input
                type="number"
                step="0.01"
                value={annualPrice}
                onChange={(e) => setAnnualPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Lifetime ($)</label>
              <input
                type="number"
                step="0.01"
                value={lifetimePrice}
                onChange={(e) => setLifetimePrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Free Daily AI Turns</label>
              <input
                type="number"
                value={freeQuota}
                onChange={(e) => setFreeQuota(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Pro Daily AI Turns</label>
              <input
                type="number"
                value={proQuota}
                onChange={(e) => setProQuota(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            className="whitespace-nowrap px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold shadow-sm"
          >
            Save &amp; Sync Pricing Live
          </button>
        </form>

        <form
          onSubmit={handleGrantPro}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Direct Pro Activation by UID
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={grantUid}
              onChange={(e) => setGrantUid(e.target.value)}
              placeholder="User UID"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
            <input
              type="email"
              value={grantEmail}
              onChange={(e) => setGrantEmail(e.target.value)}
              placeholder="User email"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={grantPlan}
              onChange={(e) => setGrantPlan(e.target.value as 'monthly' | 'annual' | 'lifetime')}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            >
              <option value="monthly">Monthly Pro ($3.00)</option>
              <option value="lifetime">Lifetime Grant</option>
            </select>
            <input
              type="number"
              step="0.01"
              value={grantAmount}
              onChange={(e) => setGrantAmount(e.target.value)}
              placeholder="Amount USD (0 = gift)"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono-nums"
            />
          </div>
          <button
            type="submit"
            className="whitespace-nowrap px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
          >
            Activate Pro Access
          </button>
        </form>
      </div>

      {/* Announcements + Moderation + Roles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handlePublishAnnouncement}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-emerald-500" />
            <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Publish Global Announcement
            </h3>
          </div>
          <input
            type="text"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Announcement headline..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
          />
          <textarea
            rows={2}
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="Message for all LinguaMaster learners..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
          />
          <div className="flex items-center justify-between gap-3">
            <select
              value={annCategory}
              onChange={(e) =>
                setAnnCategory(e.target.value as 'course' | 'exam' | 'community' | 'billing')
              }
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              <option value="course">Course Update</option>
              <option value="exam">Exam Notice</option>
              <option value="community">Community</option>
              <option value="billing">Billing &amp; Pro</option>
            </select>
            <button
              type="submit"
              className="whitespace-nowrap px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold"
            >
              Broadcast Notice
            </button>
          </div>
        </form>

        <form
          onSubmit={handleSaveRole}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-500" />
            <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Staff &amp; Moderator Roles
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={roleUid}
              onChange={(e) => setRoleUid(e.target.value)}
              placeholder="Staff UID"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
            <input
              type="email"
              value={roleEmail}
              onChange={(e) => setRoleEmail(e.target.value)}
              placeholder="Staff Email"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <select
              value={roleType}
              onChange={(e) => setRoleType(e.target.value as AdminRole)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            >
              <option value="moderator">Moderator</option>
              <option value="content_editor">Content Editor</option>
              <option value="finance_admin">Finance Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <button
              type="submit"
              className="whitespace-nowrap px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-extrabold"
            >
              Save Role
            </button>
          </div>
        </form>
      </div>

      {/* Transactions + Safety Moderation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6">
          <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white mb-4">
            Transactions ({overview?.transactions.length ?? 0})
          </h3>
          {(overview?.transactions ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No transactions recorded yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {overview!.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {tx.userEmail || tx.userId} · {tx.plan} ({tx.provider})
                    </div>
                    <div className="text-slate-500 font-mono-nums">
                      ${tx.amountUsd.toFixed(2)} · {tx.status.toUpperCase()} · {tx.externalRef}
                    </div>
                  </div>
                  {tx.status === 'succeeded' && (
                    <button
                      type="button"
                      onClick={() => handleRefund(tx.id)}
                      className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                    >
                      Refund
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6">
          <div className="flex items-center gap-2 mb-4">
            <ShieldAlert className="w-4 h-4 text-red-500" />
            <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Community Moderation &amp; Certificates
            </h3>
          </div>
          {safetyReports.length === 0 ? (
            <p className="text-sm text-slate-500">No open safety reports.</p>
          ) : (
            <div className="space-y-2.5 max-h-48 overflow-y-auto mb-4">
              {safetyReports.map((rep) => (
                <div
                  key={rep.reportId}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {rep.targetType} · {rep.reason}
                    </div>
                    <div className="text-slate-500">Status: {rep.status}</div>
                  </div>
                  {rep.status === 'open' && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleModerateReport(rep, 'resolve_hide')}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold"
                      >
                        Hide
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerateReport(rep, 'dismiss')}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {(overview?.certificates ?? []).length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {overview!.certificates.slice(0, 6).map((c) => (
                <div key={c.certId} className="flex items-center justify-between text-xs">
                  <span>
                    {c.studentName} · English {c.cefrLevel} ({c.finalScore}%)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminToggleCertificateRevoke(c.certId, !c.revoked);
                      await refreshData();
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold ${
                      c.revoked ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                    }`}
                  >
                    {c.revoked ? 'Restore' : 'Revoke'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
